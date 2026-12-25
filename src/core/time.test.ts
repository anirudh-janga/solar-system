// Time scales against ERFA's dat.c, the IERS and Horizons (test/fixtures/iers-time.json).
import { describe, expect, it } from 'vitest';
import fixture from '../../test/fixtures/iers-time.json';
import {
  earthRotationAngleRad,
  LEAP_SECONDS_KNOWN_UNTIL_MS,
  tdbMinusTtSeconds,
  tdbSecondsFromUtcMs,
  ttMinusUtcSeconds,
  ut1MinusUtc,
  utcBasis,
  UTC_RANGE_MS,
} from './time';

const at = (iso: string): number => Date.parse(iso);

describe('TT − UTC', () => {
  it('uses the 1968 rate segment', () => {
    // dat.c: 4.21317 + (MJD − 39126) · 0.002592, at Apollo 8's MJD 40214, plus 32.184.
    expect(ttMinusUtcSeconds(at('1968-12-24T00:00:00Z'))).toBeCloseTo(39.217266, 6);
    // The rate carries on inside a day, and UTC stepped back 0.1 s on 1968-02-01.
    expect(ttMinusUtcSeconds(at('1968-12-24T12:00:00Z'))).toBeCloseTo(39.218562, 6);
    const before = ttMinusUtcSeconds(at('1968-02-01T00:00:00Z') - 1);
    expect(ttMinusUtcSeconds(at('1968-02-01T00:00:00Z')) - before).toBeCloseTo(-0.1, 6);
  });

  it('steps to whole seconds at 1972-01-01', () => {
    const start = at('1972-01-01T00:00:00Z');
    expect(ttMinusUtcSeconds(start - 1)).toBeCloseTo(32.184 + 9.892242, 6);
    expect(ttMinusUtcSeconds(start)).toBe(42.184);
    expect(ttMinusUtcSeconds(at('1972-07-01T00:00:00Z') - 1)).toBe(42.184);
    expect(ttMinusUtcSeconds(at('1972-07-01T00:00:00Z'))).toBe(43.184);
  });

  it('steps by one second at 2017-01-01, and not since', () => {
    const leap = at('2017-01-01T00:00:00Z');
    expect(ttMinusUtcSeconds(leap - 1)).toBeCloseTo(68.184, 9);
    expect(ttMinusUtcSeconds(leap)).toBeCloseTo(69.184, 9);
    expect(ttMinusUtcSeconds(at('2026-12-24T00:00:00Z'))).toBeCloseTo(69.184, 9);
    // One UTC millisecond spans the leap second: 1.001 s of TDB.
    expect(tdbSecondsFromUtcMs(leap) - tdbSecondsFromUtcMs(leap - 1)).toBeCloseTo(1.001, 6);
  });

  it('gives 64.184 s at J2000', () => {
    expect(ttMinusUtcSeconds(at('2000-01-01T12:00:00Z'))).toBeCloseTo(64.184, 9);
    // J2000.0 itself, 12:00 TT, is 64.184 s earlier in UTC.
    expect(tdbSecondsFromUtcMs(at('2000-01-01T11:58:55.816Z'))).toBeCloseTo(0, 3);
  });

  it('is continuous where UTC begins', () => {
    const start = at('1960-01-01T00:00:00Z');
    expect(ttMinusUtcSeconds(start) - ttMinusUtcSeconds(start - 1)).toBeCloseTo(0, 5);
  });

  it.each(fixture.tdbMinusUt)('matches Horizons on $utc', ({ utc, seconds }) => {
    const ms = at(utc);
    const tt = ttMinusUtcSeconds(ms);
    const ours = tt + tdbMinusTtSeconds((ms - Date.UTC(2000, 0, 1, 12)) / 1000 + tt);
    const historical = utcBasis(ms) === 'historical-ut1';
    expect(Math.abs(ours - seconds)).toBeLessThan(historical ? 0.7 : 0.002);
  });
});

describe('range and confidence', () => {
  it('says how each instant is known', () => {
    expect(utcBasis(at('1959-12-31'))).toBe('historical-ut1');
    expect(utcBasis(at('1960-01-01'))).toBe('rate-segment');
    expect(utcBasis(at('1972-01-01'))).toBe('leap-seconds');
    expect(utcBasis(LEAP_SECONDS_KNOWN_UNTIL_MS - 1)).toBe('leap-seconds');
    expect(utcBasis(LEAP_SECONDS_KNOWN_UNTIL_MS)).toBe('predicted');
  });

  it('holds the last leap second for a future date', () => {
    const future = at('2045-06-15T00:00:00Z');
    expect(ttMinusUtcSeconds(future)).toBeCloseTo(69.184, 9);
    expect(ut1MinusUtc(future)).toEqual({
      seconds: 0,
      uncertaintySeconds: null,
      basis: 'predicted',
    });
  });

  it('refuses instants outside 1800 to 2050', () => {
    for (const convert of [ttMinusUtcSeconds, tdbSecondsFromUtcMs, utcBasis, ut1MinusUtc]) {
      expect(() => convert(UTC_RANGE_MS.min)).not.toThrow();
      expect(() => convert(UTC_RANGE_MS.max)).not.toThrow();
      expect(() => convert(UTC_RANGE_MS.min - 1)).toThrow(RangeError);
      expect(() => convert(UTC_RANGE_MS.max + 1)).toThrow(RangeError);
      expect(() => convert(NaN)).toThrow(RangeError);
    }
  });
});

describe('TDB − TT', () => {
  it('never reaches 1.7 ms, so it moves the Moon less than 2 m', () => {
    let worst = 0;
    for (let days = -73_000; days <= 18_262; days += 7) {
      worst = Math.max(worst, Math.abs(tdbMinusTtSeconds(days * 86_400)));
    }
    expect(worst).toBeGreaterThan(0.0016);
    expect(worst).toBeLessThan(0.0017);
  });
});

describe('UT1', () => {
  it.each(fixture.dut1)('is measured on $utc', ({ utc, seconds, nextDaySeconds }) => {
    const start = ut1MinusUtc(at(utc));
    expect(start.basis).toBe('measured');
    expect(start.seconds).toBeCloseTo(seconds, 7);
    const noon = ut1MinusUtc(at(utc) + 43_200_000);
    expect(noon.seconds).toBeCloseTo((seconds + nextDaySeconds) / 2, 7);
  });

  it('is bounded by 0.9 s on other days, and exact by definition before UTC', () => {
    expect(ut1MinusUtc(at('2010-03-01'))).toEqual({
      seconds: 0,
      uncertaintySeconds: 0.9,
      basis: 'bounded',
    });
    expect(ut1MinusUtc(at('1900-03-01')).uncertaintySeconds).toBe(0);
  });

  it('turns Earth by UT1, not TT', () => {
    // IAU 2000 B1.8 at UT1 noon on 2000-01-01: 0.779057273264 of a turn, 280.4606 degrees.
    const degrees = (utcMs: number): number => (earthRotationAngleRad(utcMs) * 180) / Math.PI;
    expect(degrees(at('2000-01-01T12:00:00Z'))).toBeCloseTo(280.46062, 4);
    // One solar day turns Earth 360.98565 degrees.
    expect(degrees(at('2000-01-02T12:00:00Z')) - degrees(at('2000-01-01T12:00:00Z'))).toBeCloseTo(0.985612, 5); // prettier-ignore
    // Reading TT as UT1 would put 2026 off by 69 s, 0.29 degrees.
    const ms = at('2026-08-12T00:00:00Z');
    expect(degrees(ms + 69_184) - degrees(ms)).toBeCloseTo(0.289, 2);
  });
});
