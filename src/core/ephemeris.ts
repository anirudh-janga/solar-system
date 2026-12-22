// Pure TypeScript analytical ephemeris for the inner solar system (Mercury, Venus, Earth, Mars),
// the Moon, and Mars's satellites (Phobos, Deimos). Works for any UTC timestamp with zero static
// SPICE files and zero three.js imports (PROC-2).
//
// Sources:
// - Heliocentric planetary elements: JPL Standish (1992) Table 1 (1800–2050 AD, J2000 ecliptic).
// - Lunar geocentric orbit: Meeus, Astronomical Algorithms (main ELP2000 terms).
// - Body radii, GM, and rotational models: IAU/NAIF pck00011.tpc & gm_de440.tpc (harvested from
//   the project's original ephemeris manifests).
import type { MarsEpoch } from './mars';
import type { MercuryEpoch } from './mercury';
import type { Mat3Rows, MoonEpoch, Vec3 } from './moon';
import { AU_KM } from './photometry';
import { poleAndMeridian } from './timeline';

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
/** J2000.0 epoch (2000-01-01T12:00:00 TT ≈ UTC + 64.184s), Unix ms. */
const J2000_UTC_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
/** TT − UTC offset approximation for 2020s–2030s, seconds. */
const TT_MINUS_UTC_S = 69.184;
/** Mean obliquity of the J2000 ecliptic, radians (23.4392911°). */
const EPSILON_J2000 = 23.4392911 * DEG;
const COS_EPS = Math.cos(EPSILON_J2000);
const SIN_EPS = Math.sin(EPSILON_J2000);

/** Fixed showcase epochs (matching the original capture viewpoints). */
export const FIXED_EPOCH_UTC: Readonly<Record<'full-2026-01' | 'first-quarter-2026-01', string>> = {
  'full-2026-01': '2026-01-03T10:00:00Z',
  'first-quarter-2026-01': '2026-01-26T05:00:00Z',
};

/** Harvested physical constants from pck00011.tpc & gm_de440.tpc. */
export const MOON_BODY = {
  radiiKm: [1737.4, 1737.4, 1737.4] as Vec3,
  gmKm3PerS2: 4902.800118457549,
  bodyFixedFrame: 'MOON_ME',
} as const;

export const EARTH_BODY = {
  radiiKm: [6378.1366, 6378.1366, 6356.7519] as Vec3,
} as const;

export const MARS_BODY = {
  radiiKm: [3396.19, 3396.19, 3376.2] as Vec3,
  gmKm3PerS2: 42828.37362069909,
  bodyFixedFrame: 'IAU_MARS',
} as const;

export const MERCURY_BODY = {
  radiiKm: [2440.53, 2440.53, 2438.26] as Vec3,
  gmKm3PerS2: 22031.868551400003,
  bodyFixedFrame: 'IAU_MERCURY',
} as const;

export const PHOBOS_RADII_KM: Vec3 = [13.0, 11.4, 9.1];
export const DEIMOS_RADII_KM: Vec3 = [7.8, 6.0, 5.1];

/** Seconds of TDB past J2000.0 for a Unix UTC millisecond timestamp. */
export function tdbSecondsFromUtcMs(utcMs: number): number {
  return (utcMs - J2000_UTC_MS) / 1000 + TT_MINUS_UTC_S;
}

/** JPL Standish (1992) Table 1 J2000 Keplerian elements + rates per Julian century. */
interface KeplerElements {
  readonly a0: number;
  readonly aDot: number;
  readonly e0: number;
  readonly eDot: number;
  readonly i0: number;
  readonly iDot: number;
  readonly l0: number;
  readonly lDot: number;
  readonly wBar0: number;
  readonly wBarDot: number;
  readonly omega0: number;
  readonly omegaDot: number;
}

const PLANET_ELEMENTS: Readonly<Record<'mercury' | 'venus' | 'earth' | 'mars', KeplerElements>> = {
  mercury: {
    a0: 0.38709927,
    aDot: 0.00000037,
    e0: 0.20563593,
    eDot: 0.00001906,
    i0: 7.00497902,
    iDot: -0.00594749,
    l0: 252.2503235,
    lDot: 149472.67411175,
    wBar0: 77.45779628,
    wBarDot: 0.16047689,
    omega0: 48.33076593,
    omegaDot: -0.12534081,
  },
  venus: {
    a0: 0.72333566,
    aDot: 0.0000039,
    e0: 0.00677672,
    eDot: -0.00004107,
    i0: 3.39467605,
    iDot: -0.0007889,
    l0: 181.9790995,
    lDot: 58517.81538729,
    wBar0: 131.60246718,
    wBarDot: 0.00268329,
    omega0: 76.67984255,
    omegaDot: -0.27769418,
  },
  earth: {
    a0: 1.00000261,
    aDot: 0.00000562,
    e0: 0.01671123,
    eDot: -0.00004392,
    i0: -0.00001531,
    iDot: -0.01294668,
    l0: 100.46457166,
    lDot: 35999.37244981,
    wBar0: 102.93768193,
    wBarDot: 0.32327364,
    omega0: 0.0,
    omegaDot: 0.0,
  },
  mars: {
    a0: 1.52371034,
    aDot: 0.00001847,
    e0: 0.0933941,
    eDot: 0.00007882,
    i0: 1.84969142,
    iDot: -0.00813131,
    l0: -4.55343205,
    lDot: 19140.30268499,
    wBar0: -23.94362959,
    wBarDot: 0.44441088,
    omega0: 49.55953891,
    omegaDot: -0.29257343,
  },
};

function wrapRad(x: number): number {
  const r = x % TWO_PI;
  return r < -Math.PI ? r + TWO_PI : r > Math.PI ? r - TWO_PI : r;
}

/** Solve Kepler's equation M = E - e sin(E) via Newton-Raphson (5 iterations). */
function solveKepler(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let iter = 0; iter < 6; iter++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/** Heliocentric J2000 equatorial position of a planet in kilometres. */
export function planetHeliocentricJ2000Km(
  planet: 'mercury' | 'venus' | 'earth' | 'mars',
  tdbSeconds: number,
): [number, number, number] {
  const T = tdbSeconds / (86400 * 36525);
  const el = PLANET_ELEMENTS[planet];
  const a = el.a0 + el.aDot * T;
  const e = el.e0 + el.eDot * T;
  const inc = (el.i0 + el.iDot * T) * DEG;
  const L = (el.l0 + el.lDot * T) * DEG;
  const wBar = (el.wBar0 + el.wBarDot * T) * DEG;
  const omega = (el.omega0 + el.omegaDot * T) * DEG;
  const w = wBar - omega;
  const M = wrapRad(L - wBar);
  const E = solveKepler(M, e);

  const xOrb = a * (Math.cos(E) - e);
  const yOrb = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);

  // Heliocentric J2000 ecliptic (AU)
  const xEcl =
    (cosW * cosO - sinW * sinO * cosI) * xOrb + (-sinW * cosO - cosW * sinO * cosI) * yOrb;
  const yEcl =
    (cosW * sinO + sinW * cosO * cosI) * xOrb + (-sinW * sinO + cosW * cosO * cosI) * yOrb;
  const zEcl = sinW * sinI * xOrb + cosW * sinI * yOrb;

  // Ecliptic to J2000 equatorial (km)
  return [
    xEcl * AU_KM,
    (yEcl * COS_EPS - zEcl * SIN_EPS) * AU_KM,
    (yEcl * SIN_EPS + zEcl * COS_EPS) * AU_KM,
  ];
}

/** Geocentric J2000 equatorial position of the Moon in kilometres (Meeus ELP-lite). */
export function moonGeocentricJ2000Km(tdbSeconds: number): [number, number, number] {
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

  return [xEcl, yEcl * COS_EPS - zEcl * SIN_EPS, yEcl * SIN_EPS + zEcl * COS_EPS];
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
