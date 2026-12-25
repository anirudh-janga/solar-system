// Pure TypeScript analytical ephemeris for the planets, the Moon, and Mars's satellites (Phobos,
// Deimos), for UTC timestamps from 1800 to 2050, with zero static SPICE files and zero three.js
// imports (PROC-2).
//
// `writeHeliocentricPositionsKm` is the accurate, allocation-free API. The array-returning wrappers
// below it feed the existing scenes and keep their old meaning of Earth (the Earth-Moon barycentre)
// until the camera migration.
//
// Sources:
// - Heliocentric planetary elements: JPL Standish (1992) Table 1 (1800–2050 AD, J2000 ecliptic),
//   https://ssd.jpl.nasa.gov/planets/approx_pos.html. Its nominal errors in longitude are 20" for
//   the Earth-Moon barycentre, 400" for Jupiter and 600" for Saturn; planetPositions.test.ts holds
//   the errors measured against Horizons. JPL has since dropped the Pluto row, which is from the 2019
//   copy of ssd.jpl.nasa.gov/txt/p_elem_t1.txt at web.archive.org. The b, c, s and f terms belong
//   to Table 2a only and must not be added to these.
// - Lunar geocentric orbit: Meeus, Astronomical Algorithms (main ELP2000 terms).
// - Body radii, GM, and rotational models: IAU/NAIF pck00011.tpc & gm_de440.tpc (harvested from
//   the project's original ephemeris manifests).
import { deepFreeze } from './immutable';
import type { MarsEpoch } from './mars';
import type { MercuryEpoch } from './mercury';
import type { Mat3Rows, MoonEpoch, Vec3 } from './moon';
import { AU_KM } from './photometry';
import { TDB_RANGE_SECONDS, tdbSecondsFromUtcMs } from './time';
import { poleAndMeridian } from './timeline';

export { tdbSecondsFromUtcMs };

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
/** Mean obliquity of the J2000 ecliptic, radians (23.4392911°). */
const EPSILON_J2000 = 23.4392911 * DEG;
const COS_EPS = Math.cos(EPSILON_J2000);
const SIN_EPS = Math.sin(EPSILON_J2000);

/** Fixed showcase epochs (matching the original capture viewpoints). */
export const FIXED_EPOCH_UTC: Readonly<Record<'full-2026-01' | 'first-quarter-2026-01', string>> =
  deepFreeze({
    'full-2026-01': '2026-01-03T10:00:00Z',
    'first-quarter-2026-01': '2026-01-26T05:00:00Z',
  });

interface BodyConstants {
  readonly radiiKm: Vec3;
  readonly gmKm3PerS2: number;
  readonly bodyFixedFrame: string;
}

/** Harvested physical constants from pck00011.tpc & gm_de440.tpc. */
export const MOON_BODY: BodyConstants = deepFreeze({
  radiiKm: [1737.4, 1737.4, 1737.4],
  gmKm3PerS2: 4902.800118457549,
  bodyFixedFrame: 'MOON_ME',
});

/** gm_de440.tpc BODY399_GM. */
const EARTH_GM_KM3_PER_S2 = 398600.43550702266;

export const EARTH_BODY: Pick<BodyConstants, 'radiiKm'> = deepFreeze({
  radiiKm: [6378.1366, 6378.1366, 6356.7519],
});

export const MARS_BODY: BodyConstants = deepFreeze({
  radiiKm: [3396.19, 3396.19, 3376.2],
  gmKm3PerS2: 42828.37362069909,
  bodyFixedFrame: 'IAU_MARS',
});

export const MERCURY_BODY: BodyConstants = deepFreeze({
  radiiKm: [2440.53, 2440.53, 2438.26],
  gmKm3PerS2: 22031.868551400003,
  bodyFixedFrame: 'IAU_MERCURY',
});

export const PHOBOS_RADII_KM: Vec3 = deepFreeze([13.0, 11.4, 9.1]);
export const DEIMOS_RADII_KM: Vec3 = deepFreeze([7.8, 6.0, 5.1]);

function wrapRad(x: number): number {
  const r = x % TWO_PI;
  return r < -Math.PI ? r + TWO_PI : r > Math.PI ? r - TWO_PI : r;
}

const SECONDS_PER_CENTURY = 86400 * 36525;

/** The rows of Table 1. JPL's "EM Bary" row is the Earth-Moon barycentre, not Earth. */
const ELEMENT_ROWS = [
  'mercury',
  'venus',
  'earthMoonBarycentre',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'plutoBarycentre',
] as const;
type ElementRow = (typeof ELEMENT_ROWS)[number];

/** a (au), e, I, L, longitude of perihelion, longitude of node (degrees); then rates per century. */
const ELEMENTS_TABLE_1: Readonly<Record<ElementRow, readonly number[]>> = {
  mercury: [
    0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593,
    0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081,
  ],
  venus: [
    0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255,
    0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418,
  ],
  earthMoonBarycentre: [
    1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0,
    0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0,
  ],
  mars: [
    1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
    0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343,
  ],
  jupiter: [
    5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
    -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106,
  ],
  saturn: [
    9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
    -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794,
  ],
  uranus: [
    19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503,
    -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589,
  ],
  neptune: [
    30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
    0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664,
  ],
  plutoBarycentre: [
    39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684,
    -0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482,
  ],
}; // prettier-ignore

/** ELEMENTS_TABLE_1 with angles in radians, one row of 12 after another, in ELEMENT_ROWS order. */
const ELEMENT_STRIDE = 12;
const ELEMENTS = Float64Array.from(
  ELEMENT_ROWS.flatMap((row) =>
    ELEMENTS_TABLE_1[row].map((value, i) => (i % 6 >= 2 ? value * DEG : value)),
  ),
);

/** The Moon's share of the Earth-Moon mass: how far along Earth to Moon their barycentre lies. */
export const MOON_MASS_FRACTION =
  MOON_BODY.gmKm3PerS2 / (EARTH_GM_KM3_PER_S2 + MOON_BODY.gmKm3PerS2);

function assertTdbInRange(tdbSeconds: number): void {
  if (!(tdbSeconds >= TDB_RANGE_SECONDS.min && tdbSeconds <= TDB_RANGE_SECONDS.max)) {
    throw new RangeError(`${tdbSeconds} s of TDB past J2000 is outside 1800 to 2050`);
  }
}

/**
 * Solves Kepler's equation M = E − e sin E for the eccentric anomaly by Newton's method, in at most
 * ten steps. M in [−π, π]. Exported for its test.
 */
export function solveKepler(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 10; i++) {
    const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return E;
}

/** Element `i` of the row starting at `k`, at `T` centuries. A function, not a closure: no allocation. */
function elementAt(k: number, i: number, T: number): number {
  return (ELEMENTS[k + i] ?? 0) + (ELEMENTS[k + 6 + i] ?? 0) * T;
}

/** Centuries past J2000 that `writeElementRow` reads. As an argument, V8 would box it every call. */
const rowTime = new Float64Array(1);

/** Writes row `row` of Table 1 at `rowTime`: J2000 equatorial, km, from the Sun. */
function writeElementRow(row: number, out: Float64Array, offset: number): void {
  const T = rowTime[0] ?? 0;
  const k = row * ELEMENT_STRIDE;
  const a = elementAt(k, 0, T) * AU_KM;
  const e = elementAt(k, 1, T);
  const inclination = elementAt(k, 2, T);
  const perihelion = elementAt(k, 4, T);
  const node = elementAt(k, 5, T);
  const w = perihelion - node;
  const E = solveKepler(wrapRad(elementAt(k, 3, T) - perihelion), e);
  const xOrbit = a * (Math.cos(E) - e);
  const yOrbit = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cosO = Math.cos(node);
  const sinO = Math.sin(node);
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosI = Math.cos(inclination);
  const sinI = Math.sin(inclination);
  const x =
    (cosW * cosO - sinW * sinO * cosI) * xOrbit + (-sinW * cosO - cosW * sinO * cosI) * yOrbit;
  const y =
    (cosW * sinO + sinW * cosO * cosI) * xOrbit + (-sinW * sinO + cosW * cosO * cosI) * yOrbit;
  const z = sinW * sinI * xOrbit + cosW * sinI * yOrbit;

  out[offset] = x;
  out[offset + 1] = y * COS_EPS - z * SIN_EPS;
  out[offset + 2] = y * SIN_EPS + z * COS_EPS;
}

/**
 * What `writeHeliocentricPositionsKm` can place. Jupiter to Neptune are their systems' barycentres,
 * at most about 300 km from the planet. Pluto is 2,100 km from its system's barycentre, so Pluto
 * and Charon come from the satellite provider (core/stateLayout.ts).
 */
export type HeliocentricId = 'sun' | 'earth' | 'moon' | ElementRow;

const EMB_ROW = ELEMENT_ROWS.indexOf('earthMoonBarycentre');
/** The row each id reads. Earth and the Moon start from their barycentre; the Sun has none. */
const ROW_OF: Readonly<Record<HeliocentricId, number>> = {
  sun: -1,
  earth: EMB_ROW,
  moon: EMB_ROW,
  mercury: ELEMENT_ROWS.indexOf('mercury'),
  venus: ELEMENT_ROWS.indexOf('venus'),
  earthMoonBarycentre: EMB_ROW,
  mars: ELEMENT_ROWS.indexOf('mars'),
  jupiter: ELEMENT_ROWS.indexOf('jupiter'),
  saturn: ELEMENT_ROWS.indexOf('saturn'),
  uranus: ELEMENT_ROWS.indexOf('uranus'),
  neptune: ELEMENT_ROWS.indexOf('neptune'),
  plutoBarycentre: ELEMENT_ROWS.indexOf('plutoBarycentre'),
};

const moonScratch = new Float64Array(3);

/**
 * Writes the geometric heliocentric position of each of `ids` into `out`, three numbers each, in
 * order: km, J2000 equatorial axes, at `tdbSeconds` past J2000. Allocates nothing. Throws outside
 * 1800–2050 and if `out` is too short.
 */
export function writeHeliocentricPositionsKm(
  ids: readonly HeliocentricId[],
  tdbSeconds: number,
  out: Float64Array,
): void {
  assertTdbInRange(tdbSeconds);
  if (out.length < ids.length * 3) {
    throw new RangeError(`${ids.length} positions need ${ids.length * 3} slots, not ${out.length}`);
  }
  rowTime[0] = tdbSeconds / SECONDS_PER_CENTURY;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i] as HeliocentricId; // Safe: i is below ids.length.
    const offset = i * 3;
    if (id === 'sun') {
      out.fill(0, offset, offset + 3);
      continue;
    }
    writeElementRow(ROW_OF[id], out, offset);
    if (id === 'earth' || id === 'moon') {
      writeMoonGeocentricKm(tdbSeconds, moonScratch, 0);
      const share = id === 'earth' ? -MOON_MASS_FRACTION : 1 - MOON_MASS_FRACTION;
      for (let axis = 0; axis < 3; axis++) {
        out[offset + axis] = (out[offset + axis] ?? 0) + share * (moonScratch[axis] ?? 0);
      }
    }
  }
}

/**
 * Heliocentric J2000 equatorial position in kilometres, as a new array, for the existing scenes.
 * Its 'earth' is the Earth-Moon barycentre, up to 4,900 km from Earth.
 */
export function planetHeliocentricJ2000Km(
  planet: 'mercury' | 'venus' | 'earth' | 'mars',
  tdbSeconds: number,
): [number, number, number] {
  assertTdbInRange(tdbSeconds);
  rowTime[0] = tdbSeconds / SECONDS_PER_CENTURY;
  writeElementRow(ROW_OF[planet], wrapperScratch, 0);
  return [wrapperScratch[0] ?? 0, wrapperScratch[1] ?? 0, wrapperScratch[2] ?? 0];
}
const wrapperScratch = new Float64Array(3);

/** Geocentric J2000 equatorial position of the Moon in kilometres, as a new array. */
export function moonGeocentricJ2000Km(tdbSeconds: number): [number, number, number] {
  writeMoonGeocentricKm(tdbSeconds, wrapperScratch, 0);
  return [wrapperScratch[0] ?? 0, wrapperScratch[1] ?? 0, wrapperScratch[2] ?? 0];
}

/**
 * Writes the Moon's geocentric position at `offset` in `out`: km, J2000 equatorial axes. These are
 * the main terms of Meeus, chapter 47, good to about 0.1° and 400 km.
 */
export function writeMoonGeocentricKm(tdbSeconds: number, out: Float64Array, offset: number): void {
  const T = tdbSeconds / (86400 * 36525);
  // Mean elements (degrees, Meeus Ch. 47)
  const Lp = (218.3164477 + 481267.88123421 * T) * DEG; // Moon's mean longitude
  const D = (297.8501921 + 445267.1114034 * T) * DEG; // Mean elongation of Moon
  const M = (357.5291092 + 35999.0502909 * T) * DEG; // Sun's mean anomaly
  const Mp = (134.9633964 + 477198.8675055 * T) * DEG; // Moon's mean anomaly
  const F = (93.272095 + 483202.0175233 * T) * DEG; // Moon's argument of latitude

  // Ecliptic longitude (radians), precessed from equinox of date back to J2000.
  const lon =
    Lp -
    1.396971 * T * DEG +
    (6.288774 * Math.sin(Mp) +
      1.274027 * Math.sin(2 * D - Mp) +
      0.658314 * Math.sin(2 * D) +
      0.213618 * Math.sin(2 * Mp) -
      0.185116 * Math.sin(M) -
      0.114332 * Math.sin(2 * F) +
      0.058793 * Math.sin(2 * D - 2 * Mp) +
      0.057066 * Math.sin(2 * D - M - Mp) +
      0.053322 * Math.sin(2 * D + Mp) +
      0.045758 * Math.sin(2 * D - M) -
      0.040923 * Math.sin(M - Mp) -
      0.03472 * Math.sin(D) -
      0.030383 * Math.sin(M + Mp)) *
      DEG;

  // Ecliptic latitude (radians)
  const lat =
    (5.128122 * Math.sin(F) +
      0.280602 * Math.sin(Mp + F) +
      0.277693 * Math.sin(Mp - F) +
      0.173237 * Math.sin(2 * D - F) +
      0.055413 * Math.sin(2 * D - Mp + F) +
      0.046271 * Math.sin(2 * D - Mp - F) +
      0.032573 * Math.sin(2 * D + F) +
      0.017198 * Math.sin(2 * Mp + F)) *
    DEG;

  // Distance (km)
  const distKm =
    385000.56 -
    20905.355 * Math.cos(Mp) -
    3699.111 * Math.cos(2 * D - Mp) -
    2955.968 * Math.cos(2 * D) -
    569.925 * Math.cos(2 * Mp) +
    246.158 * Math.cos(2 * Mp - 2 * D) -
    152.138 * Math.cos(2 * D - M - Mp);

  const cosLat = Math.cos(lat);
  const xEcl = distKm * cosLat * Math.cos(lon);
  const yEcl = distKm * cosLat * Math.sin(lon);
  const zEcl = distKm * Math.sin(lat);

  out[offset] = xEcl;
  out[offset + 1] = yEcl * COS_EPS - zEcl * SIN_EPS;
  out[offset + 2] = yEcl * SIN_EPS + zEcl * COS_EPS;
}

function sub3(a: Vec3, b: Vec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function normWithLen(v: Vec3): { dir: [number, number, number]; len: number } {
  const len = Math.hypot(v[0], v[1], v[2]);
  return { dir: [v[0] / len, v[1] / len, v[2] / len], len };
}

function cross3(a: Vec3, b: Vec3): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function phaseDeg(sunDir: Vec3, obsDir: Vec3): number {
  return Math.acos(Math.max(-1, Math.min(1, dot3(sunDir, obsDir)))) / DEG;
}

/** IAU_EARTH rotation (IAU 2015). */
function earthRotation(tdbSeconds: number): Mat3Rows {
  const d = tdbSeconds / 86400;
  const T = d / 36525;
  return poleAndMeridian(-0.641 * T, 90.0 - 0.557 * T, 190.147 + 360.9856235 * d);
}

/**
 * MOON_ME rotation: lunar north pole from IAU 2015 precession model, with +x (prime meridian)
 * locked toward Earth's mean direction so Earth always views the near side (longitude ~0°).
 */
function moonRotation(tdbSeconds: number, earthDirFromMoonJ2000: Vec3): Mat3Rows {
  const d = tdbSeconds / 86400;
  const E1 = (125.045 - 0.0529921 * d) * DEG;
  const raDeg = 269.9949 + 0.0031 * (d / 36525) - 3.8787 * Math.sin(E1);
  const decDeg = 66.5392 + 0.013 * (d / 36525) + 1.5419 * Math.cos(E1);
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const zAxis: Vec3 = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  // Project earthDirection onto lunar equator for +x (sub-Earth prime meridian)
  const proj = dot3(earthDirFromMoonJ2000, zAxis);
  const xRaw: Vec3 = [
    earthDirFromMoonJ2000[0] - proj * zAxis[0],
    earthDirFromMoonJ2000[1] - proj * zAxis[1],
    earthDirFromMoonJ2000[2] - proj * zAxis[2],
  ];
  const xAxis = normWithLen(xRaw).dir;
  const yAxis = normWithLen(cross3(zAxis, xAxis)).dir;
  return [xAxis, yAxis, zAxis];
}

/** IAU_MARS rotation (IAU 2015 / pck00011.tpc). */
function marsRotationAnalytical(tdbSeconds: number): Mat3Rows {
  const d = tdbSeconds / 86400;
  const T = d / 36525;
  return poleAndMeridian(317.68143 - 0.1061 * T, 52.8865 - 0.0609 * T, 176.63 + 350.89198226 * d);
}

/** IAU_MERCURY rotation (IAU 2015 / pck00011.tpc). */
function mercuryRotationAnalytical(tdbSeconds: number): Mat3Rows {
  const d = tdbSeconds / 86400;
  const T = d / 36525;
  return poleAndMeridian(281.0103 - 0.0328 * T, 61.4155 - 0.0049 * T, 329.5988 + 6.1385108 * d);
}

/** Compute a complete `MoonEpoch` analytically for any UTC timestamp (ms). */
export function computeMoonEpoch(utcMs: number, id = 'now'): MoonEpoch {
  const tdb = tdbSecondsFromUtcMs(utcMs);
  const earthHelio = planetHeliocentricJ2000Km('earth', tdb);
  const moonGeo = moonGeocentricJ2000Km(tdb);
  const moonHelio: Vec3 = [
    earthHelio[0] + moonGeo[0],
    earthHelio[1] + moonGeo[1],
    earthHelio[2] + moonGeo[2],
  ];
  const sunFromMoon = normWithLen([-moonHelio[0], -moonHelio[1], -moonHelio[2]]);
  const earthFromMoon = normWithLen([-moonGeo[0], -moonGeo[1], -moonGeo[2]]);
  const earthSunDistKm = Math.hypot(earthHelio[0], earthHelio[1], earthHelio[2]);
  return {
    id,
    utc: new Date(utcMs).toISOString().slice(0, 19),
    phaseAngleDeg: phaseDeg(sunFromMoon.dir, earthFromMoon.dir),
    sunDirectionJ2000: sunFromMoon.dir,
    sunDistanceKm: sunFromMoon.len,
    earthDirectionJ2000: earthFromMoon.dir,
    earthDistanceKm: earthFromMoon.len,
    j2000ToBodyFixed: moonRotation(tdb, earthFromMoon.dir),
    j2000ToEarthFixed: earthRotation(tdb),
    earthSunDistanceKm: earthSunDistKm,
  };
}

/** Compute a complete `MarsEpoch` analytically for any UTC timestamp (ms). */
export function computeMarsEpoch(utcMs: number, id = 'now'): MarsEpoch {
  const tdb = tdbSecondsFromUtcMs(utcMs);
  const marsHelio = planetHeliocentricJ2000Km('mars', tdb);
  const earthHelio = planetHeliocentricJ2000Km('earth', tdb);
  const sunFromMars = normWithLen([-marsHelio[0], -marsHelio[1], -marsHelio[2]]);
  const earthFromMars = normWithLen(sub3(earthHelio, marsHelio));
  const rot = marsRotationAnalytical(tdb);

  // Solar longitude Ls: angle of Sun along Mars's orbital plane from northern vernal equinox.
  const marsNext = planetHeliocentricJ2000Km('mars', tdb + 3600);
  const marsOrbNormal = normWithLen(cross3(marsHelio, marsNext)).dir;
  const marsPoleJ2000 = rot[2];
  const vernal = normWithLen(cross3(marsPoleJ2000, marsOrbNormal)).dir;
  const vernal90 = normWithLen(cross3(marsOrbNormal, vernal)).dir;
  const sunLonRad = Math.atan2(dot3(sunFromMars.dir, vernal90), dot3(sunFromMars.dir, vernal));
  const lsDeg = (((sunLonRad / DEG) % 360) + 360) % 360;

  return {
    id,
    utc: new Date(utcMs).toISOString().slice(0, 19),
    tdbSecondsPastJ2000: tdb,
    phaseAngleDeg: phaseDeg(sunFromMars.dir, earthFromMars.dir),
    solarLongitudeLsDeg: lsDeg,
    sunDirectionJ2000: sunFromMars.dir,
    sunDistanceKm: sunFromMars.len,
    earthDirectionJ2000: earthFromMars.dir,
    earthDistanceKm: earthFromMars.len,
    j2000ToBodyFixed: rot,
  };
}

/** Compute a complete `MercuryEpoch` analytically for any UTC timestamp (ms). */
export function computeMercuryEpoch(utcMs: number, id = 'now'): MercuryEpoch {
  const tdb = tdbSecondsFromUtcMs(utcMs);
  const mercHelio = planetHeliocentricJ2000Km('mercury', tdb);
  const earthHelio = planetHeliocentricJ2000Km('earth', tdb);
  const sunFromMerc = normWithLen([-mercHelio[0], -mercHelio[1], -mercHelio[2]]);
  const earthFromMerc = normWithLen(sub3(earthHelio, mercHelio));
  return {
    id,
    utc: new Date(utcMs).toISOString().slice(0, 19),
    tdbSecondsPastJ2000: tdb,
    phaseAngleDeg: phaseDeg(sunFromMerc.dir, earthFromMerc.dir),
    sunDirectionJ2000: sunFromMerc.dir,
    sunDistanceKm: sunFromMerc.len,
    earthDirectionJ2000: earthFromMerc.dir,
    earthDistanceKm: earthFromMerc.len,
    j2000ToBodyFixed: mercuryRotationAnalytical(tdb),
  };
}

/** Analytical Phobos, Deimos, and Earth-Moon offset at a TDB instant (for Mars's sky). */
export interface AnalyticalMarsMoons {
  readonly phobosJ2000Km: Vec3;
  readonly j2000ToPhobos: Mat3Rows;
  readonly deimosJ2000Km: Vec3;
  readonly j2000ToDeimos: Mat3Rows;
  readonly moonOffsetJ2000Km: Vec3;
}

function marsMoonState(
  tdbSeconds: number,
  marsRot: Mat3Rows,
  aKm: number,
  periodDays: number,
  phase0Rad: number,
): { posJ2000Km: Vec3; j2000ToBody: Mat3Rows } {
  const days = tdbSeconds / 86400;
  // Circular equatorial orbit in Mars's equatorial plane (Phobos inc 1.09°, Deimos 0.93°).
  // Use Mars's pole (row 2 of marsRot) and Mars's vernal node as orbital basis.
  const zAxis = marsRot[2];
  const node = normWithLen(cross3([0, 0, 1], zAxis)).dir;
  const yOrb = normWithLen(cross3(zAxis, node)).dir;
  const theta = phase0Rad + (TWO_PI * days) / periodDays;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const radial: Vec3 = [
    c * node[0] + s * yOrb[0],
    c * node[1] + s * yOrb[1],
    c * node[2] + s * yOrb[2],
  ];
  const posJ2000Km: Vec3 = [radial[0] * aKm, radial[1] * aKm, radial[2] * aKm];
  // Tidally locked: +x points towards Mars (-radial), +z along Mars north pole.
  const xBody: Vec3 = [-radial[0], -radial[1], -radial[2]];
  const yBody = normWithLen(cross3(zAxis, xBody)).dir;
  return { posJ2000Km, j2000ToBody: [xBody, yBody, zAxis] };
}

export function computeMarsMoonsAt(tdbSeconds: number): AnalyticalMarsMoons {
  assertTdbInRange(tdbSeconds);
  const marsRot = marsRotationAnalytical(tdbSeconds);
  const phobos = marsMoonState(tdbSeconds, marsRot, 9376, 0.31891023, 1.4);
  const deimos = marsMoonState(tdbSeconds, marsRot, 23463.2, 1.2624407, 0.6);
  const moonOffsetJ2000Km = moonGeocentricJ2000Km(tdbSeconds);
  return {
    phobosJ2000Km: phobos.posJ2000Km,
    j2000ToPhobos: phobos.j2000ToBody,
    deimosJ2000Km: deimos.posJ2000Km,
    j2000ToDeimos: deimos.j2000ToBody,
    moonOffsetJ2000Km,
  };
}

/** Analytical sky neighbours (Venus, Earth, Moon) seen from Mercury at `tdbSeconds`. */
export interface MercurySkyNeighbour {
  readonly name: 'Venus' | 'Earth' | 'Moon';
  readonly directionJ2000: Vec3;
  readonly vmag: number;
}

/** Mallama & Hilton (2018) apparent V magnitude for Venus, Earth, and Moon. */
function planetV(
  h: number,
  c1: number,
  c2: number,
  rAu: number,
  dAu: number,
  alphaDeg: number,
): number {
  return 5 * Math.log10(rAu * dAu) + h + c1 * alphaDeg + c2 * alphaDeg * alphaDeg;
}

export function computeMercuryNeighbours(tdbSeconds: number): readonly MercurySkyNeighbour[] {
  const merc = planetHeliocentricJ2000Km('mercury', tdbSeconds);
  const venus = planetHeliocentricJ2000Km('venus', tdbSeconds);
  const earth = planetHeliocentricJ2000Km('earth', tdbSeconds);
  const moonGeo = moonGeocentricJ2000Km(tdbSeconds);
  const moon: Vec3 = [earth[0] + moonGeo[0], earth[1] + moonGeo[1], earth[2] + moonGeo[2]];

  const build = (
    name: 'Venus' | 'Earth' | 'Moon',
    pos: Vec3,
    h: number,
    c1: number,
    c2: number,
  ): MercurySkyNeighbour => {
    const fromMerc = normWithLen(sub3(pos, merc));
    const toSun = normWithLen([-pos[0], -pos[1], -pos[2]]);
    const toObs: Vec3 = [-fromMerc.dir[0], -fromMerc.dir[1], -fromMerc.dir[2]];
    const alpha = phaseDeg(toSun.dir, toObs);
    return {
      name,
      directionJ2000: fromMerc.dir,
      vmag: planetV(h, c1, c2, toSun.len / AU_KM, fromMerc.len / AU_KM, alpha),
    };
  };

  return [
    build('Venus', venus, -4.384, 0.0009, 0.000239),
    build('Earth', earth, -3.99, -0.00106, 0.0002054),
    build('Moon', moon, 0.28, 0.026, 0.00004),
  ];
}
