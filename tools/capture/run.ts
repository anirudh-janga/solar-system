// npm run capture [-- <viewpoint id> ...]
// Serves the production build, renders each procedural viewpoint in headless Chromium on
// SwiftShader WebGPU, verifies readiness, float32 reversed-Z depth, zero page/console errors,
// and writes captures/<id>.png plus a JSON sidecar.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { PNG } from 'pngjs';
import { preview } from 'vite';
import type { CaptureReport } from '../../src/capture/protocol.ts';
import { findViewpoint, type Viewpoint } from '../../src/capture/viewpoints.ts';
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

const worldOf = (viewpoint: Viewpoint): 'moon' | 'mars' | 'mercury' =>
  viewpoint.scene === 'mars' ? 'mars' : viewpoint.scene === 'mercury' ? 'mercury' : 'moon';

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
    await page.goto(`${baseUrl}${worldOf(viewpoint)}/?capture=${encodeURIComponent(viewpoint.id)}`);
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
    const png = await page.locator('#app').screenshot({ animations: 'disabled', caret: 'hide' });
    return { png, report };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const ids = process.argv.slice(2);
  const targetIds = ids.length === 0 ? [...DEFAULT_SHOWCASE_IDS] : ids;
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
        // This sunlit view contains only terrain. Require local contrast across
        // the frame so a single sharp rim cannot hide a blurred landscape.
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
