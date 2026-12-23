// How moons turn: IAU 2015 rotation models (Archinal et al. 2018; NAIF pck00011.tpc) with their
// periodic terms, which carry each moon's wobble. Terms under 0.004° are left out.
import type { Mat3Rows, Vec3 } from './moon';
import { poleAndMeridian } from './timeline';

const DEG = Math.PI / 180;
const DAYS_PER_CENTURY = 36525;

/** One periodic term: its angle at J2000 and rate in degrees, and what it adds to each quantity. */
interface PeriodicTerm {
  readonly at: number;
  readonly perDay: number;
  /** Times sin(angle), sin and cos as the IAU model has them: α and W by sine, δ by cosine. */
  readonly ra: number;
  readonly dec: number;
  readonly w: number;
}

interface RotationModel {
  /** Constant and rate per century, degrees. */
  readonly ra: readonly [number, number];
  readonly dec: readonly [number, number];
  /** Constant, rate per day and per day², degrees. */
  readonly w: readonly [number, number, number];
  readonly terms: readonly PeriodicTerm[];
}

const term = (at: number, perDay: number, ra: number, dec: number, w: number): PeriodicTerm => ({
  at,
  perDay,
  ra,
  dec,
  w,
});
const perCentury = (rate: number): number => rate / DAYS_PER_CENTURY;

const MOON: RotationModel = {
  ra: [269.9949, 0.0031],
  dec: [66.5392, 0.013],
  w: [38.3213, 13.17635815, -1.4e-12],
  terms: [
    term(125.045, -0.0529921, -3.8787, 1.5419, 3.561),
    term(250.089, -0.1059842, -0.1204, 0.0239, 0.1208),
    term(260.008, 13.0120009, 0.07, -0.0278, -0.0642),
    term(176.625, 13.3407154, -0.0172, 0.0068, 0.0158),
    term(357.529, 0.9856003, 0, 0, 0.0252),
    term(311.589, 26.4057084, 0.0072, -0.0029, -0.0066),
    term(134.963, 13.064993, 0, 0.0009, -0.0047),
    term(276.617, 0.3287146, 0, 0, -0.0046),
    term(15.134, -0.1589763, -0.0052, 0.0008, 0.0052),
    term(119.743, 0.0036096, 0, 0, 0.004),
    term(25.053, 12.9590088, 0.0043, -0.0009, -0.0044),
  ],
};

const PHOBOS: RotationModel = {
  ra: [317.67071657, -0.10844326],
  dec: [52.88627266, -0.06134706],
  w: [35.1877444, 1128.84475928, 9.536137e-9],
  terms: [
    term(190.72646643, perCentury(15917.10818695), -1.78428399, -1.07516537, 1.42421769),
    term(21.4689247, perCentury(31834.27934054), 0.02212824, 0.00668626, -0.02273783),
    term(332.86082793, perCentury(19139.89694742), -0.01028251, -0.0064874, 0.00410711),
    term(394.93256437, perCentury(38280.79631835), -0.00475595, 0.00281576, 0.00631964),
    // Forced libration: the pull of Mars on Phobos's lopsided shape, once an orbit.
    term(189.6327156, perCentury(41215158.1842005), 0, 0, -1.143),
  ],
};

const DEIMOS: RotationModel = {
  ra: [316.65705808, -0.10518014],
  dec: [53.50992033, -0.05979094],
  w: [79.39932954, 285.16188899, 0],
  terms: [
    term(121.46893664, perCentury(660.22803474), 3.09217726, 1.83936004, -2.73954829),
    term(231.05028581, perCentury(660.9912354), 0.22980637, 0.1432532, -0.39968606),
    term(251.37314025, perCentury(1320.50145245), 0.06418655, 0.01911409, -0.06563259),
    term(217.98635955, perCentury(38279.9612555), 0.02533537, -0.0148259, -0.0291294),
    term(196.19729402, perCentury(19139.83628608), 0.00778695, 0.0019243, 0.0169916),
  ],
};

function rotation(model: RotationModel, tdbSeconds: number): Mat3Rows {
  const days = tdbSeconds / 86400;
  const centuries = days / DAYS_PER_CENTURY;
  let ra = model.ra[0] + model.ra[1] * centuries;
  let dec = model.dec[0] + model.dec[1] * centuries;
  let w = model.w[0] + model.w[1] * days + model.w[2] * days * days;
  for (const t of model.terms) {
    const angle = (t.at + t.perDay * days) * DEG;
    ra += t.ra * Math.sin(angle);
    dec += t.dec * Math.cos(angle);
    w += t.w * Math.sin(angle);
  }
  return poleAndMeridian(ra, dec, w);
}

/**
 * J2000 to the Moon's mean-Earth frame, with its optical librations: Earth wanders up to 8° from
 * longitude 0 and 7° from the equator.
 */
export function moonRotation(tdbSeconds: number): Mat3Rows {
  return rotation(MOON, tdbSeconds);
}

/**
 * An orbit locked to its moon's rotation. Fitted to SPICE's mar099s positions, 2026 to 2030, in each
 * moon's IAU frame.
 */
interface LockedOrbit {
  readonly model: RotationModel;
  readonly semiMajorKm: number;
  readonly eccentricity: number;
  /** Mean anomaly at J2000 and its rate per day, degrees. */
  readonly anomaly: readonly [number, number];
  /** Forced libration, degrees: Mars swings this much further in the moon's sky than e alone gives. */
  readonly librationDeg: number;
}

const PHOBOS_ORBIT: LockedOrbit = {
  model: PHOBOS,
  semiMajorKm: 9376,
  eccentricity: 0.01511,
  anomaly: [-171.832, 1128.4098],
  librationDeg: 1.143,
};

const DEIMOS_ORBIT: LockedOrbit = {
  model: DEIMOS,
  semiMajorKm: 23457.6,
  eccentricity: 0.00031,
  anomaly: [-38.45, 285.14752],
  librationDeg: 0,
};

export interface MoonState {
  /** From Mars's centre, J2000, km. */
  readonly positionJ2000Km: Vec3;
  readonly j2000ToBody: Mat3Rows;
}

function lockedState(orbit: LockedOrbit, tdbSeconds: number): MoonState {
  const j2000ToBody = rotation(orbit.model, tdbSeconds);
  const e = orbit.eccentricity;
  const m = (orbit.anomaly[0] + (orbit.anomaly[1] * tdbSeconds) / 86400) * DEG;
  const r = orbit.semiMajorKm * (1 - e * Math.cos(m + e * Math.sin(m)));
  // Mars stands near longitude 0 in the moon's sky, swinging with the moon's uneven speed.
  const lon = (2 * e + orbit.librationDeg * DEG) * Math.sin(m) + 1.25 * e * e * Math.sin(2 * m);
  const x = -r * Math.cos(lon);
  const y = -r * Math.sin(lon);
  const [a, b] = j2000ToBody;
  return {
    positionJ2000Km: [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y],
    j2000ToBody,
  };
}

export function phobosState(tdbSeconds: number): MoonState {
  return lockedState(PHOBOS_ORBIT, tdbSeconds);
}

export function deimosState(tdbSeconds: number): MoonState {
  return lockedState(DEIMOS_ORBIT, tdbSeconds);
}
