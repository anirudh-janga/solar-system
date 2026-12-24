// Node world registry: discovers worlds by filesystem convention without importing shader modules.
// Imports only pure *.meta.ts files (if present) so cost scans, capture, and alloc tools can
// enumerate worlds in Node safely.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { WorldId, WorldMeta } from './stage';

const EXCLUDED_BASENAMES = new Set(['registry', 'registry.node', 'stage', 'host']);

function titleFromId(id: string): string {
  return id.length === 0 ? id : (id[0] ?? '').toUpperCase() + id.slice(1);
}

export function isWorldSourceFile(filename: string): boolean {
  if (!filename.endsWith('.ts')) return false;
  const base = filename.slice(0, -'.ts'.length);
  if (base.endsWith('.meta') || base.endsWith('.test') || base.startsWith('test-')) return false;
  return !EXCLUDED_BASENAMES.has(base);
}

export async function discoverWorldsNode(
  dir: string = import.meta.dirname,
): Promise<readonly WorldMeta[]> {
  const files = readdirSync(dir)
    .filter(isWorldSourceFile)
    .sort((a, b) => a.localeCompare(b));
  const result: WorldMeta[] = [];
  for (const file of files) {
    const id = file.slice(0, -'.ts'.length);
    const metaPath = join(dir, `${id}.meta.ts`);
    if (existsSync(metaPath)) {
      const mod = (await import(pathToFileURL(metaPath).href)) as { readonly meta?: WorldMeta };
      const meta = mod.meta;
      if (meta === undefined) {
        throw new Error(`${id}.meta.ts must export \`meta\``);
      }
      if (meta.id !== id) {
        throw new Error(`World metadata id "${meta.id}" does not match filename "${id}.ts"`);
      }
      result.push(meta);
    } else {
      result.push({
        id,
        title: titleFromId(id),
        defaultViewpointId: `${id}-app`,
        ariaLabel: titleFromId(id),
      });
    }
  }
  return result;
}

export async function listWorldIdsNode(
  dir: string = import.meta.dirname,
): Promise<readonly WorldId[]> {
  return (await discoverWorldsNode(dir)).map((w) => w.id);
}
