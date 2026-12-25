// Browser world registry: discovers worlds by convention using Vite globs.
// Metadata (*.meta.ts) is tiny and pure TypeScript; world modules (*.ts) are loaded lazily
// as separate dynamic chunks so no world's shaders enter another route's initial bundle.
import type { Stage, StageContext, WorldId, WorldMeta, WorldModule } from './stage';
import { wrapWorldFactory } from './stage';

export interface WorldEntry extends WorldMeta {
  readonly loader: () => Promise<WorldModule>;
}

const EXCLUDED_BASENAMES = new Set(['registry', 'registry.node', 'stage', 'host']);

function isWorldFilename(path: string): boolean {
  const match = /^\.\/([^/]+)\.ts$/.exec(path);
  if (match === null) return false;
  const base = match[1] ?? '';
  if (base.endsWith('.meta') || base.endsWith('.test') || base.startsWith('test-')) return false;
  return !EXCLUDED_BASENAMES.has(base);
}

function titleFromId(id: string): string {
  return id.length === 0 ? id : (id[0] ?? '').toUpperCase() + id.slice(1);
}

const metaModules = import.meta.glob<{ readonly meta?: WorldMeta }>('./*.meta.ts', {
  eager: true,
});

const worldLoaders = import.meta.glob<WorldModule>([
  './*.ts',
  '!./*.meta.ts',
  '!./*.test.ts',
  '!./registry.ts',
  '!./registry.node.ts',
  '!./stage.ts',
  '!./host.ts',
  '!./test-*.ts',
]);

const entries = new Map<WorldId, WorldEntry>();

for (const [path, loader] of Object.entries(worldLoaders)) {
  if (!isWorldFilename(path)) continue;
  const id = path.slice('./'.length, -'.ts'.length);
  const metaMod = metaModules[`./${id}.meta.ts`];
  const meta: WorldMeta = metaMod?.meta ?? {
    id,
    title: titleFromId(id),
    defaultViewpointId: `${id}-app`,
    ariaLabel: titleFromId(id),
  };
  if (meta.id !== id) {
    throw new Error(`World metadata id "${meta.id}" does not match filename "${id}.ts"`);
  }
  entries.set(id, {
    ...meta,
    loader,
  });
}

export const DEFAULT_WORLD_ID: WorldId = 'moon';

export function listWorlds(): readonly WorldEntry[] {
  return [...entries.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function listWorldIds(): readonly WorldId[] {
  return [...entries.keys()].sort();
}

export function getWorld(id: WorldId): WorldEntry | undefined {
  return entries.get(id);
}

export function hasWorld(id: WorldId): boolean {
  return entries.has(id);
}

/** Loads a world's lazy chunk and builds its Stage via either createStage or factory. */
export async function loadWorldStage(id: WorldId, context: StageContext): Promise<Stage> {
  const entry = entries.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown world: "${id}"`);
  }
  const mod = await entry.loader();
  if (typeof mod.createStage === 'function') {
    return mod.createStage(context);
  }
  if (mod.factory !== undefined) {
    return wrapWorldFactory(mod.factory, context);
  }
  throw new Error(`World module "${id}" exports neither createStage nor factory`);
}
