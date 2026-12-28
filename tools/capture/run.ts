// npm run capture [-- <viewpoint id> ...]
// Serves the production build, renders each procedural viewpoint in headless Chromium on
// SwiftShader WebGPU, verifies readiness, float32 reversed-Z depth, zero page/console errors,
// verifies zero interactive controls and legacy redirects on every world route, and writes
// captures/<id>.png plus a JSON sidecar.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { PNG } from 'pngjs';
import { preview } from 'vite';
import type { CaptureReport } from '../../src/capture/protocol.ts';
import { loadViewpointsNode } from '../../src/capture/viewpoints/node.ts';
import type { Viewpoint } from '../../src/capture/viewpoints/types.ts';
import { listWorldIdsNode } from '../../src/worlds/registry.node.ts';
import { compareImages, identicalPixels } from './compare.ts';
import { capturesDir, distDir, pngPath, root, sidecarPath } from './paths.ts';

const SWIFTSHADER_FLAGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--use-webgpu-adapter=swiftshader',
  '--use-angle=swiftshader',
];

const READY_TIMEOUT_MS = 120_000;

/** Default showcase viewpoints capturing every procedural body and feature. */
const DEFAULT_SHOWCASE_IDS = [
  'app',
  'moon-quarter',
  'moon-highlands-25km',
  'moon-orbit',
  'moon-earth',
  'mars-app',
  'mars-phobos',
  'mars-deimos',
  'mercury-page',
  'orion',
] as const;

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function packageVersion(name: string): string {
  const pkg = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'));
  return String(pkg.version);
}

async function render(
  browser: Browser,
  baseUrl: string,
  viewpoint: Viewpoint,
): Promise<{ png: Buffer; report: Extract<CaptureReport, { status: 'ready' }> }> {
  const context = await browser.newContext({
    viewport: { width: viewpoint.width, height: viewpoint.height },
    deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(`${baseUrl}?capture=${encodeURIComponent(viewpoint.id)}`);
    await page.waitForFunction(() => window.__capture !== undefined, null, {
      timeout: READY_TIMEOUT_MS,
    });
    const report = (await page.evaluate(() => window.__capture)) as CaptureReport;
    if (report.status !== 'ready') {
      throw new Error(`${viewpoint.id}: app refused: ${report.reason}`);
    }
    if (errors.length > 0) throw new Error(`${viewpoint.id}: page errors: ${errors.join(' | ')}`);
    if (report.backend !== 'webgpu') {
      throw new Error(`${viewpoint.id}: expected webgpu backend, got ${report.backend}`);
    }
    if (viewpoint.reversedDepthBuffer && report.sceneDepth !== 'float32') {
      throw new Error(`${viewpoint.id}: expected float32 depth, got ${report.sceneDepth}`);
    }
    const controlCount = await page.evaluate(
      () => document.querySelectorAll('button, input, select, a, details').length,
    );
    if (controlCount !== 0) {
      throw new Error(`${viewpoint.id}: expected 0 controls in capture mode, got ${controlCount}`);
    }
    const png = await page.locator('#app').screenshot({ animations: 'disabled', caret: 'hide' });
    return { png, report };
  } finally {
    await context.close();
  }
}

/**
 * Verifies every interactive world route has zero visible controls, full-bleed canvas CSS,
 * accessible role="img" + aria-label, and zero errors; also verifies legacy redirects and
 * unknown-route refusal.
 */
async function verifyInteractiveShell(
  browser: Browser,
  baseUrl: string,
  worldIds: readonly string[],
): Promise<void> {
  // Verify the root landing page renders all implemented objects and its reference dialog works.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.goto(baseUrl);
      await page.waitForFunction(() => document.documentElement.dataset['ready'] === 'true', null, {
        timeout: READY_TIMEOUT_MS,
      });
      const cards = await page.locator('.object-card').count();
      if (cards < 6) {
        throw new Error(`home page: expected at least 6 object cards, got ${cards}`);
      }
      await page.locator('[data-references-for="moon"]').click();
      await page.waitForSelector('#reference-dialog[open]');
      const refImages = await page.locator('#reference-dialog .ref-item img').count();
      if (refImages < 1) {
        throw new Error('home page: reference dialog opened with 0 images for moon');
      }
      await page.locator('#reference-dialog .ref-close').click();
      if (errors.length > 0) {
        throw new Error(`home page: page errors: ${errors.join(' | ')}`);
      }
      console.log(`verified home landing page: ${cards} objects, ${refImages} moon references`);
    } finally {
      await context.close();
    }
  }

  const routes = worldIds.map((id) => ({
    label: `world=${id}`,
    url: `${baseUrl}?world=${encodeURIComponent(id)}&software`,
  }));

  for (const route of routes) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
    });
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.goto(route.url);
      await page.waitForFunction(() => document.documentElement.dataset['ready'] === 'true', null, {
        timeout: READY_TIMEOUT_MS,
      });
      const check = await page.evaluate(() => {
        const controls = document.querySelectorAll('button, input, select, a, details').length;
        const canvas = document.getElementById('app');
        const style = canvas ? getComputedStyle(canvas) : null;
        const rect = canvas ? canvas.getBoundingClientRect() : null;
        const unsupported = document.getElementById('unsupported');
        const legacyControls =
          document.getElementById('moon-controls') !== null ||
          document.getElementById('back') !== null;
        return {
          controls,
          legacyControls,
          unsupportedHidden: unsupported?.hidden ?? false,
          role: canvas?.getAttribute('role'),
          ariaLabel: canvas?.getAttribute('aria-label'),
          touchAction: style?.touchAction,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          readyStatus: window.__ready?.status ?? null,
        };
      });
      if (errors.length > 0) {
        throw new Error(`interactive ${route.label}: page errors: ${errors.join(' | ')}`);
      }
      if (check.controls !== 0) {
        throw new Error(
          `interactive ${route.label}: expected 0 controls (button, input, select, a, details), got ${check.controls}`,
        );
      }
      if (check.legacyControls) {
        throw new Error(`interactive ${route.label}: legacy #moon-controls or #back present`);
      }
      if (!check.unsupportedHidden) {
        throw new Error(`interactive ${route.label}: #unsupported should be hidden`);
      }
      if (check.role !== 'img' || !check.ariaLabel) {
        throw new Error(
          `interactive ${route.label}: canvas missing role="img" or aria-label (${String(check.role)}, ${String(check.ariaLabel)})`,
        );
      }
      if (check.touchAction !== 'none') {
        throw new Error(
          `interactive ${route.label}: expected touch-action: none, got ${String(check.touchAction)}`,
        );
      }
      if (check.width !== check.innerWidth || check.height !== check.innerHeight) {
        throw new Error(
          `interactive ${route.label}: canvas ${check.width}x${check.height} does not fill viewport ${check.innerWidth}x${check.innerHeight}`,
        );
      }
      console.log(
        `verified interactive ${route.label}: 0 controls, ${check.width}x${check.height}, aria-label="${check.ariaLabel}"`,
      );
    } finally {
      await context.close();
    }
  }

  // Verify legacy redirects preserve query and hash.
  for (const legacy of ['moon', 'mars', 'mercury'] as const) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      await page.goto(`${baseUrl}${legacy}/?at=0,0,500&software#section`);
      await page.waitForFunction(() => document.documentElement.dataset['ready'] === 'true', null, {
        timeout: READY_TIMEOUT_MS,
      });
      const landed = new URL(page.url());
      if (
        landed.searchParams.get('world') !== legacy ||
        landed.searchParams.get('at') !== '0,0,500' ||
        landed.hash !== '#section'
      ) {
        throw new Error(`legacy redirect /${legacy}/ landed on unexpected URL: ${landed.href}`);
      }
      console.log(
        `verified redirect /${legacy}/ -> ${landed.pathname}${landed.search}${landed.hash}`,
      );
    } finally {
      await context.close();
    }
  }

  // Verify unrecognized world fails cleanly instead of silently loading the Moon.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      await page.goto(`${baseUrl}?world=nonexistent-world&software`);
      await page.waitForFunction(() => window.__ready?.status === 'refused', null, {
        timeout: READY_TIMEOUT_MS,
      });
      const refused = await page.evaluate(() => ({
        status: window.__ready?.status,
        reason: window.__ready?.reason,
        unsupportedVisible: !(document.getElementById('unsupported')?.hidden ?? true),
      }));
      if (refused.status !== 'refused' || !refused.unsupportedVisible) {
        throw new Error(`unrecognized world was not refused cleanly: ${JSON.stringify(refused)}`);
      }
      console.log(`verified unrecognized world refused: ${String(refused.reason)}`);
    } finally {
      await context.close();
    }
  }

  // Verify unsupported fallback triggers on SwiftShader without ?software.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      await page.goto(`${baseUrl}?world=moon`);
      await page.waitForFunction(() => window.__ready?.status === 'refused', null, {
        timeout: READY_TIMEOUT_MS,
      });
      const refused = await page.evaluate(() => ({
        status: window.__ready?.status,
        reason: window.__ready?.reason,
        unsupportedVisible: !(document.getElementById('unsupported')?.hidden ?? true),
        controls: document.querySelectorAll('button, input, select, a, details').length,
      }));
      if (refused.status !== 'refused' || !refused.unsupportedVisible || refused.controls !== 0) {
        throw new Error(`unsupported fallback did not trigger cleanly: ${JSON.stringify(refused)}`);
      }
      console.log(`verified unsupported fallback: ${String(refused.reason)}, 0 controls`);
    } finally {
      await context.close();
    }
  }
}

async function main(): Promise<void> {
  const rawArgs = process.argv.slice(2);
  const shellOnly = rawArgs.includes('--shell-only');
  const ids = rawArgs.filter((a) => a !== '--shell-only');
  const allViewpoints = await loadViewpointsNode();
  const findViewpoint = (id: string) => allViewpoints.find((v) => v.id === id);

  const targetIds = shellOnly ? [] : ids.length === 0 ? [...DEFAULT_SHOWCASE_IDS] : ids;
  const selected = targetIds.map((id) => findViewpoint(id));
  const missing = targetIds.filter((_, i) => selected[i] === undefined);
  if (missing.length > 0) throw new Error(`unknown viewpoint(s): ${missing.join(', ')}`);
  if (!existsSync(join(distDir, 'index.html'))) {
    throw new Error('no production build in dist/. Run `npm run build` first.');
  }

  mkdirSync(capturesDir, { recursive: true });
  const server = await preview({
    root,
    logLevel: 'silent',
    preview: { port: 0, strictPort: false, open: false },
  });
  const baseUrl = server.resolvedUrls?.local[0];
  if (baseUrl === undefined) throw new Error('vite preview did not report a URL');

  const browser = await chromium.launch({ args: SWIFTSHADER_FLAGS });
  try {
    if (shellOnly || ids.length === 0) {
      const worldIds = await listWorldIdsNode();
      await verifyInteractiveShell(browser, baseUrl, worldIds);
    }
    const sha = git('rev-parse', 'HEAD');
    const dirty = git('status', '--porcelain').length > 0;
    for (const viewpoint of selected as Viewpoint[]) {
      const first = await render(browser, baseUrl, viewpoint);
      const second = await render(browser, baseUrl, viewpoint);
      const a = PNG.sync.read(first.png);
      const b = PNG.sync.read(second.png);
      const identical = identicalPixels(a, b);
      const repeatDiff = identical
        ? 0
        : compareImages(a, b, { threshold: 0, maxDiffRatio: 0, maxMeanChannelDelta: 0 });

      writeFileSync(pngPath(capturesDir, viewpoint.id), first.png);
      if (viewpoint.id === 'moon-highlands-25km') {
        const contrast = medianTerrainContrast(a);
        if (contrast < 1) throw new Error(`Missing lunar relief: median contrast ${contrast}`);
        if (!identical) throw new Error('Lunar relief changed between identical views');
      }
      const sidecar = {
        viewpoint: viewpoint.id,
        environment: {
          chromium: browser.version(),
          playwright: packageVersion('playwright'),
          three: first.report.threeRevision,
          backend: first.report.backend,
          adapter: first.report.adapter,
        },
        canvas: first.report.canvas,
        devicePixelRatio: first.report.devicePixelRatio,
        determinism: {
          renders: 2,
          identical,
          differingPixels: typeof repeatDiff === 'number' ? 0 : repeatDiff.differingPixels,
        },
        git: { sha, dirty },
      };
      writeFileSync(
        sidecarPath(capturesDir, viewpoint.id),
        `${JSON.stringify(sidecar, null, 2)}\n`,
      );
      const note = identical ? 'identical across 2 renders' : 'NOT identical across 2 renders';
      console.log(`captured ${viewpoint.id} (${viewpoint.width}x${viewpoint.height}), ${note}`);
    }
  } finally {
    await browser.close();
    await new Promise<void>((resolve, reject) =>
      server.httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

/** Median of 64 patch means of absolute green-channel differences four pixels apart. */
function medianTerrainContrast(image: PNG): number {
  const { width, height, data } = image;
  const size = Math.floor(Math.min(width, height) / 8);
  const patches: number[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      let delta = 0;
      for (let y = row * size; y < (row + 1) * size; y++) {
        for (let x = col * size; x < (col + 1) * size - 4; x++) {
          const i = (y * width + x) * 4 + 1;
          delta += Math.abs(data.readUInt8(i) - data.readUInt8(i + 16));
        }
      }
      patches.push(delta / (size * (size - 4)));
    }
  }
  patches.sort((a, b) => a - b);
  return ((patches[31] ?? 0) + (patches[32] ?? 0)) / 2;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
