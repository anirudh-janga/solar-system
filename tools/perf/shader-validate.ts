// npm run shader:validate
// Gives the WGSL that `npm run shader:cost` saved to a real compiler: Tint, in the Chromium that
// Playwright pins, on its software adapter. shader:cost measures and does not validate, so this is
// the check that the text is WGSL at all. Safari has its own compiler, which this says nothing about.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { chromium } from 'playwright';

const SWIFTSHADER_FLAGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--use-webgpu-adapter=swiftshader',
  '--use-angle=swiftshader',
];
/** Never contacted: the page is answered here. WebGPU exists only on a secure origin. */
const PAGE = 'https://shaders.invalid/';

const root = join(import.meta.dirname, '..', '..');
const folder = join(root, '.cache', 'wgsl');
if (!existsSync(folder)) {
  console.error('No shaders in .cache/wgsl. Run `npm run shader:cost` first.');
  process.exit(1);
}
const files = readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.wgsl'))
  .sort()
  .map((file) => join(folder, file));
if (files.length === 0) throw new Error(`no .wgsl files in ${folder}`);

const browser = await chromium.launch({ args: SWIFTSHADER_FLAGS });
let failed = 0;
try {
  const page = await browser.newPage();
  await page.route(PAGE, (route) => route.fulfill({ contentType: 'text/html', body: '<p>' }));
  await page.goto(PAGE);

  /** Compile errors of one shader; none if it is valid. */
  const compile = (code: string): Promise<string[]> =>
    page.evaluate(async (source) => {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter === null) throw new Error('no WebGPU adapter');
      const device = await adapter.requestDevice();
      device.pushErrorScope('validation');
      const info = await device.createShaderModule({ code: source }).getCompilationInfo();
      const scope = await device.popErrorScope();
      const errors = info.messages
        .filter((m) => m.type === 'error')
        .map((m) => `line ${m.lineNum}: ${m.message}`);
      if (errors.length === 0 && scope !== null) errors.push(scope.message);
      device.destroy();
      return errors;
    }, code);

  // Proves that this setup can fail before trusting it to pass.
  if ((await compile('@fragment fn main() { let a : f32 = 1u; }')).length === 0) {
    throw new Error('the browser accepted a shader with a type error');
  }

  for (const file of files) {
    const errors = await compile(readFileSync(file, 'utf8'));
    if (errors.length === 0) continue;
    failed++;
    console.error(`FAIL ${relative(root, file)}\n  ${errors.join('\n  ')}`);
  }

  // For information: does this browser enforce the storage limit that shader:cost enforces?
  const oversized =
    'var<private> a : array<vec4<f32>, 600>; @fragment fn main() -> @location(0) vec4<f32> { return a[0]; }';
  const enforced = (await compile(oversized)).length > 0;
  console.log(
    `Chromium ${browser.version()} ${enforced ? 'rejects' : 'accepts'} 9,600 B of private storage`,
  );
} finally {
  await browser.close();
}
if (failed > 0) process.exit(1);
console.log(`ok: ${files.length} shaders are valid WGSL`);
