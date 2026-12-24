import { describe, expect, it } from 'vitest';
import {
  circularSpeedKmS,
  groundDistance,
  horizonDip,
  moonOrbitMinimumHeightKm,
  moonOrbitStartHeightKm,
  orbitFrom,
  orbitAlongView,
  orbitHeading,
  randomOrbit,
  seededRandom,
  sharpHeightKm,
  upAndNorth,
  viewDepression,
  zoomHeightKm,
  type Vec3,
} from './orbit';

const R = 1737.4;
const GM = 4902.800118457549; // gm_de440.tpc BODY301_GM
const fov = (50 * Math.PI) / 180;

describe('orbit maths', () => {
  it('gives the textbook circular speed: about 1.63 km/s at 100 km, 1.34 at 1000 km', () => {
    expect(circularSpeedKmS(GM, R + 100)).toBeCloseTo(1.6335, 4);
    expect(circularSpeedKmS(GM, R + 1000)).toBeCloseTo(1.3383, 4);
  });

  it('puts the horizon 50.6 degrees down from 1000 km', () => {
    expect((horizonDip(R, 1000) * 180) / Math.PI).toBeCloseTo(50.61, 1);
  });

  it('finds the ground straight down at the height, and misses above the horizon', () => {
    expect(groundDistance(R, 500, Math.PI / 2)).toBeCloseTo(500, 6);
    expect(groundDistance(R, 500, horizonDip(R, 500) - 0.01)).toBe(Infinity);
    // Just below the horizon the ground is nearly the tangent distance away (within 0.1%).
    const tangent = Math.sqrt((R + 500) ** 2 - R * R);
    expect(groundDistance(R, 500, horizonDip(R, 500) + 1e-9) / tangent).toBeCloseTo(1, 3);
  });

  it('frames the horizon above the centre of the view', () => {
    expect(viewDepression(R, 800, fov)).toBeGreaterThan(horizonDip(R, 800));
  });

  it('chooses a height where the nearest ground keeps each sample within the pixel limit', () => {
    const pixel = fov / 1024;
    const h = sharpHeightKm(R, 2.66, pixel, fov, 3);
    const depression = viewDepression(R, h, fov) + fov / 2;
    const nearest = groundDistance(R, h, depression);
    expect(2.66 / nearest / pixel).toBeCloseTo(3, 3);
    // Finer data lets the camera come lower.
    expect(sharpHeightKm(R, 0.67, pixel, fov, 3)).toBeLessThan(h / 2);
  });
});

describe('random orbits', () => {
  const sun: Vec3 = [1, 0, 0];

  it('is the same for the same seed', () => {
    const a = randomOrbit(seededRandom(7), R, GM, 500, sun);
    const b = randomOrbit(seededRandom(7), R, GM, 500, sun);
    expect(a).toEqual(b);
  });

  it('starts over ground with the Sun 8 to 35 degrees up, at 1 to 1.5 times the minimum height', () => {
    for (let seed = 1; seed < 50; seed++) {
      const o = randomOrbit(seededRandom(seed), R, GM, 500, sun);
      expect(o.radiusKm - R).toBeGreaterThanOrEqual(500);
      expect(o.radiusKm - R).toBeLessThanOrEqual(750);
      const up = [0, 1, 2].map(
        (i) => Math.cos(o.theta0) * (o.u[i] ?? 0) + Math.sin(o.theta0) * (o.v[i] ?? 0),
      );
      const elevation = (Math.asin(up[0] ?? 0) * 180) / Math.PI;
      expect(elevation).toBeGreaterThanOrEqual(8);
      expect(elevation).toBeLessThanOrEqual(35);
      // u and v span the plane: unit length, perpendicular.
      expect(Math.hypot(...o.u)).toBeCloseTo(1, 12);
      expect(o.u[0] * o.v[0] + o.u[1] * o.v[1] + o.u[2] * o.v[2]).toBeCloseTo(0, 12);
      expect(Math.abs(o.omega * o.radiusKm)).toBeCloseTo(circularSpeedKmS(GM, o.radiusKm), 12);
    }
  });

  it('can seed Moon flights across the requested 75 to 150 km height range', () => {
    let lowest = Infinity;
    let highest = -Infinity;
    for (let seed = 1; seed < 100; seed++) {
      const orbit = randomOrbit(seededRandom(seed), R, GM, 75, sun, [8, 35], 150);
      const height = orbit.radiusKm - R;
      lowest = Math.min(lowest, height);
      highest = Math.max(highest, height);
      expect(height).toBeGreaterThanOrEqual(75);
      expect(height).toBeLessThanOrEqual(150);
    }
    expect(lowest).toBeLessThan(80);
    expect(highest).toBeGreaterThan(145);
  });
});

describe('Moon orbit controls', () => {
  it('keeps at least 25 km above reference and 10 km above the highest terrain', () => {
    expect(moonOrbitMinimumHeightKm(10)).toBe(25);
    expect(moonOrbitMinimumHeightKm(24)).toBe(34);
  });

  it('starts distant views at 100 km while preserving closer heights above the safe floor', () => {
    expect(moonOrbitStartHeightKm(900, 25)).toBe(100);
    expect(moonOrbitStartHeightKm(60, 25)).toBe(60);
    expect(moonOrbitStartHeightKm(15, 25)).toBe(25);
  });

  it('scales manual zoom by altitude and clamps it to the safe interval', () => {
    expect(zoomHeightKm(25, 1.15, 25, 1000)).toBeCloseTo(28.75, 12);
    expect(zoomHeightKm(25, 0.85, 25, 1000)).toBe(25);
    expect(zoomHeightKm(990, 1.15, 25, 1000)).toBe(1000);
  });
});

describe('orbits from where you are', () => {
  it('starts over the point below you, at your height, at circular speed, in a random direction', () => {
    const up: Vec3 = [0.6, -0.48, 0.64];
    const headings = new Set<string>();
    for (let seed = 1; seed < 20; seed++) {
      const o = orbitFrom(seededRandom(seed), up, R, GM, 400);
      expect(o.theta0).toBe(0);
      expect(o.u[0]).toBeCloseTo(0.6, 12);
      expect(o.u[2]).toBeCloseTo(0.64, 12);
      expect(o.radiusKm).toBeCloseTo(R + 400, 9);
      expect(o.u[0] * o.v[0] + o.u[1] * o.v[1] + o.u[2] * o.v[2]).toBeCloseTo(0, 12);
      expect(Math.hypot(...o.v)).toBeCloseTo(1, 12);
      expect(o.omega * o.radiusKm).toBeCloseTo(circularSpeedKmS(GM, o.radiusKm), 12);
      headings.add(o.v.map((x) => x.toFixed(3)).join());
    }
    expect(headings.size).toBe(19);
  });
});

describe('an orbit from a known spot', () => {
  it('starts over the point and sets off due north along its meridian', () => {
    const { up, north } = upAndNorth(3.77, -11.3);
    expect(up[0] * north[0] + up[1] * north[1] + up[2] * north[2]).toBeCloseTo(0, 12);
    const o = orbitHeading(up, north, R, GM, 620);
    // A quarter of a turn on, it is 90° further north along the same meridian: 78.7° N.
    const t = Math.PI / 2;
    const p = [0, 1, 2].map((i) => Math.cos(t) * (o.u[i] ?? 0) + Math.sin(t) * (o.v[i] ?? 0));
    const lat = (Math.asin(p[2] ?? 0) * 180) / Math.PI;
    const lon = (Math.atan2(p[1] ?? 0, p[0] ?? 0) * 180) / Math.PI;
    expect(lat).toBeCloseTo(78.7, 9);
    // Still short of the pole, so still on the same meridian.
    expect(lon).toBeCloseTo(3.77, 9);
    expect(o.omega * o.radiusKm).toBeCloseTo(circularSpeedKmS(GM, R + 620), 12);
  });
});

describe('an orbit from your view (Orbit button)', () => {
  const start = (o: ReturnType<typeof orbitAlongView>, t: number): number[] =>
    [0, 1, 2].map((i) => Math.cos(t) * (o?.u[i] ?? 0) + Math.sin(t) * (o?.v[i] ?? 0));

  it('looking straight down with north at the top: starts below you and heads north', () => {
    const { up, north } = upAndNorth(40, 20);
    const position: Vec3 = [up[0] * 5000, up[1] * 5000, up[2] * 5000];
    const forward: Vec3 = [-up[0], -up[1], -up[2]];
    const o = orbitAlongView(position, forward, north, R, GM, 300);
    expect(o).not.toBeNull();
    expect(o?.u[0]).toBeCloseTo(up[0], 12);
    expect(o?.u[1]).toBeCloseTo(up[1], 12);
    expect(o?.u[2]).toBeCloseTo(up[2], 12);
    expect(o?.v[0]).toBeCloseTo(north[0], 12);
    expect(o?.v[2]).toBeCloseTo(north[2], 12);
    expect(o?.radiusKm).toBeCloseTo(R + 300, 9);
    expect((o?.omega ?? 0) * (o?.radiusKm ?? 0)).toBeCloseTo(circularSpeedKmS(GM, R + 300), 12);
    // A little way on, it is further north than it started.
    const p = start(o, 0.05);
    expect(Math.asin(p[2] ?? 0)).toBeGreaterThan((20 * Math.PI) / 180);
  });

  it('looking at the horizon to the east: heads east, wherever the screen top points', () => {
    const { up } = upAndNorth(-100, -35);
    const east: Vec3 = [-Math.sin((-100 * Math.PI) / 180), Math.cos((-100 * Math.PI) / 180), 0];
    const position: Vec3 = [up[0] * (R + 50), up[1] * (R + 50), up[2] * (R + 50)];
    const o = orbitAlongView(position, east, up, R, GM, 50);
    expect(o?.v[0]).toBeCloseTo(east[0], 12);
    expect(o?.v[1]).toBeCloseTo(east[1], 12);
    expect(o?.v[2]).toBeCloseTo(0, 12);
  });

  it('pitched down at an angle: still heads where the view points along the ground', () => {
    const { up, north } = upAndNorth(0, 0);
    const pitch = (30 * Math.PI) / 180;
    const mix = (a: number, b: number): Vec3 => [
      a * north[0] + b * up[0],
      a * north[1] + b * up[1],
      a * north[2] + b * up[2],
    ];
    const forward = mix(Math.cos(pitch), -Math.sin(pitch));
    const screenUp = mix(Math.sin(pitch), Math.cos(pitch));
    const o = orbitAlongView([R + 100, 0, 0], forward, screenUp, R, GM, 100);
    expect(o?.v[2]).toBeCloseTo(1, 12);
  });

  it('refuses a view that gives no direction along the ground', () => {
    expect(orbitAlongView([R + 100, 0, 0], [-1, 0, 0], [1, 0, 0], R, GM, 100)).toBeNull();
  });
});
