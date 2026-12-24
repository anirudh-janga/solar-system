import { describe, expect, it } from 'vitest';
import { MARS_LANDMARKS } from './landmarks/mars';
import { MERCURY_LANDMARKS } from './landmarks/mercury';
import { MOON_LANDMARKS } from './landmarks/moon';

describe('compact IAU landmark catalogues', () => {
  for (const [world, list, required] of [
    ['Moon', MOON_LANDMARKS, ['Mare Imbrium', 'Tycho', 'Copernicus', 'Albategnius']],
    ['Mars', MARS_LANDMARKS, ['Olympus Mons', 'Valles Marineris', 'Hellas Planitia', 'Gale']],
    ['Mercury', MERCURY_LANDMARKS, ['Caloris Planitia', 'Rembrandt', 'Debussy', 'Hun Kal']],
  ] as const) {
    it(`${world} has valid coordinates and key features`, () => {
      expect(list.length).toBeGreaterThan(20);
      for (const l of list) {
        expect(l.lonDeg).toBeGreaterThanOrEqual(-180);
        expect(l.lonDeg).toBeLessThanOrEqual(180);
        expect(l.latDeg).toBeGreaterThanOrEqual(-90);
        expect(l.latDeg).toBeLessThanOrEqual(90);
        expect(l.diameterKm).toBeGreaterThan(0);
      }
      const names = new Set(list.map((l) => l.name));
      for (const r of required) expect(names.has(r)).toBe(true);
    });
  }
});
