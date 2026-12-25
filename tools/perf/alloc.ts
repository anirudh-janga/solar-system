// npm run alloc
// Measures JavaScript allocation in the interactive render loop: 600 frames under Chrome's
// sampling heap profiler, every sample attributed to the code that allocated it. Fails if
// any allocation on the per-frame path comes from this repo's code. Allocation inside
// three.js is reported, not failed: it is measured here so it can be tracked, not fixed.
//
// Runs against the Vite dev server rather than the bundle, so that src/ and three.js arrive
// as separate script URLs and each allocation can be attributed to one or the other.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { listWorldIdsNode } from '../../src/worlds/registry.node.ts';
import {
  attribute,
  mergeAttributions,
  type Attribution,
  type SamplingProfile,
} from './attribute.ts';

const SWIFTSHADER_FLAGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--use-webgpu-adapter=swiftshader',
  '--use-angle=swiftshader',
];

const WARMUP_FRAMES = 600;
const MEASURED_FRAMES = 600;
const CHUNK_FRAMES = 50;
const SAMPLING_INTERVAL = 64;

const root = join(import.meta.dirname, '..', '..');

async function framesRendered(page: import('playwright').Page): Promise<number> {
  return page.evaluate(() => window.__stats?.frames ?? 0);
}

const FRAMES_WAIT_MS = 1_800_000;

async function main(): Promise<number> {
  const availableWorlds = await listWorldIdsNode();
  const args = process.argv.slice(2);
  const world = args.find((a) => a.startsWith('world='))?.slice('world='.length) ?? 'moon';
  if (!availableWorlds.includes(world)) {
    throw new Error(`no world "${world}": available worlds are ${availableWorlds.join(', ')}`);
  }
  const extraQuery = args
    .filter((a) => !a.startsWith('world='))
    .map((p) => `&${p}`)
    .join('');
  const reportName =
    ['alloc', ...process.argv.slice(2).map((p) => p.replace(/[^\w]/g, ''))].join('-') + '.json';

  const server = await createServer({
    root,
    logLevel: 'silent',
    server: {
      port: 0,
      strictPort: false,
      watch: { ignored: ['**/.cache/**', '**/pipeline/**', '**/public/terrain/**'] },
    },
  });
  await server.listen();
  const base = server.resolvedUrls?.local[0];
  if (base === undefined) throw new Error('vite dev server did not report a URL');

  const browser = await chromium.launch({ args: SWIFTSHADER_FLAGS });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}?world=${encodeURIComponent(world)}&software${extraQuery}`);
    await page.waitForFunction(() => document.documentElement.dataset['ready'] === 'true', null, {
      timeout: 180_000,
    });
    await page.waitForFunction((n) => (window.__stats?.frames ?? 0) >= n, WARMUP_FRAMES, {
      timeout: FRAMES_WAIT_MS,
      polling: 250,
    });

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const startFrame = await framesRendered(page);
    const startTime = Date.now();
    const deadline = startTime + FRAMES_WAIT_MS;
    const parts: Attribution[] = [];
    let frames = 0;
    let chunks = 0;
    while (frames < MEASURED_FRAMES) {
      await cdp.send('HeapProfiler.startSampling', {
        samplingInterval: SAMPLING_INTERVAL,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
      const from = await framesRendered(page);
      await page.waitForFunction(
        (n) => (window.__stats?.frames ?? 0) >= n,
        from + Math.min(CHUNK_FRAMES, MEASURED_FRAMES - frames) + 1,
        { timeout: Math.max(1, deadline - Date.now()), polling: 250 },
      );
      const to = await framesRendered(page);
      const { profile } = (await cdp.send('HeapProfiler.stopSampling')) as {
        profile: SamplingProfile;
      };
      parts.push(attribute(profile));
      frames += Math.max(0, to - from - 1);
      chunks++;
    }
    const unsampledFrames = (await framesRendered(page)) - startFrame - frames;
    const seconds = (Date.now() - startTime) / 1000;
    if (errors.length > 0) throw new Error(`page errors: ${errors.join(' | ')}`);

    const result = mergeAttributions(parts);
    const perFrame = (bytes: number): string => (bytes / frames).toFixed(1);
    const report = {
      frames,
      seconds,
      samplingInterval: SAMPLING_INTERVAL,
      chunks,
      unsampledFrames,
      perFrameBytes: {
        frameLoopTotal: result.frameLoop.bytes / frames,
        ours: result.frameLoop.ours.bytes / frames,
        three: result.frameLoop.three.bytes / frames,
        other: result.frameLoop.other.bytes / frames,
      },
      ourSites: result.frameLoop.ours.sites,
      threeSites: result.frameLoop.three.sites.slice(0, 15),
      outsideFrameLoopBytes: result.outside.bytes,
    };
    mkdirSync(join(root, 'captures'), { recursive: true });
    writeFileSync(join(root, 'captures', reportName), `${JSON.stringify(report, null, 2)}\n`);

    console.log(
      `${frames} frames in ${seconds.toFixed(1)} s, sampling every ${SAMPLING_INTERVAL} bytes, in ${chunks} chunks (${unsampledFrames} frames between them not counted)`,
    );
    console.log(`per-frame allocation on the frame path (sampled estimate):`);
    console.log(
      `  ours (src/)      ${perFrame(result.frameLoop.ours.bytes)} B  in ${result.frameLoop.ours.samples} samples`,
    );
    console.log(
      `  three.js         ${perFrame(result.frameLoop.three.bytes)} B  in ${result.frameLoop.three.samples} samples`,
    );
    console.log(
      `  other/native     ${perFrame(result.frameLoop.other.bytes)} B  in ${result.frameLoop.other.samples} samples`,
    );
    for (const site of result.frameLoop.three.sites.slice(0, 8)) {
      console.log(`    three: ${site.bytes} B total at ${site.site}`);
    }
    if (result.frameLoop.ours.samples > 0) {
      for (const site of result.frameLoop.ours.sites)
        console.log(`    OURS: ${site.bytes} B at ${site.site}`);
      console.log('FAIL: the frame loop allocates in src/');
      return 1;
    }
    console.log('ok: no allocation sampled in src/ on the frame path');
    return 0;
  } finally {
    await browser.close();
    await server.close();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
