// The catalogue against the published files (test/fixtures/body-constants.json: NAIF pck00011.tpc
// and gm_de440.tpc, JPL's satellite table and Small-Body Database) and papers
// (test/fixtures/body-literature.json).
import { describe, expect, it } from 'vitest';
import constants from '../../test/fixtures/body-constants.json';
import literature from '../../test/fixtures/body-literature.json';
import {
  BODY_IDS,
  getBody,
  isBodyId,
  semiAxesKm,
  sourceCitation,
  type BodyId,
  type PeakReflectance,
} from './bodies';
import {
  eastFromWestLongitudeDeg,
  planetodeticLatitudeDeg,
  poleDirectionJ2000,
  writePoleAndMeridianDeg,
} from './rotation';

const DEG = Math.PI / 180;
const DAY_S = 86_400;
const CENTURY_S = 36_525 * DAY_S;
const G_KM3_PER_KG_S2 = 6.6743e-20;

const kernel: Readonly<Record<string, number[]>> = constants.pck;
const gms: Readonly<Record<string, number[]>> = constants.gm;
const sbdb: Readonly<Record<string, Readonly<Record<string, { value: string }>>>> = constants.sbdb;
/** Small-Body Database designations. */
const SBDB_KEY: Partial<Record<BodyId, string>> = {
  ceres: '1', pallas: '2', vesta: '4', hygiea: '10', bennu: '101955', ryugu: '162173', '67p': '67P',
  eris: '136199', haumea: '136108', makemake: '136472', sedna: '90377', arrokoth: '486958',
}; // prettier-ignore

interface Published {
  readonly diametersKm?: readonly number[];
  readonly poleRaDecDeg?: readonly number[];
  readonly poleEclipticLonLatDeg?: readonly number[];
  readonly massKg?: number;
  readonly periodHours?: number;
  readonly geometricAlbedo?: number;
}
const papers: Partial<Record<string, Published>> = {
  hygiea: literature.hygiea,
  '67p': literature['67p'],
  arrokoth: literature.arrokoth,
  eris: literature.eris,
  haumea: literature.haumea,
  makemake: literature.makemake,
  sedna: literature.sedna,
};

const sbdbNumbers = (id: BodyId, field: string): number[] | undefined =>
  sbdb[SBDB_KEY[id] ?? '']?.[field]?.value.split(/\s*[x/]\s*/).map(Number);

/** The kernel's own pole and W at a TDB instant, evaluated from its arrays as SPICE does. */
function kernelAngles(naifId: number, tdbSeconds: number): [number, number, number] | null {
  const at = (name: string): number[] => kernel[`BODY${naifId}_${name}`] ?? [];
  if (at('POLE_RA').length === 0) return null;
  const T = tdbSeconds / CENTURY_S;
  const d = tdbSeconds / DAY_S;
  const poly = (c: number[], x: number): number => c.reduce((sum, k, i) => sum + k * x ** i, 0);
  const system = Math.floor(naifId / 100);
  const angles = kernel[`BODY${system}_NUT_PREC_ANGLES`] ?? [];
  const stride = (kernel[`BODY${system}_MAX_PHASE_DEGREE`]?.[0] ?? 1) + 1;
  const series = (name: string, f: (x: number) => number): number =>
    at(name).reduce(
      (sum, k, i) => sum + k * f(poly(angles.slice(i * stride, (i + 1) * stride), T) * DEG),
      0,
    );
  return [
    poly(at('POLE_RA'), T) + series('NUT_PREC_RA', Math.sin),
    poly(at('POLE_DEC'), T) + series('NUT_PREC_DEC', Math.cos),
    poly(at('PM'), d) + series('NUT_PREC_PM', Math.sin),
  ];
}

const EXPECTED_IDS = [
  'sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'phobos', 'deimos', 'jupiter', 'io', 'europa',
  'ganymede', 'callisto', 'saturn', 'mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'titan',
  'hyperion', 'iapetus', 'uranus', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon', 'neptune',
  'triton', 'pluto', 'charon', 'ceres', 'pallas', 'vesta', 'hygiea', 'bennu', 'ryugu', '67p',
  'arrokoth', 'eris', 'haumea', 'makemake', 'sedna',
]; // prettier-ignore

describe('body catalogue', () => {
  it('lists every body once, parents first', () => {
    expect([...BODY_IDS]).toEqual(EXPECTED_IDS);
    expect(new Set(BODY_IDS.map((id) => getBody(id).naifId)).size).toBe(BODY_IDS.length);
    const seen = new Set<BodyId>();
    for (const id of BODY_IDS) {
      const { parent } = getBody(id);
      // Parents first also rules out cycles.
      if (id === 'sun') expect(parent).toBeNull();
      else expect(seen.has(parent!), `${id}'s parent`).toBe(true);
      seen.add(id);
    }
    expect(isBodyId('moon')).toBe(true);
    expect(isBodyId('constructor')).toBe(false);
  });

  it.each(BODY_IDS)('%s has the published parent', (id) => {
    const { kind, parent, naifId } = getBody(id);
    if (kind === 'star') return expect(parent).toBeNull();
    const planet = (constants.satelliteParents as Record<string, string>)[naifId];
    expect(kind === 'satellite').toBe(planet !== undefined);
    expect(parent).toBe(planet?.toLowerCase() ?? 'sun');
  });

  it.each(BODY_IDS)('%s has the published semi-axes', (id) => {
    const { naifId, sources, shape } = getBody(id);
    const axes = semiAxesKm(id);
    const halved = (full: readonly number[] | undefined): number[] => {
      const [a = NaN, b = NaN, c] = full ?? [];
      return (c === undefined ? [a, a, b] : [a, b, c]).map((x) => x / 2);
    };
    // Kernels give radii. Papers and the Small-Body Database give full axes.
    const published =
      sources.shape === 'pck'
        ? kernel[`BODY${naifId}_RADII`]
        : halved(sources.shape === 'sbdb' ? sbdbNumbers(id, 'extent') : papers[id]?.diametersKm);
    expect(published).toBeDefined();
    axes.forEach((axis, i) => expect(axis).toBeCloseTo(published![i]!, 6));
    // The kind says what the numbers say, and no axis outgrows the one before it.
    expect(axes[0]).toBeGreaterThanOrEqual(axes[1]);
    expect(axes[1]).toBeGreaterThanOrEqual(axes[2]);
    expect(shape.kind).toBe(axes[0] !== axes[1] ? 'triaxial' : axes[1] !== axes[2] ? 'oblate' : 'sphere'); // prettier-ignore
  });

  it.each(BODY_IDS)('%s has the published pole and rotation', (id) => {
    const { naifId, spin, sources } = getBody(id);
    if (spin.kind === 'iau') {
      expect(sources.spin).toBe('pck');
      const ours = new Float64Array(3);
      for (const T of [-2, -0.31, 0, 0.27, 0.5]) {
        const expected = kernelAngles(naifId, T * CENTURY_S)!;
        expect(writePoleAndMeridianDeg(id, T * CENTURY_S, ours, 0)).toBe(true);
        expect(ours[0]).toBeCloseTo(expected[0], 9);
        expect(ours[1]).toBeCloseTo(expected[1], 9);
        expect(ours[2]).toBeCloseTo(expected[2], 6);
      }
      return;
    }
    expect(kernelAngles(naifId, 0)).toBeNull();
    const paper = papers[id];
    const pole = paper?.poleRaDecDeg ?? sbdbNumbers(id, 'pole');
    const ecliptic = paper?.poleEclipticLonLatDeg;
    if (ecliptic !== undefined) {
      const [lon = NaN, lat = NaN] = ecliptic.map((x) => x * DEG);
      const eps = 23.4392911 * DEG;
      const y = Math.cos(lat) * Math.sin(lon);
      const direction = [
        Math.cos(lat) * Math.cos(lon),
        y * Math.cos(eps) - Math.sin(lat) * Math.sin(eps),
        y * Math.sin(eps) + Math.sin(lat) * Math.cos(eps),
      ];
      poleDirectionJ2000(id, 0)!.forEach((x, i) => expect(x).toBeCloseTo(direction[i]!, 2));
    } else if (pole === undefined) {
      expect(spin.poleRaDecDeg).toBeNull();
      expect(poleDirectionJ2000(id, 0)).toBeNull();
      expect(writePoleAndMeridianDeg(id, 0, new Float64Array(3), 0)).toBe(false);
    } else {
      expect(spin.poleRaDecDeg).toEqual(pole);
    }
    const period = paper?.periodHours ?? sbdbNumbers(id, 'rot_per')?.[0];
    expect(spin.periodHours).toBe(period ?? null);
  });

  it.each(BODY_IDS)('%s has the published GM', (id) => {
    const { naifId, gmKm3PerS2, sources } = getBody(id);
    if (sources.gm === null) return expect(gmKm3PerS2).toBeNull();
    const mass = papers[id]?.massKg;
    const published =
      gms[`BODY${naifId}_GM`]?.[0] ??
      (mass === undefined ? sbdbNumbers(id, 'GM')?.[0] : mass * G_KM3_PER_KG_S2);
    expect(gmKm3PerS2! / published!).toBeCloseTo(1, 4);
  });

  it.each(BODY_IDS)('%s has the published albedo, with its band and phase', (id) => {
    const { geometricAlbedo, sources } = getBody(id);
    if (id === 'sun') return expect(geometricAlbedo).toBeNull();
    const nssdc: Partial<Record<string, number | number[] | string>> = literature.nssdcAlbedos;
    const saturn: Partial<Record<string, number | string>> = literature.saturnSatelliteAlbedos;
    const published =
      sources.albedo === 'nssdc'
        ? nssdc[id]
        : sources.albedo === 'verbiscer2007'
          ? saturn[id]
          : (papers[id]?.geometricAlbedo ?? sbdbNumbers(id, 'albedo')?.[0]);
    expect(geometricAlbedo?.value).toEqual(published);
    expect(geometricAlbedo?.phaseDeg).toBe(0);
    expect(geometricAlbedo?.band).toMatch(/^V/);
  });

  it('cites a source for every value it gives and none for the rest', () => {
    for (const id of BODY_IDS) {
      const { sources, gmKm3PerS2, spin, geometricAlbedo } = getBody(id);
      const spinKnown =
        spin.kind === 'iau' || spin.poleRaDecDeg !== null || spin.periodHours !== null;
      expect(sources.gm !== null).toBe(gmKm3PerS2 !== null);
      expect(sources.spin !== null).toBe(spinKnown);
      expect(sources.albedo !== null).toBe(geometricAlbedo !== null);
      expect(sourceCitation(sources.shape)).not.toBe('');
    }
  });
});

describe('peak reflectance', () => {
  /** Disc average of I/F = centre · μ^(2k − 1) at zero phase, over 2000 equal-area rings. */
  function discMean({ limbExponent: k }: PeakReflectance, centre: number): number {
    const rings = 2000;
    let sum = 0;
    for (let i = 0; i < rings; i++) sum += (1 - (i + 0.5) / rings) ** (k - 0.5);
    return (centre * sum) / rings;
  }

  it.each(BODY_IDS.filter((id) => id !== 'sun'))("%s's disc integrates to its albedo", (id) => {
    const { peakReflectance: peak, geometricAlbedo } = getBody(id);
    const { value } = geometricAlbedo!;
    const p = typeof value === 'number' ? value : value[1];
    expect(discMean(peak!, peak!.iOverF / peak!.brightestTerrain)).toBeCloseTo(p, 3);
    expect(peak!.iOverF).toBeGreaterThanOrEqual(p);
    expect(peak!.basis).toBe('modelled');
  });

  it('is 1.5 times the albedo for a Lambert disc', () => {
    const { peakReflectance: peak } = getBody('venus');
    expect(peak!.limbExponent).toBe(1);
    expect(peak!.iOverF).toBeCloseTo(0.689 * 1.5 * 1.1, 10);
  });
});

describe('conventions', () => {
  it('stores radii, not diameters', () => {
    expect(semiAxesKm('earth')[0]).toBeCloseTo(6378.1366, 4);
    expect(semiAxesKm('hyperion').map((x) => 2 * x)).toEqual([360.2, 266, 205.4]);
  });

  it('counts longitude eastward', () => {
    expect(eastFromWestLongitudeDeg(308.8)).toBeCloseTo(51.2, 10);
    expect(eastFromWestLongitudeDeg(0)).toBe(0);
    // W grows as a prograde body turns, and shrinks on Venus and Uranus.
    const turn = (id: BodyId): number => {
      const { spin } = getBody(id);
      return spin.kind === 'iau' ? Math.sign(spin.primeMeridianDeg[1]) : NaN;
    };
    expect(['earth', 'saturn', 'venus', 'uranus'].map((id) => turn(id as BodyId))).toEqual([1, 1, -1, -1]); // prettier-ignore
  });

  it('converts planetocentric to planetodetic latitude', () => {
    expect(planetodeticLatitudeDeg('moon', 30)).toBeCloseTo(30, 10);
    expect(planetodeticLatitudeDeg('saturn', 90)).toBeCloseTo(90, 10);
    // Saturn, tan(detic) = (60268 / 54364)² tan(45°) = 1.2290
    expect(planetodeticLatitudeDeg('saturn', 45)).toBeCloseTo(50.8657, 3);
  });
});
