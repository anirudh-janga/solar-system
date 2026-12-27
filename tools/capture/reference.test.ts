import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { measureDistances, regressions, SLACK, type Distances } from './reference.ts';

const SIZE = 256;

/** A lit square on black, with dark regions and small spots at places that `shift` moves. */
function body(options: { gain?: number; blue?: number; shift?: number; spots?: number } = {}): PNG {
  const { gain = 1, blue = 1, shift = 0, spots = 40 } = options;
  const png = new PNG({ width: SIZE, height: SIZE });
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const lit = x >= 32 && x < 224 && y >= 32 && y < 224;
      const u = x + shift;
      const region = Math.sin(u / 23) * Math.cos(y / 31) > 0.3 ? 60 : 120;
      const spot = ((u >> 2) * 7 + (y >> 2) * 13) % 37 < 6 ? spots : 0;
      const value = lit ? (region + spot) * gain : 0;
      png.data.set([value, value, value * blue, 255], i);
    }
  }
  return png;
}

describe('measureDistances', () => {
  it('is zero for the same picture', () => {
    for (const value of Object.values(measureDistances(body(), body()))) {
      expect(value).toBeCloseTo(0, 6);
    }
  });

  it('attributes each fault to its own distance', () => {
    const darker = measureDistances(body(), body({ gain: 0.7 }));
    expect(darker.brightness).toBeGreaterThan(0.5);
    expect(darker.colour).toBeLessThan(0.05);
    expect(darker.geography).toBeLessThan(0.05);

    const bluer = measureDistances(body(), body({ blue: 0.7 }));
    expect(bluer.colour).toBeGreaterThan(0.5);
    expect(bluer.geography).toBeLessThan(0.05);

    const moved = measureDistances(body(), body({ shift: 40 }));
    expect(moved.geography).toBeGreaterThan(0.3);
    expect(moved.features).toBeGreaterThan(0.3);
    expect(moved.colour).toBeLessThan(0.05);

    expect(measureDistances(body(), body({ spots: 0 })).texture).toBeGreaterThan(0.5);
  });

  it('stays finite and large for a black capture', () => {
    const black = measureDistances(body(), body({ gain: 0 }));
    expect(Object.values(black).every(Number.isFinite)).toBe(true);
    expect(black.brightness).toBeGreaterThan(5);
    expect(black.geography).toBe(1);
  });

  it('rejects another size and an unlit reference', () => {
    expect(() => measureDistances(body(), new PNG({ width: 128, height: SIZE }))).toThrow(
      '256x256 like its reference, got 128x256',
    );
    expect(() => measureDistances(body({ gain: 0 }), body())).toThrow('20 lit blocks or more');
  });
});

describe('regressions', () => {
  const limits: Distances = {
    brightness: 0.2,
    colour: 0.2,
    geography: 0.2,
    features: 0.2,
    texture: 0.2,
  };

  it('passes on the limit and fails past the slack', () => {
    expect(regressions(limits, limits)).toEqual([]);
    expect(regressions({ ...limits, colour: 0.2 + SLACK * 0.9 }, limits)).toEqual([]);
    expect(regressions({ ...limits, colour: 0.2 + SLACK * 1.1 }, limits)).toEqual(['colour']);
  });

  it('treats NaN as a regression', () => {
    expect(regressions({ ...limits, texture: Number.NaN }, limits)).toEqual(['texture']);
  });
});
