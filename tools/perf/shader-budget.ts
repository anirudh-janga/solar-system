// Shader budgets: what each program of a world may cost, and the rules that fail the build.
// Pure, so that every rule can be tested without compiling a shader.
import type { ShaderProgram } from './shader-build.ts';
import { analyseWgsl, addRanges, hashCalls, type EntryCost, type Range } from './wgsl-cost.ts';

/**
 * WGSL promises shaders at least this much private storage per entry point, and this much function
 * storage per function (https://www.w3.org/TR/WGSL/#limits). A shader over it may still run on
 * some browsers, and fail on others.
 */
export const STORAGE_LIMIT_BYTES = 8192;
export const PRIVATE_WARNING_BYTES = 4096;
/**
 * Hash evaluations per pixel that call for an investigation. They say nothing certain about frame
 * rate: one hash is not one cycle, and only a device can show how long a shader takes.
 */
export const SURFACE_HASH_TRIGGER = 350;
export const STACKED_HASH_TRIGGER = 500;

export const METRICS = [
  'privateBytes',
  'functionBytes',
  'hashCalls',
  'textureCalls',
  'derivatives',
  'transcendental',
] as const;
export type Metric = (typeof METRICS)[number];

/** Null: there is no constant upper bound. */
export type Costs = Readonly<Record<Metric, number | null>>;
export type StageName = 'vertex' | 'fragment';

export interface ProgramCost {
  readonly program: ShaderProgram;
  readonly stages: Readonly<Record<StageName, EntryCost>>;
}

export interface Raise {
  readonly program: string;
  readonly stage: StageName;
  readonly metric: Metric;
  readonly from: number | null;
  readonly to: number | null;
  readonly reason: string;
}

/** Permission to pass a hash trigger. `program` is `stacked` for the whole world. */
export interface HashException {
  readonly program: string;
  readonly allowed: number;
  readonly reason: string;
}

export interface WorldBudget {
  readonly programs: Readonly<Record<string, Readonly<Record<StageName, Costs>>>>;
  readonly exceptions: readonly HashException[];
  /** Every increase, oldest first. */
  readonly raises: readonly Raise[];
}

export const STACKED = 'stacked';

/** Analyses both shaders of a program, and names it when one cannot be read. */
export function costOf(program: ShaderProgram): ProgramCost {
  const stage = (name: StageName): EntryCost => {
    let found: readonly EntryCost[];
    try {
      found = analyseWgsl(program[name]).entries.filter((e) => e.stage === name);
    } catch (error) {
      throw new Error(`${program.key}, ${name} shader: ${String(error)}`, { cause: error });
    }
    const [entry] = found;
    if (entry === undefined || found.length > 1) {
      throw new Error(`${program.key}: expected one ${name} entry point, found ${found.length}`);
    }
    return entry;
  };
  return { program, stages: { vertex: stage('vertex'), fragment: stage('fragment') } };
}

/** The upper bounds that budgets hold. Bytes include padding, so they never flatter a shader. */
export function costsOf(entry: EntryCost): Costs {
  return {
    privateBytes: entry.privateBytes.padded,
    functionBytes: entry.largestFunction.bytes.padded,
    hashCalls: hashCalls(entry.work).max,
    textureCalls: entry.work.textureCalls.max,
    derivatives: entry.work.derivatives.max,
    transcendental: entry.work.transcendental.max,
  };
}

/**
 * Hashes on a pixel that every mesh of the world covers, all of them shaded: nothing hidden by
 * depth. No pixel costs more, except where instances of one mesh overlap each other.
 */
export function stackedHashes(costs: readonly ProgramCost[]): Range {
  return costs.reduce<Range>(
    (sum, { program, stages }) => {
      const one = hashCalls(stages.fragment.work);
      const draws = program.meshes * program.passes;
      return addRanges(sum, { min: 0, max: one.max === null ? null : one.max * draws });
    },
    { min: 0, max: 0 },
  );
}

const exceeds = (value: number | null, limit: number | null): boolean =>
  limit !== null && (value === null || value > limit);

const show = (value: number | null): string => (value === null ? 'unbounded' : String(value));

export interface Verdict {
  readonly failures: readonly string[];
  readonly warnings: readonly string[];
}

/** Compares a world with its budget. `budget` null: the world has none yet. */
export function judge(
  world: string,
  costs: readonly ProgramCost[],
  budget: WorldBudget | null,
): Verdict {
  const failures: string[] = [];
  const warnings: string[] = [];
  const allowedHashes = (program: string, trigger: number): number =>
    Math.max(
      trigger,
      ...(budget?.exceptions ?? []).filter((e) => e.program === program).map((e) => e.allowed),
    );

  for (const { program, stages } of costs) {
    for (const stage of ['vertex', 'fragment'] as const) {
      const entry = stages[stage];
      const where = `${world} / ${program.key} / ${stage}`;
      const cost = costsOf(entry);
      for (const unknown of entry.unknowns) failures.push(`${where}: cannot bound ${unknown}`);
      if (exceeds(cost.privateBytes, STORAGE_LIMIT_BYTES)) {
        failures.push(
          `${where}: ${show(cost.privateBytes)} B of private variables, over the portable limit of ${STORAGE_LIMIT_BYTES}`,
        );
      } else if (exceeds(cost.privateBytes, PRIVATE_WARNING_BYTES)) {
        warnings.push(
          `${where}: ${show(cost.privateBytes)} B of private variables, over ${PRIVATE_WARNING_BYTES}`,
        );
      }
      if (exceeds(cost.functionBytes, STORAGE_LIMIT_BYTES)) {
        failures.push(
          `${where}: ${show(cost.functionBytes)} B of variables in ${entry.largestFunction.name}, over the portable limit of ${STORAGE_LIMIT_BYTES}`,
        );
      }
      if (
        stage === 'fragment' &&
        exceeds(cost.hashCalls, allowedHashes(program.key, SURFACE_HASH_TRIGGER))
      ) {
        failures.push(
          `${where}: ${show(cost.hashCalls)} hashes per pixel, over the investigation trigger of ${SURFACE_HASH_TRIGGER} and any recorded exception`,
        );
      }
      const limits = budget?.programs[program.key]?.[stage];
      if (limits === undefined) {
        failures.push(`${where}: no budget`);
        continue;
      }
      for (const metric of METRICS) {
        if (exceeds(cost[metric], limits[metric])) {
          failures.push(
            `${where}: ${metric} is ${show(cost[metric])}, budget ${show(limits[metric])}`,
          );
        }
      }
    }
  }
  const stacked = stackedHashes(costs).max;
  if (exceeds(stacked, allowedHashes(STACKED, STACKED_HASH_TRIGGER))) {
    failures.push(
      `${world}: up to ${show(stacked)} hashes stacked on one pixel, over the investigation trigger of ${STACKED_HASH_TRIGGER} and any recorded exception`,
    );
  }
  const present = new Set(costs.map(({ program }) => program.key));
  for (const key of Object.keys(budget?.programs ?? {})) {
    if (!present.has(key)) failures.push(`${world} / ${key}: has a budget but is not drawn`);
  }
  return { failures, warnings };
}

/** The budget that fits `costs` exactly. Throws when a value goes up and no reason is given. */
export function acceptCosts(
  costs: readonly ProgramCost[],
  before: WorldBudget | null,
  reason: string | null,
): WorldBudget {
  const programs: Record<string, Record<StageName, Costs>> = {};
  const raises: Raise[] = [];
  const names = costs.map(({ program }) => program.key);
  for (const { program, stages } of costs) {
    const now = { vertex: costsOf(stages.vertex), fragment: costsOf(stages.fragment) };
    programs[program.key] = now;
    raises.push(...increases(program.key, baseline(program.key, before, names), now, reason ?? ''));
  }
  if (raises.length > 0 && (reason === null || reason.trim() === '')) {
    const list = raises.map((r) => `${r.program} ${r.stage} ${r.metric}`).join(', ');
    throw new Error(`these budgets go up, so --reason is needed: ${list}`);
  }
  return {
    programs,
    exceptions: before?.exceptions ?? [],
    raises: [...(before?.raises ?? []), ...raises],
  };
}

/**
 * What a program is compared with. One that is new while others disappeared may be a rename, so it
 * is held to the highest numbers of those that went. Undefined: a new program, nothing to compare.
 */
function baseline(
  program: string,
  before: WorldBudget | null,
  names: readonly string[],
): Readonly<Record<StageName, Costs>> | undefined {
  const same = before?.programs[program];
  if (same !== undefined || before === null) return same;
  const gone = Object.keys(before.programs).filter((key) => !names.includes(key));
  const highest = (stage: StageName): Costs =>
    Object.fromEntries(
      METRICS.map((metric) => {
        const values = gone.map((key) => before.programs[key]?.[stage][metric] ?? null);
        return [metric, values.includes(null) ? null : Math.max(...values.map(Number))];
      }),
    ) as Record<Metric, number | null>;
  return gone.length === 0
    ? undefined
    : { vertex: highest('vertex'), fragment: highest('fragment') };
}

function increases(
  program: string,
  before: Readonly<Record<StageName, Costs>> | undefined,
  now: Readonly<Record<StageName, Costs>>,
  reason: string,
): Raise[] {
  if (before === undefined) return [];
  return (['vertex', 'fragment'] as const).flatMap((stage) =>
    METRICS.filter((metric) => exceeds(now[stage][metric], before[stage][metric])).map(
      (metric) => ({
        program,
        stage,
        metric,
        from: before[stage][metric],
        to: now[stage][metric],
        reason,
      }),
    ),
  );
}

/** Budgets and exceptions that went up between two versions of the file without a new reason. */
export function unexplainedRaises(world: string, before: WorldBudget, now: WorldBudget): string[] {
  const recorded = now.raises.slice(before.raises.length);
  const problems: string[] = [];
  if (JSON.stringify(now.raises.slice(0, before.raises.length)) !== JSON.stringify(before.raises)) {
    problems.push(`${world}: earlier entries in "raises" were changed; only add new ones`);
  }
  const names = Object.keys(now.programs);
  for (const [program, limits] of Object.entries(now.programs)) {
    for (const up of increases(program, baseline(program, before, names), limits, '')) {
      const explained = recorded.some(
        (r) =>
          r.program === program &&
          r.stage === up.stage &&
          r.metric === up.metric &&
          // The number may have come down again after the rise that was explained.
          !exceeds(up.to, r.to),
      );
      if (!explained) {
        problems.push(
          `${world} / ${program} / ${up.stage}: ${up.metric} budget raised from ${show(up.from)} to ${show(up.to)} without a reason in "raises"`,
        );
      }
    }
  }
  for (const { program, allowed, reason } of now.exceptions) {
    const old = before.exceptions.filter((e) => e.program === program);
    const higher = old.length > 0 && old.every((e) => allowed > e.allowed);
    if (higher && old.some((e) => e.reason === reason)) {
      problems.push(`${world} / ${program}: exception raised to ${allowed} with its old reason`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Reading the JSON file

type Json = Readonly<Record<string, unknown>>;

function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${what} must be an object`);
  }
  return value as Json;
}

function list(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new TypeError(`${what} must be a list`);
  return value;
}

function text(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${what} must be a non-empty string`);
  }
  return value;
}

function amount(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${what} must be a whole number, 0 or more, got ${String(value)}`);
  }
  return value;
}

const limit = (value: unknown, what: string): number | null =>
  value === null ? null : amount(value, what);

function oneOf<T extends string>(value: unknown, options: readonly T[], what: string): T {
  const found = options.find((option) => option === value);
  if (found === undefined) {
    throw new RangeError(`${what} must be one of ${options.join(', ')}, got ${String(value)}`);
  }
  return found;
}

function onlyKeys(value: Json, keys: readonly string[], what: string): void {
  const extra = Object.keys(value).filter((key) => !keys.includes(key));
  if (extra.length > 0) throw new TypeError(`${what} has unknown fields: ${extra.join(', ')}`);
}

/** Checks a budget file. Throws, naming the field, on anything missing, misspelt or out of range. */
export function parseBudget(value: unknown): WorldBudget {
  const file = object(value, 'budget');
  onlyKeys(file, ['programs', 'exceptions', 'raises'], 'budget');
  const programs = Object.fromEntries(
    Object.entries(object(file['programs'], 'programs')).map(([key, stages]) => {
      const both = object(stages, key);
      onlyKeys(both, ['vertex', 'fragment'], key);
      const costs = (stage: StageName): Costs => {
        const at = `${key}.${stage}`;
        const fields = object(both[stage], at);
        onlyKeys(fields, METRICS, at);
        return Object.fromEntries(
          METRICS.map((metric) => [metric, limit(fields[metric], `${at}.${metric}`)]),
        ) as Record<Metric, number | null>;
      };
      return [key, { vertex: costs('vertex'), fragment: costs('fragment') }];
    }),
  );
  return {
    programs,
    exceptions: list(file['exceptions'], 'exceptions').map((entry, i) => {
      const at = `exceptions[${i}]`;
      const fields = object(entry, at);
      onlyKeys(fields, ['program', 'allowed', 'reason'], at);
      return {
        program: text(fields['program'], `${at}.program`),
        allowed: amount(fields['allowed'], `${at}.allowed`),
        reason: text(fields['reason'], `${at}.reason`),
      };
    }),
    raises: list(file['raises'], 'raises').map((entry, i) => {
      const at = `raises[${i}]`;
      const fields = object(entry, at);
      onlyKeys(fields, ['program', 'stage', 'metric', 'from', 'to', 'reason'], at);
      return {
        program: text(fields['program'], `${at}.program`),
        stage: oneOf(fields['stage'], ['vertex', 'fragment'] as const, `${at}.stage`),
        metric: oneOf(fields['metric'], METRICS, `${at}.metric`),
        from: limit(fields['from'], `${at}.from`),
        to: limit(fields['to'], `${at}.to`),
        reason: text(fields['reason'], `${at}.reason`),
      };
    }),
  };
}
