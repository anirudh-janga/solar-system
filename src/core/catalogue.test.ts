import { describe, expect, it } from 'vitest';
import { BODY_IDS, getBody, type BodyDescriptor } from './bodies';
import { buildCatalogue } from './catalogue';
import { DEIMOS_RADII_KM, FIXED_EPOCH_UTC, MARS_BODY, MOON_BODY } from './ephemeris';
import {
  eastFromWestLongitudeDeg,
  planetodeticLatitudeDeg,
  poleDirectionJ2000,
  subSolarLatitudeDeg,
  writePoleAndMeridianDeg,
} from './rotation';
import { MINOR_SLICE, PLANETARY_SLICE, SATELLITE_SLICE } from './stateLayout';
import { TDB_RANGE_SECONDS, UTC_RANGE_MS } from './time';

const sun = getBody('sun');
const mars = getBody('mars');
/** Builds the Sun and Mars, with Mars changed. */
const withMars = (change: Partial<BodyDescriptor>) => () =>
  buildCatalogue([sun, { ...mars, ...change }]);

describe('buildCatalogue', () => {
  it('accepts a valid pair and values on the limits', () => {
    expect(withMars({})).not.toThrow();
    expect(withMars({ shape: { kind: 'oblate', equatorialKm: 5, polarKm: 5 } })).not.toThrow();
    expect(
      withMars({ spin: { kind: 'partial', poleRaDecDeg: [360, -90], periodHours: null } }),
    ).not.toThrow();
  });

  it('rejects a broken hierarchy', () => {
    expect(() => buildCatalogue([sun, sun])).toThrow(/duplicate body "sun"/);
    expect(() => buildCatalogue([mars, sun])).toThrow(/before its parent/);
    expect(withMars({ parent: null })).toThrow(/a star has no parent/);
    expect(withMars({ naifId: sun.naifId })).toThrow(/repeats NAIF id/);
  });

  it.each<[string, Partial<BodyDescriptor>, RegExp]>([
    ['zero radius', { shape: { kind: 'sphere', radiusKm: 0 } }, /mars radiusKm/],
    [
      'polar axis longer than the equator',
      { shape: { kind: 'oblate', equatorialKm: 5, polarKm: 5.1 } },
      /mars equatorialKm/,
    ],
    ['NaN axis', { shape: { kind: 'triaxial', semiAxesKm: [3, NaN, 1] } }, /mars semiAxesKm/],
    ['negative mass', { gmKm3PerS2: -1 }, /mars gmKm3PerS2/],
    [
      'pole past 90°',
      { spin: { kind: 'partial', poleRaDecDeg: [0, 90.1], periodHours: null } },
      /mars pole declination/,
    ],
    [
      'zero period',
      { spin: { kind: 'partial', poleRaDecDeg: null, periodHours: 0 } },
      /mars periodHours/,
    ],
    [
      'albedo faces in the wrong order',
      { geometricAlbedo: { value: [0.5, 0.1], uncertainty: null, band: 'V', phaseDeg: 0 } },
      /mars geometricAlbedo/,
    ],
  ])('rejects %s', (_name, change, message) => {
    expect(withMars(change)).toThrow(message);
  });

  it('rejects NaN deep in a rotation model', () => {
    const spin = {
      kind: 'iau',
      raDeg: [0, 0],
      decDeg: [0, 0],
      primeMeridianDeg: [0, 0, 0],
      terms: [[0, 0, 0, 0, NaN, 0]],
    } as const;
    expect(withMars({ spin })).toThrow(/mars rotation model/);
  });
});

describe('shared data cannot be changed', () => {
  it('freezes every descriptor, nested data included', () => {
    for (const id of BODY_IDS) {
      const body = getBody(id);
      expect([body, body.shape, body.spin, body.sources].every(Object.isFrozen), id).toBe(true);
    }
    expect(() => Object.assign(getBody('moon').shape, { radiusKm: 1 })).toThrow(TypeError);
  });

  it('freezes constants, ranges and slices', () => {
    const tables = [
      BODY_IDS, MOON_BODY.radiiKm, MARS_BODY, DEIMOS_RADII_KM, FIXED_EPOCH_UTC, UTC_RANGE_MS,
      TDB_RANGE_SECONDS, PLANETARY_SLICE.ids, SATELLITE_SLICE.ids, MINOR_SLICE,
    ]; // prettier-ignore
    expect(tables.map(Object.isFrozen)).toEqual(tables.map(() => true));
  });
});

describe('rotation functions reject bad input', () => {
  it('times and buffers', () => {
    const out = new Float64Array(4);
    expect(writePoleAndMeridianDeg('mars', 0, out, 1)).toBe(true);
    expect(() => writePoleAndMeridianDeg('mars', 0, out, 2)).toThrow(/do not fit/);
    expect(() => writePoleAndMeridianDeg('mars', 0, out, -1)).toThrow(/do not fit/);
    expect(() => writePoleAndMeridianDeg('mars', NaN, out, 0)).toThrow(/tdbSeconds/);
    expect(() => poleDirectionJ2000('mars', Infinity)).toThrow(/tdbSeconds/);
  });

  it('positions, latitudes and longitudes', () => {
    expect(() => subSolarLatitudeDeg('mars', 0, [0, 0, 0])).toThrow(/heliocentricKm/);
    expect(() => subSolarLatitudeDeg('titan', 0, [NaN, NaN, NaN])).toThrow(/heliocentricKm/);
    expect(() => planetodeticLatitudeDeg('saturn', 90.1)).toThrow(/planetocentricDeg/);
    expect(() => planetodeticLatitudeDeg('haumea', 45)).toThrow(/not a circle/);
    expect(() => eastFromWestLongitudeDeg(NaN)).toThrow(/westDeg/);
  });
});
