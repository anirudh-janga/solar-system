import { describe, expect, it } from 'vitest';
import { createDisplacedBodyGeometry, packSurface } from './proceduralBody';

const COLUMNS = 32;
const ROWS = 16;
const VERTICES = (COLUMNS + 1) * (ROWS + 1);

function heights(f: (lonDeg: number, latDeg: number) => number): Float32Array {
  return Float32Array.from({ length: VERTICES }, (_, i) =>
    f(
      ((i % (COLUMNS + 1)) / COLUMNS) * 360 - 180,
      90 - (Math.floor(i / (COLUMNS + 1)) / ROWS) * 180,
    ),
  );
}

function body(heightKm: Float32Array) {
  return {
    columns: COLUMNS,
    rows: ROWS,
    heightKm,
    surface: packSurface(heightKm, heightKm, heightKm),
  };
}

describe('createDisplacedBodyGeometry', () => {
  it('has finite positions, unit normals and no seam at ±180°', () => {
    const wavy = heights(
      (lon, lat) => 10 * Math.sin((lon * Math.PI) / 60) * Math.cos((lat * Math.PI) / 90),
    );
    const { geometry, minHeightKm, maxHeightKm } = createDisplacedBodyGeometry(
      [1000, 1000, 990],
      body(wavy),
    );
    expect(minHeightKm).toBeLessThan(0);
    expect(maxHeightKm).toBeGreaterThan(0);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      expect(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))).toBe(true);
      expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 5);
    }
    for (let row = 1; row < ROWS; row++) {
      const a = row * (COLUMNS + 1);
      expect(normal.getX(a)).toBeCloseTo(normal.getX(a + COLUMNS), 6);
      expect(normal.getY(a)).toBeCloseTo(normal.getY(a + COLUMNS), 6);
    }
  });

  it('puts data given in longitude and latitude at that place, on a flattened world too', () => {
    const lon = 90;
    const lat = 45;
    const peak = heights((x, y) => (Math.abs(x - lon) < 1 && Math.abs(y - lat) < 1 ? 50 : 0));
    const { geometry } = createDisplacedBodyGeometry([1000, 1000, 900], body(peak));
    const position = geometry.getAttribute('position');
    const i = peak.indexOf(50);
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    expect((Math.atan2(y, x) * 180) / Math.PI).toBeCloseTo(lon, 4);
    expect((Math.asin(z / Math.hypot(x, y, z)) * 180) / Math.PI).toBeCloseTo(lat, 4);
    expect(Math.hypot(x, y, z)).toBeCloseTo(
      1 / Math.hypot(Math.SQRT1_2 / 1000, Math.SQRT1_2 / 900) + 50,
      2,
    );
  });

  it('refuses data that does not match the mesh', () => {
    expect(() =>
      createDisplacedBodyGeometry([1, 1, 1], {
        ...body(heights(() => 0)),
        heightKm: new Float32Array(3),
      }),
    ).toThrow();
  });
});
