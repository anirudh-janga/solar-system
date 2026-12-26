import { describe, expect, it } from 'vitest';
import horizons from '../../test/fixtures/horizons-mars-moons.json';
import { computeMarsEpoch, computeMarsMoonsAt, MARS_BODY } from './ephemeris';
import { marsMoonState } from './marsMoonOrbits';
import { sunlitFraction } from './marsMoons';
import { orientationJ2000, poleDirectionJ2000 } from './rotation';

const SECONDS_PER_YEAR = 365.25 * 86_400;

/**
 * Largest angle allowed, degrees, by year. The orbits were fitted to 2026-2030; Phobos spirals
 * slowly inwards, which they leave out, so it drifts off in earlier centuries.
 */
function limitDeg(id: string, year: number): number {
  if (id === 'deimos' || year >= 1999) return 0.08;
  return year >= 1900 ? 0.5 : 2.5;
}

describe('Phobos and Deimos against Horizons, 1800 to 2048', () => {
  it.each(horizons.cases)('$id at $tdbSeconds s', ({ id, tdbSeconds, positionKm }) => {
    const { positionJ2000Km: p } = marsMoonState(id as 'phobos' | 'deimos', tdbSeconds);
    const [x = NaN, y = NaN, z = NaN] = positionKm;
    const distance = Math.hypot(x, y, z);
    const offDeg = (Math.hypot(p[0] - x, p[1] - y, p[2] - z) / distance) * (180 / Math.PI);
    expect(offDeg).toBeLessThan(limitDeg(id, 2000 + tdbSeconds / SECONDS_PER_YEAR));
  });

  it('rejects a time that is not finite', () => {
    expect(() => marsMoonState('phobos', NaN)).toThrow(/tdbSeconds/);
  });
});

describe('orientationJ2000', () => {
  it('has the north pole as its last row', () => {
    const pole = poleDirectionJ2000('moon', 1e8)!;
    orientationJ2000('moon', 1e8)[2].forEach((v, i) => expect(v).toBeCloseTo(pole[i]!, 12));
  });

  it('refuses a body without a rotation model', () => {
    expect(() => orientationJ2000('haumea', 0)).toThrow(/no rotation model/);
  });
});

describe('Phobos entering the shadow of Mars', () => {
  // SPICE has it enter the umbra at 02:43 UTC (src/capture/viewpoints/mars.ts, mars-phobos-eclipse).
  it.each([
    ['2026-01-21T02:38:00Z', 1],
    ['2026-01-21T02:46:00Z', 0],
    ['2026-01-21T02:52:00Z', 0],
  ])('at %s sees %d of the Sun', (utc, expected) => {
    const mars = computeMarsEpoch(Date.parse(utc));
    const phobos = computeMarsMoonsAt(mars.tdbSecondsPastJ2000).phobosJ2000Km;
    const [equatorial, , polar] = MARS_BODY.radiiKm;
    const lit = sunlitFraction(
      phobos,
      mars.j2000ToBodyFixed[2],
      polar / equatorial,
      equatorial,
      mars.sunDirectionJ2000,
      mars.sunDistanceKm,
    );
    expect(lit).toBeCloseTo(expected, 6);
  });
});
