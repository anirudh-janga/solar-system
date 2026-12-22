import { describe, expect, it } from 'vitest';
import {
  computeMarsEpoch,
  computeMarsMoonsAt,
  computeMercuryEpoch,
  computeMercuryNeighbours,
  computeMoonEpoch,
  FIXED_EPOCH_UTC,
  tdbSecondsFromUtcMs,
} from './ephemeris';
import type { Mat3Rows } from './moon';

function assertOrthonormal(m: Mat3Rows): void {
  for (let r = 0; r < 3; r++) {
    const row = m[r]!;
    expect(Math.hypot(row[0], row[1], row[2])).toBeCloseTo(1, 10);
  }
  const dot01 = m[0][0] * m[1][0] + m[0][1] * m[1][1] + m[0][2] * m[1][2];
  const dot02 = m[0][0] * m[2][0] + m[0][1] * m[2][1] + m[0][2] * m[2][2];
  const dot12 = m[1][0] * m[2][0] + m[1][1] * m[2][1] + m[1][2] * m[2][2];
  expect(dot01).toBeCloseTo(0, 10);
  expect(dot02).toBeCloseTo(0, 10);
  expect(dot12).toBeCloseTo(0, 10);
}

describe('analytical ephemeris', () => {
  it('reproduces Moon full and first-quarter 2026 epochs within tight bounds', () => {
    const full = computeMoonEpoch(Date.parse(FIXED_EPOCH_UTC['full-2026-01']), 'full-2026-01');
    expect(full.phaseAngleDeg).toBeLessThan(8);
    expect(full.earthDistanceKm).toBeGreaterThan(355_000);
    expect(full.earthDistanceKm).toBeLessThan(370_000);
    expect(full.sunDistanceKm).toBeGreaterThan(146_000_000);
    expect(full.sunDistanceKm).toBeLessThan(149_000_000);
    assertOrthonormal(full.j2000ToBodyFixed);
    assertOrthonormal(full.j2000ToEarthFixed);

    const quarter = computeMoonEpoch(
      Date.parse(FIXED_EPOCH_UTC['first-quarter-2026-01']),
      'first-quarter-2026-01',
    );
    expect(quarter.phaseAngleDeg).toBeGreaterThan(85);
    expect(quarter.phaseAngleDeg).toBeLessThan(95);
    assertOrthonormal(quarter.j2000ToBodyFixed);
    assertOrthonormal(quarter.j2000ToEarthFixed);
  });

  it('reproduces Mars 2026 epochs and arbitrary dates', () => {
    const e = computeMarsEpoch(Date.parse(FIXED_EPOCH_UTC['full-2026-01']), 'full-2026-01');
    expect(e.sunDistanceKm).toBeGreaterThan(205_000_000);
    expect(e.sunDistanceKm).toBeLessThan(250_000_000);
    // SPICE full-2026-01 has Ls = 200.24°
    expect(e.solarLongitudeLsDeg).toBeGreaterThan(199);
    expect(e.solarLongitudeLsDeg).toBeLessThan(201.5);
    assertOrthonormal(e.j2000ToBodyFixed);

    // Works well outside 2026-2030 (e.g. 2045)
    const future = computeMarsEpoch(Date.UTC(2045, 6, 15, 0, 0, 0));
    expect(Number.isFinite(future.phaseAngleDeg)).toBe(true);
    assertOrthonormal(future.j2000ToBodyFixed);
  });

  it('reproduces Mercury 2026 epochs and inner-system neighbours', () => {
    const utcMs = Date.parse(FIXED_EPOCH_UTC['full-2026-01']);
    const e = computeMercuryEpoch(utcMs, 'full-2026-01');
    expect(e.sunDistanceKm).toBeGreaterThan(45_000_000);
    expect(e.sunDistanceKm).toBeLessThan(71_000_000);
    assertOrthonormal(e.j2000ToBodyFixed);

    const neighbours = computeMercuryNeighbours(tdbSecondsFromUtcMs(utcMs));
    expect(neighbours.map((n) => n.name)).toEqual(['Venus', 'Earth', 'Moon']);
    for (const n of neighbours) {
      expect(Math.hypot(...n.directionJ2000)).toBeCloseTo(1, 10);
      expect(Number.isFinite(n.vmag)).toBe(true);
    }
  });

  it('computes Phobos and Deimos orbits with orthonormal tidally locked frames', () => {
    const tdb = tdbSecondsFromUtcMs(Date.parse(FIXED_EPOCH_UTC['first-quarter-2026-01']));
    const moons = computeMarsMoonsAt(tdb);
    expect(Math.hypot(...moons.phobosJ2000Km)).toBeCloseTo(9376, 3);
    expect(Math.hypot(...moons.deimosJ2000Km)).toBeCloseTo(23463.2, 3);
    assertOrthonormal(moons.j2000ToPhobos);
    assertOrthonormal(moons.j2000ToDeimos);
  });
});
