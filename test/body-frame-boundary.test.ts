import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Proves that the lint rule against taking the scene origin for a body's centre fires, and keeps
// the files that still do it from doing it more often.
const eslint = new ESLint();
const scenes = join(import.meta.dirname, '..', 'src', 'scenes');

async function errors(expression: string, filePath: string): Promise<number> {
  const code = `import { normalize, positionWorld } from 'three/tsl';\nexport const n = ${expression};\n`;
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length ?? -1;
}

describe('normalize(positionWorld)', () => {
  it.each(['normalize(positionWorld)', 'positionWorld.normalize()'])('rejects %s', async (code) => {
    expect(await errors(code, 'src/scenes/fixture.ts')).toBe(1);
  });

  it('allows a direction from the body’s own centre', async () => {
    const code = 'normalize(positionWorld.sub(centre))';
    expect(await errors(code, 'src/scenes/fixture.ts')).toBe(0);
  });

  it('is left in three files, once each', () => {
    const uses = readdirSync(scenes)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file) => {
        const source = readFileSync(join(scenes, file), 'utf8');
        const found = source.match(
          /normalize\(\s*positionWorld\s*,?\s*\)|positionWorld\s*\.normalize\(/g,
        );
        return [file, found?.length ?? 0] as const;
      })
      .filter(([, count]) => count > 0);
    expect(uses).toEqual([
      ['proceduralMars.ts', 1],
      ['proceduralMercury.ts', 1],
      ['proceduralMoon.ts', 1],
    ]);
  });
});
