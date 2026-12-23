import { describe, expect, it } from 'vitest';
import { MARS_LANDMARKS, MERCURY_LANDMARKS, MOON_LANDMARKS } from './landmarks';
import { nearbyCraters, NEARBY_SLOTS, NONE } from './nearbyCraters';
import { dirFromLonLatDeg } from './lonLat';

const COLUMNS = 256;
const ROWS = 128;

describe('nearbyCraters', () => {
  it('lists a crater at every corner of any triangle it reaches', () => {
    const centre = dirFromLonLatDeg(179.8, -43.3);
    const reach = 0.03;
    const nearby = nearbyCraters(COLUMNS, ROWS, [{ centre, reach }]);
    const lists = (column: number, row: number): boolean =>
      nearby[(row * (COLUMNS + 1) + column) * NEARBY_SLOTS] === 0;
    let touched = 0;
    for (let lat = -47; lat < -39; lat += 0.11) {
      for (let lon = 174; lon < 186; lon += 0.13) {
        const p = dirFromLonLatDeg(lon, lat);
        if (Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]) > reach) continue;
        touched++;
        const column = Math.floor(((((lon + 180) % 360) + 360) % 360) / (360 / COLUMNS));
        const row = Math.floor((90 - lat) / (180 / ROWS));
        for (const [dc, dr] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const) {
          expect(lists(column + dc, row + dr)).toBe(true);
        }
      }
    }
    expect(touched).toBeGreaterThan(100);
    expect(lists(0, 0)).toBe(false);
  });

  it.each([
    ['Moon', MOON_LANDMARKS, 1737.4],
    ['Mars', MARS_LANDMARKS, 3396.2],
    ['Mercury', MERCURY_LANDMARKS, 2439.4],
  ] as const)('has room for all of %s\u2019s craters', (_, landmarks, radiusKm) => {
    const craters = landmarks
      .filter((l) => l.kind === 'crater' && l.diameterKm > 15 && l.diameterKm < 330)
      .map((l) => ({
        centre: dirFromLonLatDeg(l.lonDeg, l.latDeg),
        reach: (l.diameterKm / 2 / radiusKm) * 1.5 + 0.002,
      }));
    const nearby = nearbyCraters(COLUMNS, ROWS, craters);
    const listed = new Set(nearby);
    listed.delete(NONE);
    expect(listed.size).toBe(craters.length);
    let full = 0;
    for (let i = NEARBY_SLOTS - 1; i < nearby.length; i += NEARBY_SLOTS) {
      if (nearby[i] !== NONE) full++;
    }
    expect(full).toBeLessThan(40);
  });
});
