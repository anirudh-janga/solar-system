import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findViewpoint, viewpoints as browserViewpoints } from './index';
import { loadViewpointsNode } from './node';
import { mergeViewpointSets, SPACE_DEFAULTS, type Viewpoint } from './types';

describe('per-world viewpoint loaders', () => {
  it('browser and Node loaders return identical sorted viewpoint ids', async () => {
    const nodeViewpoints = await loadViewpointsNode();
    const browserIds = browserViewpoints.map((v) => v.id).sort();
    const nodeIds = nodeViewpoints.map((v) => v.id).sort();
    expect(nodeIds).toEqual(browserIds);
    expect(browserIds.length).toBeGreaterThanOrEqual(45);
    expect(findViewpoint('app')?.scene).toBe('moon');
    expect(findViewpoint('mars-app')?.scene).toBe('mars');
    expect(findViewpoint('mercury-page')?.scene).toBe('mercury');
  });

  it('rejects duplicate viewpoint ids', () => {
    const a: Viewpoint = { ...SPACE_DEFAULTS, id: 'dup', description: 'a', scene: 'empty' };
    const b: Viewpoint = { ...SPACE_DEFAULTS, id: 'dup', description: 'b', scene: 'empty' };
    expect(() => mergeViewpointSets([[a], [b]])).toThrow(/Duplicate viewpoint id: "dup"/);
  });

  it('discovers a new world viewpoint file without editing any shared list', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'viewpoints-discovery-'));
    try {
      writeFileSync(
        join(dir, 'saturn.ts'),
        `export const viewpoints = [{
          id: 'saturn-app',
          description: 'Saturn test',
          scene: 'saturn',
          width: 1024,
          height: 1024,
          epoch: null,
          camera: null,
          reversedDepthBuffer: true,
          background: 'space',
          sky: null,
          checks: [],
          starChecks: [],
          body: null,
          bodyChecks: [],
          negativeControl: false,
        }];\n`,
      );
      const loaded = await loadViewpointsNode(dir);
      expect(loaded.map((v) => v.id)).toEqual(['saturn-app']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
