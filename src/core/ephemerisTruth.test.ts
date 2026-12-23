// The analytical ephemeris against SPICE at 24 random moments, 2026 to 2030 (test/fixtures).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeMarsEpoch,
  computeMarsMoonsAt,
  computeMercuryEpoch,
  computeMercuryNeighbours,
  computeMoonEpoch,
  tdbSecondsFromUtcMs,
} from './ephemeris';
import type { Mat3Rows, Vec3 } from './moon';

type Moment = { readonly utc: string } & Readonly<Record<string, unknown>>;
const moments = (file: string): readonly Moment[] =>
  (
    JSON.parse(readFileSync(join(import.meta.dirname, '../../test/fixtures', file), 'utf8')) as {
      moments: Moment[];
    }
  ).moments;

const DEG = Math.PI / 180;
const acosDeg = (c: number): number => Math.acos(Math.max(-1, Math.min(1, c))) / DEG;

function between(a: Vec3, b: Vec3): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return acosDeg(dot / (Math.hypot(...a) * Math.hypot(...b)));
}

/** The angle of the rotation that takes one frame to the other. */
function turn(a: Mat3Rows, b: Mat3Rows): number {
  let trace = 0;
  for (const i of [0, 1, 2] as const)
    for (const j of [0, 1, 2] as const) trace += a[i][j] * b[i][j];
  return acosDeg((trace - 1) / 2);
}

describe('ephemeris against SPICE', () => {
  it.each([
    ['moon', 'moon-timeline-truth.json', computeMoonEpoch, 0.06],
    ['mars', 'mars-timeline-truth.json', computeMarsEpoch, 0.03],
    ['mercury', 'mercury-timeline-truth.json', computeMercuryEpoch, 0.03],
  ] as const)(
    '%s: Sun and Earth directions and the world\u2019s own turn',
    (_, file, compute, worst) => {
      for (const m of moments(file)) {
        const e = compute(Date.parse(m.utc), 'truth');
        expect(between(e.sunDirectionJ2000, m['sunDirectionJ2000'] as Vec3)).toBeLessThan(worst);
        expect(between(e.earthDirectionJ2000, m['earthDirectionJ2000'] as Vec3)).toBeLessThan(
          worst,
        );
        expect(turn(e.j2000ToBodyFixed, m['j2000ToBodyFixed'] as Mat3Rows)).toBeLessThan(0.02);
      }
    },
  );

  it('puts Phobos and Deimos where they are, facing the right way', () => {
    for (const m of moments('mars-moons-truth.json')) {
      const at = computeMarsMoonsAt(m['tdbSecondsPastJ2000'] as number);
      expect(between(at.phobosJ2000Km, m['phobosJ2000Km'] as Vec3)).toBeLessThan(0.1);
      expect(between(at.deimosJ2000Km, m['deimosJ2000Km'] as Vec3)).toBeLessThan(0.1);
      const distance = Math.hypot(...(m['phobosJ2000Km'] as Vec3));
      expect(Math.abs(Math.hypot(...at.phobosJ2000Km) - distance)).toBeLessThan(6);
      expect(turn(at.j2000ToPhobos, m['j2000ToPhobos'] as Mat3Rows)).toBeLessThan(0.02);
      expect(turn(at.j2000ToDeimos, m['j2000ToDeimos'] as Mat3Rows)).toBeLessThan(0.02);
    }
  });

  it('puts Venus and the Moon in Mercury\u2019s sky', () => {
    for (const m of moments('mercury-neighbours-truth.json')) {
      const all = computeMercuryNeighbours(tdbSecondsFromUtcMs(Date.parse(m.utc)));
      const [venus, , moon] = all;
      expect(
        between(venus?.directionJ2000 ?? [0, 0, 1], m['venusDirectionJ2000'] as Vec3),
      ).toBeLessThan(0.03);
      expect(
        between(moon?.directionJ2000 ?? [0, 0, 1], m['moonDirectionJ2000'] as Vec3),
      ).toBeLessThan(0.03);
    }
  });
});
