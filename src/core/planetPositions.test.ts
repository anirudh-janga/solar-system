// The planets against JPL Horizons (test/fixtures/horizons-planets.json, geometric vectors).
import { describe, expect, it } from 'vitest';
import horizons from '../../test/fixtures/horizons-planets.json';
import {
  EARTH_BODY,
  MOON_BODY,
  MOON_MASS_FRACTION,
  moonGeocentricJ2000Km,
  planetHeliocentricJ2000Km,
  solveKepler,
  writeHeliocentricPositionsKm,
  type HeliocentricId,
} from './ephemeris';
import { getBody } from './bodies';
import { AU_KM } from './photometry';
import { planetodeticLatitudeDeg, subSolarLatitudeDeg } from './rotation';
import { TDB_RANGE_SECONDS, tdbSecondsFromUtcMs } from './time';

const DEG = Math.PI / 180;
const OBLIQUITY = 23.4392911 * DEG;
const LIGHT_SECONDS_PER_AU = 499.004784;
/** Longitude and latitude in arcseconds, distance in thousands of km. */
type Errors = readonly [longitude: number, latitude: number, distance: number];

/**
 * The errors allowed: 1.2 × the larger of JPL's nominal error and the worst of 119 epochs, one every
 * 1000 days from 1800 to 2049 and 28 more. Frozen before the held-out dates were fetched.
 *
 * JPL's errors are nominal, not maxima. In longitude Mars reaches 100" (nominal 40"), in a smooth
 * peak at its perihelion of 2005; Uranus 120" (50") and Neptune 60" (10"). Neptune's excess, like
 * Pluto's 58", is the Sun's own motion about the solar system's barycentre, which a fixed ellipse
 * cannot follow: against vectors from the barycentre the same elements are within 11" and 7" on
 * the dates tried.
 */
const ENVELOPES: Readonly<Record<keyof typeof horizons.heliocentricEclipticKm, Errors>> = {
  mercury: [26, 2.9, 1.6],
  venus: [31, 1.7, 7.3],
  earthMoonBarycentre: [25, 9.6, 8.9],
  earth: [25, 9.6, 8.9],
  mars: [121, 2.4, 42],
  jupiter: [575, 12, 740],
  saturn: [890, 36, 3210],
  uranus: [145, 4.5, 2670],
  neptune: [72, 2, 1830],
  plutoBarycentre: [70, 18.5, 1855],
};

const tdbOf = (date: string): number => (Date.parse(date) - Date.UTC(2000, 0, 1, 12)) / 1000;

function position(id: HeliocentricId, tdbSeconds: number): Float64Array {
  const out = new Float64Array(3);
  writeHeliocentricPositionsKm([id], tdbSeconds, out);
  return out;
}

/** Ecliptic longitude and latitude in degrees and distance in km. */
function spherical([x = 0, y = 0, z = 0]: ArrayLike<number> & Iterable<number>) {
  const r = Math.hypot(x, y, z);
  return { lon: Math.atan2(y, x) / DEG, lat: Math.asin(z / r) / DEG, r };
}

function toEcliptic([x = 0, y = 0, z = 0]: ArrayLike<number> & Iterable<number>): number[] {
  const c = Math.cos(OBLIQUITY);
  const s = Math.sin(OBLIQUITY);
  return [x, y * c + z * s, z * c - y * s];
}

const wrapDeg = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

function errorAt(id: HeliocentricId, tdbSeconds: number, truthEclipticKm: number[]): Errors {
  const ours = spherical(toEcliptic(position(id, tdbSeconds)));
  const truth = spherical(truthEclipticKm);
  return [
    wrapDeg(ours.lon - truth.lon) * 3600,
    (ours.lat - truth.lat) * 3600,
    (ours.r - truth.r) / 1000,
  ];
}

const datedErrors = (id: keyof typeof ENVELOPES, holdout: boolean): Errors[] =>
  horizons.dates.flatMap(({ tdb, holdout: held }, i) =>
    held === holdout ? [errorAt(id, tdbOf(tdb), horizons.heliocentricEclipticKm[id][i] ?? [])] : [],
  );

function surveyErrors(id: keyof typeof ENVELOPES): Errors[] {
  const { firstTdb, stepDays, count, heliocentricEclipticKm } = horizons.survey;
  return Array.from({ length: count }, (_, i) =>
    errorAt(
      id,
      tdbOf(firstTdb) + i * stepDays * 86_400,
      heliocentricEclipticKm[id].slice(i * 3, i * 3 + 3),
    ),
  );
}

describe('heliocentric positions against Horizons', () => {
  it('wraps longitude differences', () => {
    expect(wrapDeg(179.9 - -179.9)).toBeCloseTo(-0.2, 9);
    expect(wrapDeg(-359)).toBeCloseTo(1, 9);
  });

  it.each(Object.keys(ENVELOPES) as (keyof typeof ENVELOPES)[])(
    '%s stays in its envelope on every date, held-out ones included',
    (id) => {
      const sets = {
        survey: surveyErrors(id),
        review: datedErrors(id, false),
        holdout: datedErrors(id, true),
      };
      expect(Object.values(sets).map((s) => s.length)).toEqual([91, 28, 12]);
      for (const [name, errors] of Object.entries(sets)) {
        for (const axis of [0, 1, 2] as const) {
          const worst = Math.max(...errors.map((e) => Math.abs(e[axis])));
          expect(worst, `${name}, axis ${axis}`).toBeLessThan(ENVELOPES[id][axis]);
        }
      }
    },
  );

  it('places Pluto within 0.25 degrees', () => {
    const all = [
      ...surveyErrors('plutoBarycentre'),
      ...datedErrors('plutoBarycentre', false),
      ...datedErrors('plutoBarycentre', true),
    ];
    expect(Math.max(...all.map((e) => Math.abs(e[0])))).toBeLessThan(0.25 * 3600);
  });

  it('matches the Moon to 0.1 degrees and 0.2% of its distance', () => {
    horizons.dates.forEach(({ tdb }, i) => {
      const ours = spherical(toEcliptic(moonGeocentricJ2000Km(tdbOf(tdb))));
      const truth = spherical(horizons.moonFromEarthEclipticKm[i]!);
      expect(Math.abs(wrapDeg(ours.lon - truth.lon))).toBeLessThan(0.1);
      expect(Math.abs(ours.lat - truth.lat)).toBeLessThan(0.05);
      expect(Math.abs(ours.r / truth.r - 1)).toBeLessThan(0.002);
    });
  });
});

describe('barycentres', () => {
  const t = tdbOf('2026-12-24');

  it('recovers the Earth-Moon barycentre from Earth and the Moon by mass', () => {
    const earth = position('earth', t);
    const moon = position('moon', t);
    const barycentre = position('earthMoonBarycentre', t);
    const geocentric = moonGeocentricJ2000Km(t);
    const earthGm = getBody('earth').gmKm3PerS2!;
    const moonGm = getBody('moon').gmKm3PerS2!;
    for (const axis of [0, 1, 2]) {
      const mean = (earth[axis]! * earthGm + moon[axis]! * moonGm) / (earthGm + moonGm);
      expect(mean).toBeCloseTo(barycentre[axis]!, 4);
      expect(moon[axis]! - earth[axis]!).toBeCloseTo(geocentric[axis]!, 4);
    }
    // The barycentre is inside Earth, about 4,700 km from its centre.
    const offset = MOON_MASS_FRACTION * Math.hypot(...geocentric);
    expect(offset).toBeGreaterThan(4300);
    expect(offset).toBeLessThan(EARTH_BODY.radiiKm[2]);
    expect(MOON_BODY.gmKm3PerS2).toBeCloseTo(moonGm, 8);
  });

  it("puts Horizons' own Earth, Moon and barycentre in the same proportion", () => {
    horizons.dates.forEach((_, i) => {
      const earth = horizons.heliocentricEclipticKm.earth[i]!;
      const barycentre = horizons.heliocentricEclipticKm.earthMoonBarycentre[i]!;
      const moon = horizons.moonFromEarthEclipticKm[i]!;
      for (const axis of [0, 1, 2]) {
        const expected = MOON_MASS_FRACTION * moon[axis]!;
        expect(Math.abs(barycentre[axis]! - earth[axis]! - expected)).toBeLessThan(0.1);
      }
    });
  });

  it("keeps Pluto apart from its system's barycentre", () => {
    const pluto = getBody('pluto');
    const charon = getBody('charon');
    horizons.dates.forEach((_, i) => {
      const plutoKm = Math.hypot(...horizons.plutoFromBarycentreEclipticKm[i]!);
      const charonKm = Math.hypot(...horizons.charonFromBarycentreEclipticKm[i]!);
      expect(plutoKm).toBeGreaterThan(semiMajor(pluto.shape));
      expect(plutoKm / charonKm).toBeCloseTo(charon.gmKm3PerS2! / pluto.gmKm3PerS2!, 2);
    });
  });

  it("keeps the old wrapper's Earth at the barycentre", () => {
    expect(planetHeliocentricJ2000Km('earth', t)).toEqual([...position('earthMoonBarycentre', t)]);
  });
});

function semiMajor(shape: ReturnType<typeof getBody>['shape']): number {
  return shape.kind === 'sphere' ? shape.radiusKm : NaN;
}

describe('Table 1', () => {
  // JPL's rows for Jupiter, and the published recipe written out again with bisection for Kepler's
  // equation. The b, c, s and f terms of Table 2a would move Jupiter by up to 0.4 degrees.
  it('is evaluated without the Table 2a terms', () => {
    for (const T of [-1.9, -1, 0, 0.25, 0.49]) {
      const a = (5.202887 - 0.00011607 * T) * AU_KM;
      const e = 0.04838624 - 0.00013253 * T;
      const inc = (1.30439695 - 0.00183714 * T) * DEG;
      const L = 34.39644051 + 3034.74612775 * T;
      const peri = 14.72847983 + 0.21252668 * T;
      const node = 100.47390909 + 0.20469106 * T;
      const M = wrapDeg(L - peri) * DEG;
      let low = -4;
      let high = 4;
      for (let i = 0; i < 80; i++) {
        const mid = (low + high) / 2;
        if (mid - e * Math.sin(mid) < M) low = mid;
        else high = mid;
      }
      const nu = 2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(low / 2));
      const r = a * (1 - e * Math.cos(low));
      const u = nu + (peri - node) * DEG;
      const O = node * DEG;
      const expected = [
        r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(inc)),
        r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(inc)),
        r * Math.sin(u) * Math.sin(inc),
      ];
      const ours = toEcliptic(position('jupiter', T * 36525 * 86400));
      ours.forEach((x, axis) => expect(Math.abs(x - expected[axis]!)).toBeLessThan(1));
    }
  });

  it("solves Kepler's equation", () => {
    for (const e of [0, 0.0068, 0.2056, 0.2488, 0.9]) {
      for (let M = -3.1; M <= 3.1; M += 0.31) {
        const E = solveKepler(M, e);
        expect(Math.abs(E - e * Math.sin(E) - M)).toBeLessThan(1e-13);
      }
    }
    expect(solveKepler(1.234, 0)).toBe(1.234);
  });

  it('refuses instants outside 1800 to 2050 and short buffers', () => {
    const out = new Float64Array(3);
    const write = (t: number) => () => writeHeliocentricPositionsKm(['mars'], t, out);
    expect(write(TDB_RANGE_SECONDS.min)).not.toThrow();
    expect(write(TDB_RANGE_SECONDS.max)).not.toThrow();
    expect(write(TDB_RANGE_SECONDS.min - 1)).toThrow(RangeError);
    expect(write(TDB_RANGE_SECONDS.max + 1)).toThrow(RangeError);
    expect(write(NaN)).toThrow(RangeError);
    expect(() => writeHeliocentricPositionsKm(['mars', 'venus'], 0, out)).toThrow(RangeError);
  });
});

describe('sub-solar latitude', () => {
  it.each(horizons.subSolar)('$id on $utc is within 0.2 degrees of Horizons', (c) => {
    const id = c.id as 'saturn' | 'uranus';
    // Horizons shows the planet as seen from Earth: as it was one light time earlier.
    const t = tdbSecondsFromUtcMs(Date.parse(c.utc)) - c.earthRangeAu * LIGHT_SECONDS_PER_AU;
    const km = position(id, t);
    const latitude = planetodeticLatitudeDeg(
      id,
      subSolarLatitudeDeg(id, t, [km[0]!, km[1]!, km[2]!])!,
    );
    expect(Math.abs(latitude - c.planetodeticLatDeg)).toBeLessThan(0.2);

    // Distance from the Sun, and not from the observer, sets the light a planet gets.
    const earth = position('earth', tdbSecondsFromUtcMs(Date.parse(c.utc)));
    const fromEarth = Math.hypot(...km.map((x, axis) => x - earth[axis]!)) / AU_KM;
    expect(Math.abs(Math.hypot(...km) / AU_KM - c.sunRangeAu)).toBeLessThan(0.025);
    expect(Math.abs(fromEarth - c.earthRangeAu)).toBeLessThan(0.05);
  });
});
