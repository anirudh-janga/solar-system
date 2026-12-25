import { execFileSync } from 'node:child_process';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Proves the lint rule that keeps core/ free of three.js actually fires,
// by linting a deliberately bad file as if it lived in core/.
const eslint = new ESLint();

async function restrictedImportErrors(code: string, filePath: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.filter((m) => m.ruleId === 'no-restricted-imports').length ?? -1;
}

describe('core/ boundary', () => {
  it('rejects importing three from core/', async () => {
    const code = "import { Vector3 } from 'three';\nexport const v = new Vector3();\n";
    expect(await restrictedImportErrors(code, 'src/core/fixture.ts')).toBe(1);
  });

  it('rejects three subpaths such as three/webgpu from core/', async () => {
    const code = "import { Color } from 'three/webgpu';\nexport const c = new Color();\n";
    expect(await restrictedImportErrors(code, 'src/core/fixture.ts')).toBe(1);
  });

  it('allows three outside core/', async () => {
    const code = "import { Vector3 } from 'three';\nexport const v = new Vector3();\n";
    expect(await restrictedImportErrors(code, 'src/gpu/fixture.ts')).toBe(0);
  });

  it('rejects importing core internals from outside, at any depth', async () => {
    for (const [from, file] of [
      ['../core/moon', 'src/worlds/fixture.ts'],
      ['./core/orbit', 'src/main.ts'],
      ['../../core/frames.ts', 'src/capture/viewpoints/fixture.ts'],
      ['../../src/core/hapke.ts', 'tools/capture/fixture.ts'],
    ] as const) {
      const code = `import { x } from '${from}';\nexport const y = x;\n`;
      expect(await restrictedImportErrors(code, file), from).toBe(1);
    }
    const reexport = "export { x } from '../core/moon';\n";
    expect(await restrictedImportErrors(reexport, 'src/worlds/fixture.ts')).toBe(1);
  });

  it('allows core/api, landmark catalogues and unrelated paths named core', async () => {
    for (const from of [
      '../core/api/orbit',
      '../core/landmarks/moon',
      'three/src/nodes/core/Node.js',
    ]) {
      const code = `import { x } from '${from}';\nexport const y = x;\n`;
      expect(await restrictedImportErrors(code, 'src/worlds/fixture.ts'), from).toBe(0);
    }
  });

  it('rejects core modules importing the public API', async () => {
    const code = "import { x } from './api/orbit';\nexport const y = x;\n";
    expect(await restrictedImportErrors(code, 'src/core/fixture.ts')).toBe(1);
  });

  // tools/ runs under Node, which needs .ts extensions all the way down; Vite does not notice.
  it.each(['geometry', 'marsSky', 'photometry'])('core/api/%s loads in plain Node', (area) => {
    const script = `await import('./src/core/api/${area}.ts')`;
    expect(() =>
      execFileSync(process.execPath, ['--input-type=module', '-e', script], { stdio: 'pipe' }),
    ).not.toThrow();
  });
});
