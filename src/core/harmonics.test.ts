import { describe, expect, it } from 'vitest';
import { cosineIndex, HarmonicField, sineIndex } from './harmonics';

const DEG = Math.PI / 180;

function field(degree: number, terms: readonly (readonly [number, number])[]): HarmonicField {
  const c = new Float64Array((degree + 1) ** 2);
  for (const [index, value] of terms) c[index] = value;
  return new HarmonicField(degree, c);
}

describe('HarmonicField', () => {
  it('matches the closed forms of low degrees', () => {
    const lon = 37;
    const lat = -21;
    const s = Math.sin(lat * DEG);
    const c = Math.cos(lat * DEG);
    expect(field(2, [[cosineIndex(0, 0), 3]]).at(lon, lat)).toBeCloseTo(3, 12);
    expect(field(2, [[cosineIndex(1, 0), 1]]).at(lon, lat)).toBeCloseTo(Math.sqrt(3) * s, 12);
    expect(field(2, [[sineIndex(1, 1), 1]]).at(lon, lat)).toBeCloseTo(
      Math.sqrt(3) * c * Math.sin(lon * DEG),
      12,
    );
    expect(field(2, [[cosineIndex(2, 2), 1]]).at(lon, lat)).toBeCloseTo(
      (Math.sqrt(15) / 2) * c * c * Math.cos(2 * lon * DEG),
      12,
    );
  });

  it('samples a grid from the north pole and 180° west, as the meshes are built', () => {
    const f = field(9, [
      [cosineIndex(9, 4), 0.7],
      [sineIndex(8, 7), -0.4],
      [cosineIndex(3, 0), 0.2],
    ]);
    const grid = f.sampleGrid(24, 12);
    expect(grid.length).toBe(25 * 13);
    for (const [column, row] of [
      [0, 0],
      [5, 3],
      [24, 7],
      [13, 12],
    ] as const) {
      expect(grid[row * 25 + column]).toBeCloseTo(f.at(-180 + column * 15, 90 - row * 15), 5);
    }
  });

  it('refuses the wrong number of coefficients', () => {
    expect(() => new HarmonicField(3, new Float64Array(15))).toThrow(/needs 16/);
  });
});
