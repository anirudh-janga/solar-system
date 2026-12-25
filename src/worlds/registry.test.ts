import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allocateClockSlots, CLOCK_SLOT_COUNT, parseShellParams } from './host';
import { getWorld, listWorldIds, listWorlds } from './registry';
import { discoverWorldsNode, listWorldIdsNode } from './registry.node';

describe('world registry and shell contracts', () => {
  it('browser and Node registries discover identical world ids and metadata', async () => {
    const browserIds = listWorldIds();
    const nodeIds = await listWorldIdsNode();
    expect(nodeIds).toEqual(browserIds);
    expect(browserIds).toEqual(['mars', 'mercury', 'moon']);

    const nodeMetas = await discoverWorldsNode();
    const browserMetas = listWorlds().map((w) => ({
      id: w.id,
      title: w.title,
      defaultViewpointId: w.defaultViewpointId,
      ariaLabel: w.ariaLabel,
    }));
    expect(nodeMetas).toEqual(browserMetas);
    expect(getWorld('moon')?.defaultViewpointId).toBe('app');
    expect(getWorld('mars')?.defaultViewpointId).toBe('mars-app');
    expect(getWorld('mercury')?.defaultViewpointId).toBe('mercury-page');
  });

  it('discovers an isolated world in Node without importing shader code', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'worlds-discovery-'));
    try {
      // Simulate a shader module that would crash if eagerly imported in Node.
      writeFileSync(
        join(dir, 'saturn.ts'),
        `throw new Error('shader module must not be imported during discovery');\n`,
      );
      writeFileSync(
        join(dir, 'saturn.meta.ts'),
        `export const meta = { id: 'saturn', title: 'Saturn', defaultViewpointId: 'saturn-app', ariaLabel: 'Saturn' };\n`,
      );
      // Reserved test-* scene must be excluded from world discovery.
      writeFileSync(join(dir, 'test-fixture.ts'), `export const noop = true;\n`);

      const discovered = await discoverWorldsNode(dir);
      expect(discovered).toEqual([
        {
          id: 'saturn',
          title: 'Saturn',
          defaultViewpointId: 'saturn-app',
          ariaLabel: 'Saturn',
        },
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('src/main.ts contains no world-name comparisons', () => {
    const mainSrc = readFileSync(join(import.meta.dirname, '..', 'main.ts'), 'utf8');
    expect(mainSrc).not.toMatch(/['"](moon|mars|mercury)['"]/);
  });

  it('parses all shell query parameters and supports extensions', () => {
    const parsed = parseShellParams(
      '?world=mars&at=10,20,500,30&orbit=7&epoch=full&preset=hero&speed=10&exposure=physical&spectrum=vis&mode=inspect&labels=1&relief=off&debug&software&custom=42',
      [(p) => ({ custom: Number(p.get('custom')) })],
    );
    expect(parsed.world).toBe('mars');
    expect(parsed.at).toBe('10,20,500,30');
    expect(parsed.orbit).toBe('7');
    expect(parsed.epoch).toBe('full');
    expect(parsed.preset).toBe('hero');
    expect(parsed.speed).toBe(10);
    expect(parsed.exposure).toBe('physical');
    expect(parsed.spectrum).toBe('vis');
    expect(parsed.mode).toBe('inspect');
    expect(parsed.labels).toBe(true);
    expect(parsed.reliefOff).toBe(true);
    expect(parsed.debug).toBe(true);
    expect(parsed.software).toBe(true);
    expect(parsed.extensions['custom']).toBe(42);
  });

  it('allocates typed clock slots at setup', () => {
    const slots = allocateClockSlots(5);
    expect(slots).toBeInstanceOf(Float64Array);
    expect(slots.length).toBe(CLOCK_SLOT_COUNT);
    expect(slots[3]).toBe(5);
  });
});
