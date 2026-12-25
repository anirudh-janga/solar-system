// Where Phobos and Deimos are, from Mars's centre. Both keep one face to Mars, so each orbit is
// written in the moon's own turning frame: Mars hangs near longitude 0 in its sky and swings a
// little east and west as the moon speeds up and slows down.
import type { Mat3Rows, Vec3 } from './moon';
import { orientationJ2000 } from './rotation';

const DEG = Math.PI / 180;
const SECONDS_PER_DAY = 86_400;

/** Fitted to SPICE's mar099s positions, 2026 to 2030. */
interface LockedOrbit {
  readonly semiMajorKm: number;
  readonly eccentricity: number;
  readonly anomalyAtJ2000Deg: number;
  readonly anomalyPerDayDeg: number;
  /** Forced libration: how much further Mars swings than the eccentricity alone gives. */
  readonly librationDeg: number;
}

const ORBITS: Readonly<Record<'phobos' | 'deimos', LockedOrbit>> = {
  phobos: {
    semiMajorKm: 9376,
    eccentricity: 0.01511,
    anomalyAtJ2000Deg: -171.832,
    anomalyPerDayDeg: 1128.4098,
    librationDeg: 1.143,
  },
  deimos: {
    semiMajorKm: 23457.6,
    eccentricity: 0.00031,
    anomalyAtJ2000Deg: -38.45,
    anomalyPerDayDeg: 285.14752,
    librationDeg: 0,
  },
};

export interface MarsMoonState {
  /** From Mars's centre, J2000 equatorial axes, km. */
  readonly positionJ2000Km: Vec3;
  readonly j2000ToBody: Mat3Rows;
}

/** A moon's position and orientation at `tdbSeconds` past J2000. Throws on a time that is not finite. */
export function marsMoonState(id: 'phobos' | 'deimos', tdbSeconds: number): MarsMoonState {
  const j2000ToBody = orientationJ2000(id, tdbSeconds);
  const orbit = ORBITS[id];
  const e = orbit.eccentricity;
  const days = tdbSeconds / SECONDS_PER_DAY;
  const m = (orbit.anomalyAtJ2000Deg + orbit.anomalyPerDayDeg * days) * DEG;
  const r = orbit.semiMajorKm * (1 - e * Math.cos(m + e * Math.sin(m)));
  const swing = (2 * e + orbit.librationDeg * DEG) * Math.sin(m) + 1.25 * e * e * Math.sin(2 * m);
  const x = -r * Math.cos(swing);
  const y = -r * Math.sin(swing);
  const [a, b] = j2000ToBody;
  return {
    positionJ2000Km: [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y],
    j2000ToBody,
  };
}
