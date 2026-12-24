// Browser/Vite viewpoint loader: auto-discovers every per-world file in src/capture/viewpoints/
// via import.meta.glob so adding a world requires zero edits to any shared file.
import { mergeViewpointSets, type Viewpoint } from './types.ts';

export * from './types.ts';

const modules = import.meta.glob<{ readonly viewpoints?: readonly Viewpoint[] }>(
  ['./*.ts', '!./types.ts', '!./index.ts', '!./node.ts', '!./*.test.ts'],
  { eager: true },
);

const sets = Object.keys(modules)
  .sort((a, b) => a.localeCompare(b))
  .map((key) => modules[key]?.viewpoints ?? []);

export const viewpoints: readonly Viewpoint[] = mergeViewpointSets(sets);

const byId = new Map<string, Viewpoint>(viewpoints.map((v) => [v.id, v]));

export function findViewpoint(id: string): Viewpoint | undefined {
  return byId.get(id);
}
