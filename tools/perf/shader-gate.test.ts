import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REVISION } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import {
  acceptCosts,
  costOf,
  judge,
  parseBudget,
  stackedHashes,
  unexplainedRaises,
  type ProgramCost,
  type WorldBudget,
} from './shader-budget';
import { buildWorldShaders, type ShaderProgram } from './shader-build';

const fixtures = join(import.meta.dirname, 'fixtures');

interface Shape {
  readonly key?: string;
  /** f32 variables in private storage, 4 bytes each. */
  readonly privateFloats?: number;
  /** f32 variables in one function's storage. */
  readonly localFloats?: number;
  readonly hashes?: number;
  readonly body?: string;
  readonly passes?: number;
  readonly meshes?: number;
}

function program(shape: Shape = {}): ProgramCost {
  const { privateFloats = 1, localFloats = 1, hashes = 0, body = '' } = shape;
  const fragment = `
var<private> store : array<f32, ${privateFloats}>;
fn hash31(p : vec3<f32>) -> f32 { return p.x; }
fn work() { var local : array<f32, ${localFloats}>; }
@fragment fn main() -> @location(0) vec4<f32> {
  work(); store[0] = 1.0; ${body}
  for (var i = 0; i < ${hashes}; i++) { store[0] = hash31(vec3<f32>()); }
  return vec4<f32>(store[0]);
}`;
  const facts: ShaderProgram = {
    key: shape.key ?? 'mesh',
    meshes: shape.meshes ?? 1,
    variants: 1,
    vertex: '@vertex fn main() -> @builtin(position) vec4<f32> { return vec4<f32>(); }',
    fragment,
    passes: shape.passes ?? 1,
    blend: 'opaque',
    samples: 4,
    instances: 1,
    coveredFraction: 1,
  };
  return costOf(facts);
}

const fitting = (...costs: ProgramCost[]): WorldBudget => acceptCosts(costs, null, null);
const failures = (
  cost: ProgramCost,
  budget: WorldBudget | null = fitting(cost),
): readonly string[] => judge('w', [cost], budget).failures;

describe('limits', () => {
  it('warns above 4,096 bytes of private storage and fails above 8,192', () => {
    const at = (bytes: number) => {
      const cost = program({ privateFloats: bytes / 4 });
      const { failures: failed, warnings } = judge('w', [cost], fitting(cost));
      return [warnings.length, failed.length];
    };
    expect(at(4096)).toEqual([0, 0]);
    expect(at(4100)).toEqual([1, 0]);
    expect(at(8192)).toEqual([1, 0]);
    expect(at(8196)).toEqual([0, 1]);
  });

  it('fails above 8,192 bytes in one function, and names the function', () => {
    // The loop counter lives in main, so `work` holds the array alone.
    expect(failures(program({ localFloats: 2048 }))).toEqual([]);
    expect(failures(program({ localFloats: 2049 }))).toEqual([
      expect.stringContaining('8196 B of variables in work'),
    ]);
  });

  it('fails above 350 hashes without an exception, and above the exception with one', () => {
    expect(failures(program({ hashes: 350 }))).toEqual([]);
    const over = program({ hashes: 351 });
    expect(failures(over)).toEqual([expect.stringContaining('351 hashes per pixel')]);
    const excused = (allowed: number): WorldBudget => ({
      ...fitting(over),
      exceptions: [{ program: 'mesh', allowed, reason: 'test' }],
    });
    expect(failures(over, excused(351))).toEqual([]);
    expect(failures(over, excused(350))).toHaveLength(1);
  });

  it('adds up meshes and passes for the stacked pixel, and fails above 500', () => {
    const costs = [
      program({ key: 'a', hashes: 100, passes: 2 }),
      program({ key: 'b', hashes: 100, meshes: 3 }),
    ];
    expect(stackedHashes(costs)).toEqual({ min: 0, max: 500 });
    expect(judge('w', costs, fitting(...costs)).failures).toEqual([]);
    const more = [...costs, program({ key: 'c', hashes: 1 })];
    expect(judge('w', more, fitting(...more)).failures).toEqual([
      expect.stringContaining('up to 501 hashes stacked'),
    ]);
  });

  it('fails on work without a bound even when the budget says null', () => {
    const cost = program({ body: 'loop { if (store[0] > 0.5) { break; } }' });
    expect(failures(cost)).toEqual([expect.stringContaining('cannot bound main: loop')]);
  });

  it('names the program when its shader cannot be read', () => {
    const { program: good } = program({ key: 'broken one' });
    expect(() => costOf({ ...good, fragment: '@fragment fn main() {' })).toThrow('broken one');
    expect(() => costOf({ ...good, fragment: good.vertex })).toThrow('expected one fragment entry');
  });
});

describe('budgets', () => {
  it('fails on a missing program, a rise, and a budget nothing uses', () => {
    const cost = program({ hashes: 10 });
    expect(failures(cost, null)).toHaveLength(2);
    expect(failures(program({ hashes: 11 }), fitting(cost))).toEqual([
      'w / mesh / fragment: hashCalls is 11, budget 10',
    ]);
    expect(failures(program({ hashes: 9 }), fitting(cost))).toEqual([]);
    const other = program({ key: 'gone' });
    expect(failures(cost, fitting(cost, other))).toEqual([expect.stringContaining('w / gone')]);
  });

  it('accepts a fall freely but a rise only with a reason, and records it', () => {
    const before = fitting(program({ hashes: 10 }));
    const higher = [program({ hashes: 12 })];
    expect(acceptCosts([program({ hashes: 5 })], before, null).raises).toEqual([]);
    expect(() => acceptCosts(higher, before, null)).toThrow('mesh fragment hashCalls');
    expect(() => acceptCosts(higher, before, '  ')).toThrow('--reason');
    expect(acceptCosts(higher, before, 'finer dust').raises).toEqual([
      {
        program: 'mesh',
        stage: 'fragment',
        metric: 'hashCalls',
        from: 10,
        to: 12,
        reason: 'finer dust',
      },
    ]);
  });

  it('notices a budget file raised by hand', () => {
    const before = fitting(program({ hashes: 10 }));
    const byHand = fitting(program({ hashes: 12 }));
    const recorded = acceptCosts([program({ hashes: 12 })], before, 'finer dust');
    expect(unexplainedRaises('w', before, before)).toEqual([]);
    expect(unexplainedRaises('w', before, recorded)).toEqual([]);
    expect(unexplainedRaises('w', before, byHand)).toEqual([
      expect.stringContaining('raised from 10 to 12 without a reason'),
    ]);
    // An old reason does not cover a new rise, and history stays.
    const later = { ...recorded, programs: fitting(program({ hashes: 13 })).programs };
    expect(unexplainedRaises('w', recorded, later)).toHaveLength(1);
    expect(unexplainedRaises('w', recorded, { ...recorded, raises: [] })).toEqual([
      expect.stringContaining('earlier entries'),
    ]);
  });
});

describe('ways around the comparison', () => {
  it('accepts a number that came down again after an explained rise', () => {
    const before = fitting(program({ hashes: 10 }));
    const up = acceptCosts([program({ hashes: 12 })], before, 'finer dust');
    const down = acceptCosts([program({ hashes: 11 })], up, null);
    expect(unexplainedRaises('w', before, down)).toEqual([]);
  });

  it('notices a higher exception that keeps its old reason', () => {
    const excused = (allowed: number, reason: string): WorldBudget => ({
      ...fitting(program()),
      exceptions: [{ program: 'stacked', allowed, reason }],
    });
    const before = excused(804, 'old');
    expect(unexplainedRaises('w', before, excused(5000, 'old'))).toHaveLength(1);
    expect(unexplainedRaises('w', before, excused(5000, 'a second moon'))).toEqual([]);
    expect(unexplainedRaises('w', before, excused(700, 'old'))).toEqual([]);
  });

  it('compares a renamed program with the one that went away', () => {
    const before = fitting(program({ key: 'surface', hashes: 304 }));
    const renamed = (hashes: number): ProgramCost => program({ key: 'ground', hashes });
    expect(() => acceptCosts([renamed(349)], before, null)).toThrow('ground fragment hashCalls');
    expect(unexplainedRaises('w', before, fitting(renamed(349)))).toHaveLength(1);
    expect(acceptCosts([renamed(304)], before, null).raises).toEqual([]);
    // Next to the old one it is simply new.
    const both = [program({ key: 'surface', hashes: 304 }), renamed(349)];
    expect(acceptCosts(both, before, null).raises).toEqual([]);
  });
});

describe('parseBudget', () => {
  const good = (): Record<string, unknown> =>
    JSON.parse(JSON.stringify(fitting(program()))) as Record<string, unknown>;

  it('reads back what acceptCosts writes', () => {
    expect(parseBudget(good())).toEqual(fitting(program()));
  });

  it.each<readonly [string, unknown]>([
    ['a list', []],
    ['null', null],
    ['a missing field', { programs: {}, exceptions: [] }],
    ['an unknown field', { ...good(), exeptions: [] }],
    ['a program without a stage', { ...good(), programs: { mesh: { vertex: {} } } }],
    ['an exception without a reason', { ...good(), exceptions: [{ program: 'a', allowed: 1 }] }],
    ['a blank reason', { ...good(), exceptions: [{ program: 'a', allowed: 1, reason: ' ' }] }],
    ...[-1, 1.5, NaN, Infinity, '400'].map(
      (allowed) =>
        [
          `allowed: ${String(allowed)}`,
          { ...good(), exceptions: [{ program: 'a', allowed, reason: 'r' }] },
        ] as const,
    ),
  ])('rejects %s', (_, value) => {
    expect(() => parseBudget(value)).toThrow();
  });
});

describe('building shaders without a GPU', () => {
  // The builder uses private three.js API. If this fails after an upgrade, read
  // WebGPUBackend.createNodeBuilder and NodeManager._createNodeBuilder in the new version.
  it('gets WGSL for both stages from the pinned three.js', async () => {
    expect(REVISION).toBe('184');
    const globalsBefore = Object.getOwnPropertyNames(globalThis).sort();
    const [world] = await buildWorldShaders({ worldsDir: join(fixtures, 'worlds') });
    expect(world?.id).toBe('oversized');
    expect(world?.programs.map((p) => p.key)).toEqual(['oversized', 'output pass']);
    expect(world?.programs[0]?.fragment).toContain('@fragment');
    expect(world?.programs[0]?.vertex).toContain('@vertex');
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globalsBefore);
  });
});

describe('npm run shader:cost', () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'shader-cost.ts'), ...args], {
      encoding: 'utf8',
    });

  it('fails on the oversized world, for its size and nothing else', () => {
    const { status, stderr } = run(
      ...['--worlds', join(fixtures, 'worlds'), '--budgets', join(fixtures, 'budgets')],
    );
    expect(status).toBe(1);
    expect(stderr.split('\n').filter((line) => line.startsWith('FAIL'))).toEqual([
      'FAIL oversized / oversized / fragment: 9664 B of private variables, over the portable limit of 8192',
    ]);
  });

  it('is what npm run shader:cost and npm run check run', () => {
    const root = join(import.meta.dirname, '..', '..');
    const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(scripts['shader:cost']).toBe('node tools/perf/shader-cost.ts');
    expect(scripts['check']).toContain('npm run shader:cost');
  });
});
