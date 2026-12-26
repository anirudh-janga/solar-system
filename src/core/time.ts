// Time scales: UTC, UT1, TT and TDB, for 1800-01-01 to 2050-01-01. Pure TypeScript.
//
// The app's instants come in as Unix milliseconds (UTC) and the ephemeris wants TDB:
//   TT − UTC = 32.184 s + (TAI − UTC). ERFA's dat.c gives TAI − UTC: rate segments from 1960 to
//   1971, whole leap seconds from 1972. ΔT is a different quantity, TT − UT1.
//   TDB − TT is periodic and never above 1.7 ms.
//   UT1 is Earth's rotation. It is not TT, and not UTC either, though UTC tracks it to 0.9 s.
//
// Before 1960 there was no UTC, so an instant is read as UT1 and TT comes from a table of ΔT.
// After the last IERS bulletin the leap seconds are not known: the current value is held, and
// `utcBasis` says so. Unix time has no name for the inside of a leap second, so it repeats the
// second after it.
//
// Sources: ERFA dat.c (https://github.com/liberfa/erfa/blob/master/src/dat.c, revision 2023-01-17);
// IERS Bulletin C 72 (2026-07-06, no leap second in December 2026); JPL Horizons quantity 30 for ΔT
// before 1960; IERS EOP 20 C04 for UT1 − UTC; USNO Circular 179 eq. 2.6 for TDB − TT.

import { deepFreeze } from './immutable';

const DAY_MS = 86_400_000;
const DAY_S = 86_400;
const DAYS_PER_CENTURY = 36_525;
const TT_MINUS_TAI_S = 32.184;
/** Modified Julian Date of the Unix epoch. */
const UNIX_EPOCH_MJD = 40_587;
/** 2000-01-01T12:00:00, the calendar reading of J2000.0 in TT (and TDB), as Unix ms. */
const J2000_CALENDAR_MS = Date.UTC(2000, 0, 1, 12);

/** The span the planetary elements were fitted to, and so the span the clock may show. */
export const UTC_RANGE_MS = deepFreeze({
  min: Date.UTC(1800, 0, 1),
  max: Date.UTC(2050, 0, 1),
} as const);

/** UTC began here; earlier instants are read as UT1. */
export const UTC_START_MS = Date.UTC(1960, 0, 1);
const LEAP_SECONDS_START_MS = Date.UTC(1972, 0, 1);
/** The next date a leap second could fall after the last bulletin read (Bulletin C 72). */
export const LEAP_SECONDS_KNOWN_UNTIL_MS = Date.UTC(2027, 6, 1);

/** Before 1972: from this date, TAI − UTC = offset + (MJD − reference MJD) · rate per day. */
interface RateSegment {
  readonly fromMs: number;
  readonly offsetS: number;
  readonly referenceMjd: number;
  readonly ratePerDayS: number;
}

const segment = (
  year: number,
  month: number,
  offsetS: number,
  referenceMjd: number,
  ratePerDayS: number,
): RateSegment => ({
  fromMs: Date.UTC(year, month - 1, 1),
  offsetS,
  referenceMjd,
  ratePerDayS,
});

const RATE_SEGMENTS: readonly RateSegment[] = [
  segment(1960, 1, 1.417818, 37300, 0.001296),
  segment(1961, 1, 1.422818, 37300, 0.001296),
  segment(1961, 8, 1.372818, 37300, 0.001296),
  segment(1962, 1, 1.845858, 37665, 0.0011232),
  segment(1963, 11, 1.945858, 37665, 0.0011232),
  segment(1964, 1, 3.24013, 38761, 0.001296),
  segment(1964, 4, 3.34013, 38761, 0.001296),
  segment(1964, 9, 3.44013, 38761, 0.001296),
  segment(1965, 1, 3.54013, 38761, 0.001296),
  segment(1965, 3, 3.64013, 38761, 0.001296),
  segment(1965, 7, 3.74013, 38761, 0.001296),
  segment(1965, 9, 3.84013, 38761, 0.001296),
  segment(1966, 1, 4.31317, 39126, 0.002592),
  segment(1968, 2, 4.21317, 39126, 0.002592),
];

/** TAI − UTC was 10 s on 1972-01-01 and grew by one second on each later date here. */
const LEAP_SECONDS_1972 = 10;
const LEAP_SECOND_DATES_MS: readonly number[] = [
  [1972, 7], [1973, 1], [1974, 1], [1975, 1], [1976, 1], [1977, 1], [1978, 1], [1979, 1],
  [1980, 1], [1981, 7], [1982, 7], [1983, 7], [1985, 7], [1988, 1], [1990, 1], [1991, 1],
  [1992, 7], [1993, 7], [1994, 7], [1996, 1], [1997, 7], [1999, 1], [2006, 1], [2009, 1],
  [2012, 7], [2015, 7], [2017, 1],
].map(([year = 0, month = 0]) => Date.UTC(year, month - 1, 1)); // prettier-ignore

/**
 * ΔT = TT − UT1 on 1 January every five years from 1800 to 1960, seconds, from Horizons
 * (retrieved 2026-12-24). Interpolated linearly it is within 0.7 s of Horizons between the nodes.
 * The last node is TT − UTC on 1960-01-01, so the scale is continuous where UTC begins; Horizons'
 * own value there is 0.06 s lower.
 */
const DELTA_T_STEP_YEARS = 5;
const DELTA_T_S: readonly number[] = [
  18.622, 16.824, 15.902, 16.578, 16.71, 14.321, 10.97, 8.672, 7.775, 8.152, 9.456, 10.464, 9.136,
  8.342, 2.448, -1.058, -3.15, -4.335, -3.839, -4.978, -1.944, 4.95, 11.164, 17.496, 21.63, 23.799,
  24.425, 24.168, 24.429, 27.051, 28.932, 30.409, 33.12748,
];

function assertInRange(utcMs: number): void {
  if (!(utcMs >= UTC_RANGE_MS.min && utcMs <= UTC_RANGE_MS.max)) {
    throw new RangeError(`instant ${utcMs} ms is outside 1800-01-01 to 2050-01-01 UTC`);
  }
}

/** How well TT − UTC is known at an instant. */
export type UtcBasis = 'historical-ut1' | 'rate-segment' | 'leap-seconds' | 'predicted';

export function utcBasis(utcMs: number): UtcBasis {
  assertInRange(utcMs);
  if (utcMs < UTC_START_MS) return 'historical-ut1';
  if (utcMs < LEAP_SECONDS_START_MS) return 'rate-segment';
  return utcMs < LEAP_SECONDS_KNOWN_UNTIL_MS ? 'leap-seconds' : 'predicted';
}

function historicalDeltaTSeconds(ut1Ms: number): number {
  const years = new Date(ut1Ms).getUTCFullYear() - 1800;
  const k = Math.floor(years / DELTA_T_STEP_YEARS);
  const from = Date.UTC(1800 + k * DELTA_T_STEP_YEARS, 0, 1);
  const to = Date.UTC(1800 + (k + 1) * DELTA_T_STEP_YEARS, 0, 1);
  const a = DELTA_T_S[k] ?? 0;
  const b = DELTA_T_S[k + 1] ?? 0;
  return a + ((b - a) * (ut1Ms - from)) / (to - from);
}

/** TT − UTC in seconds; before 1960, TT − UT1. */
export function ttMinusUtcSeconds(utcMs: number): number {
  assertInRange(utcMs);
  if (utcMs < UTC_START_MS) return historicalDeltaTSeconds(utcMs);
  if (utcMs < LEAP_SECONDS_START_MS) {
    const s = RATE_SEGMENTS.findLast((r) => utcMs >= r.fromMs);
    if (s === undefined) throw new Error('rate segments do not reach back to 1960');
    const mjd = UNIX_EPOCH_MJD + utcMs / DAY_MS;
    return TT_MINUS_TAI_S + s.offsetS + (mjd - s.referenceMjd) * s.ratePerDayS;
  }
  const leaps = LEAP_SECOND_DATES_MS.filter((date) => utcMs >= date).length;
  return TT_MINUS_TAI_S + LEAP_SECONDS_1972 + leaps;
}

/**
 * TDB − TT in seconds at `ttSeconds` past J2000, at the geocentre. Good to 10 µs from 1600 to 2200
 * and at most 1.7 ms: leaving it out would move the Moon 1.7 m.
 */
export function tdbMinusTtSeconds(ttSeconds: number): number {
  const T = ttSeconds / (DAY_S * DAYS_PER_CENTURY);
  return (
    0.001657 * Math.sin(628.3076 * T + 6.2401) +
    0.000022 * Math.sin(575.3385 * T + 4.297) +
    0.000014 * Math.sin(1256.6152 * T + 6.1969) +
    0.000005 * Math.sin(606.9777 * T + 4.0212) +
    0.000005 * Math.sin(52.9691 * T + 0.4444) +
    0.000002 * Math.sin(21.3299 * T + 5.5431) +
    0.00001 * T * Math.sin(628.3076 * T + 4.249)
  );
}

/** Seconds of TDB past J2000.0 for a Unix UTC millisecond timestamp. Throws outside 1800–2050. */
export function tdbSecondsFromUtcMs(utcMs: number): number {
  const tt = (utcMs - J2000_CALENDAR_MS) / 1000 + ttMinusUtcSeconds(utcMs);
  return tt + tdbMinusTtSeconds(tt);
}

/** `UTC_RANGE_MS` in seconds of TDB past J2000: what the ephemeris accepts. */
export const TDB_RANGE_SECONDS = deepFreeze({
  min: tdbSecondsFromUtcMs(UTC_RANGE_MS.min),
  max: tdbSecondsFromUtcMs(UTC_RANGE_MS.max),
} as const);

/** UT1 − UTC and what it rests on. A null uncertainty means nobody has bounded it. */
export interface Ut1Offset {
  readonly seconds: number;
  readonly uncertaintySeconds: number | null;
  readonly basis: 'measured' | 'bounded' | 'historical-ut1' | 'predicted';
}

/** UT1 − UTC at 0h UTC on the days of the plan's dated events and at 0h the day after, seconds. */
const MEASURED_DUT1: readonly (readonly [dayMs: number, at0h: number, next0h: number])[] = [
  [Date.UTC(1968, 11, 24), 0.0333038, 0.032936],
  [Date.UTC(1989, 7, 25), -0.4419624, -0.4426008],
  [Date.UTC(2013, 6, 19), 0.0558734, 0.0556258],
  [Date.UTC(2015, 6, 14), 0.3105548, 0.3101196],
  [Date.UTC(2026, 2, 3), 0.0663877, 0.0656663],
  [Date.UTC(2026, 7, 12), 0.0116186, 0.0111571],
];

/**
 * UT1 − UTC. Measured on event days; on other days zero, within the 0.9 s that leap seconds keep it
 * to (15 arcseconds of Earth's rotation per second). Past the last bulletin it has no bound.
 */
export function ut1MinusUtc(utcMs: number): Ut1Offset {
  const basis = utcBasis(utcMs);
  if (basis === 'historical-ut1') return { seconds: 0, uncertaintySeconds: 0, basis };
  for (const [dayMs, at0h, next0h] of MEASURED_DUT1) {
    const fraction = (utcMs - dayMs) / DAY_MS;
    if (fraction >= 0 && fraction < 1) {
      return {
        seconds: at0h + (next0h - at0h) * fraction,
        uncertaintySeconds: 0.002,
        basis: 'measured',
      };
    }
  }
  if (basis === 'predicted') return { seconds: 0, uncertaintySeconds: null, basis };
  return { seconds: 0, uncertaintySeconds: 0.9, basis: 'bounded' };
}

/** Earth Rotation Angle in radians, [0, 2π), from UT1 (IAU 2000 Resolution B1.8). */
export function earthRotationAngleRad(utcMs: number): number {
  const ut1Days = (utcMs - J2000_CALENDAR_MS + ut1MinusUtc(utcMs).seconds * 1000) / DAY_MS;
  const turns = 0.779057273264 + 0.00273781191135448 * ut1Days + (ut1Days % 1);
  return (turns - Math.floor(turns)) * 2 * Math.PI;
}
