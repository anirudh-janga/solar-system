// Node viewpoint loader: discovers every pure-TS viewpoint file in src/capture/viewpoints/
// via filesystem enumeration (import.meta.glob does not run in plain Node tools).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mergeViewpointSets, type Viewpoint } from './types.ts';

const EXCLUDED_FILES = new Set(['types.ts', 'index.ts', 'node.ts']);

export function isViewpointFile(filename: string): boolean {
  if (!filename.endsWith('.ts') || filename.endsWith('.test.ts')) return false;
  return !EXCLUDED_FILES.has(filename);
}

export async function loadViewpointsNode(
  dir: string = import.meta.dirname,
): Promise<readonly Viewpoint[]> {
  const files = readdirSync(dir)
    .filter(isViewpointFile)
    .sort((a, b) => a.localeCompare(b));
  const sets: (readonly Viewpoint[])[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as {
      readonly viewpoints?: readonly Viewpoint[];
    };
    if (Array.isArray(mod.viewpoints)) {
      sets.push(mod.viewpoints);
    }
  }
  return mergeViewpointSets(sets);
}

export async function findViewpointNode(
  id: string,
  dir: string = import.meta.dirname,
): Promise<Viewpoint | undefined> {
  const all = await loadViewpointsNode(dir);
  return all.find((v) => v.id === id);
}
