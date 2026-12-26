// npm run shader:cost
// Prints what every shader of every world costs, and fails when one breaks a storage limit, passes
// a hash trigger without a recorded exception, or grows past its budget in tools/perf/budgets/.
// Needs no GPU and no browser. See tools/perf/README.md for what the numbers mean.
//
//   --accept [--reason "why"]  write budgets that fit the current shaders; a rise needs the reason
//   --base <git ref>           also fail if a budget file rose since <ref> without a reason
//   --worlds <dir> --budgets <dir>  scan other folders (the tests' fixtures)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import {
  acceptCosts,
  costOf,
  judge,
  parseBudget,
  stackedHashes,
  unexplainedRaises,
  type ProgramCost,
  type WorldBudget,
} from './shader-budget.ts';
import { buildWorldShaders, REFERENCE_VIEW, type WorldShaders } from './shader-build.ts';
import { hashCalls, type Range } from './wgsl-cost.ts';

const root = join(import.meta.dirname, '..', '..');
const { values: options } = parseArgs({
  options: {
    accept: { type: 'boolean', default: false },
    reason: { type: 'string' },
    base: { type: 'string' },
    worlds: { type: 'string' },
    budgets: { type: 'string', default: join(import.meta.dirname, 'budgets') },
  },
});

function range({ min, max }: Range): string {
  if (max === null) return `${min}..unbounded`;
  return min === max ? String(max) : `${min}..${max}`;
}

function print(world: string, costs: readonly ProgramCost[]): void {
  console.log(`\n${world}`);
  const rows = costs.flatMap(({ program, stages }) =>
    (['fragment', 'vertex'] as const).map((stage) => {
      const { privateBytes, largestFunction, work } = stages[stage];
      const drawn = stage === 'fragment';
      return {
        program: drawn ? program.key : '',
        meshes: drawn ? String(program.meshes) : '',
        variants: drawn ? String(program.variants) : '',
        stage,
        'private B': `${privateBytes.size} (${privateBytes.padded})`,
        'function B': `${largestFunction.bytes.size} (${largestFunction.bytes.padded})`,
        hash: range(hashCalls(work)),
        gradNoise: range(work.gradNoise3D),
        craters: range(work.craterField3D),
        texture: range(work.textureCalls),
        deriv: range(work.derivatives),
        transc: range(work.transcendental),
        roots: range(work.roots),
        operators: range(work.operators),
        draws: drawn ? `${program.passes} ${program.blend}, ${program.samples}xAA` : '',
        instances: drawn ? String(program.instances) : '',
        covers: !drawn
          ? ''
          : program.coveredFraction === null
            ? 'unknown'
            : `${(program.coveredFraction * 100).toFixed(1)}%`,
      };
    }),
  );
  const first = rows[0];
  if (first === undefined) return;
  const columns = Object.keys(first) as (keyof typeof first)[];
  const width = columns.map((c) => Math.max(c.length, ...rows.map((r) => r[c].length)));
  const line = (cells: readonly string[]): string =>
    `  ${cells.map((cell, i) => cell.padEnd(width[i] ?? 0)).join('  ')}`.trimEnd();
  console.log(line(columns));
  for (const row of rows) console.log(line(columns.map((c) => row[c])));
  console.log(
    `  worst stacked pixel: at most ${range({ ...stackedHashes(costs), min: 0 })} hashes`,
  );
}

function readBudget(id: string): WorldBudget | null {
  const file = join(options.budgets, `${id}.json`);
  if (!existsSync(file)) return null;
  try {
    return parseBudget(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    throw new Error(`${file}: ${String(error)}`, { cause: error });
  }
}

/** The budget as it was at `ref`, or null if the file did not exist there. */
function budgetAt(ref: string, id: string): WorldBudget | null {
  // Fails here on a ref that git does not have, which must not look like a missing file.
  execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { cwd: root });
  const path = relative(root, join(options.budgets, `${id}.json`));
  const listed = execFileSync('git', ['ls-tree', '--name-only', ref, '--', path], {
    cwd: root,
    encoding: 'utf8',
  });
  if (listed.trim() === '') return null;
  const json = execFileSync('git', ['show', `${ref}:${path}`], { cwd: root, encoding: 'utf8' });
  return parseBudget(JSON.parse(json));
}

/** Keeps the shader text, to read and to compare between two versions of the code. */
function saveWgsl(worlds: readonly WorldShaders[]): string {
  const folder = join(root, '.cache', 'wgsl');
  rmSync(folder, { recursive: true, force: true });
  for (const { id, programs } of worlds) {
    mkdirSync(join(folder, id), { recursive: true });
    for (const program of programs) {
      const name = program.key.replaceAll(/[^\w-]+/g, '-');
      writeFileSync(join(folder, id, `${name}.vertex.wgsl`), program.vertex);
      writeFileSync(join(folder, id, `${name}.fragment.wgsl`), program.fragment);
    }
  }
  return folder;
}

const started = performance.now();
const worlds = await buildWorldShaders(
  options.worlds === undefined ? {} : { worldsDir: options.worlds },
);
// Not for other folders: shader:validate must find the app's shaders there, not a fixture's.
const folder = options.worlds === undefined ? saveWgsl(worlds) : null;

const failures: string[] = [];
const warnings: string[] = [];
for (const { id, programs } of worlds) {
  const costs = programs.map(costOf);
  print(id, costs);
  let budget = readBudget(id);
  if (options.accept) {
    budget = acceptCosts(costs, budget, options.reason ?? null);
    mkdirSync(options.budgets, { recursive: true });
    writeFileSync(join(options.budgets, `${id}.json`), `${JSON.stringify(budget, null, 2)}\n`);
  }
  const verdict = judge(id, costs, budget);
  failures.push(...verdict.failures);
  warnings.push(...verdict.warnings);
  const before = options.base === undefined ? null : budgetAt(options.base, id);
  if (before !== null && budget !== null) failures.push(...unexplainedRaises(id, before, budget));
}

console.log(`
bytes: WGSL SizeOf (with padding); budgets and limits use the padded number
hash, gradNoise, craters, texture ...: per pixel or per vertex, all calls below the entry point
variants: different shader texts behind one row, alike but for their constants
covers: at the default view, ${REFERENCE_VIEW.width}x${REFERENCE_VIEW.height}. Work done at startup (bakes) is outside this scan
shader text: ${folder === null ? 'not saved' : relative(root, folder)}, ${((performance.now() - started) / 1000).toFixed(1)} s`);
for (const warning of warnings) console.log(`warning: ${warning}`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  console.error('If a rise is intended: npm run shader:cost -- --accept --reason "why"');
  process.exit(1);
}
console.log('ok: every shader is within its budget');
