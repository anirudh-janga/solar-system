// The body catalogue: size, mass, spin, place in the hierarchy and brightness of every world the
// app shows. Pure TypeScript.
//
// Lengths are semi-axes (radii, never diameters) in km. Poles are north poles in J2000 equatorial
// coordinates. Longitudes grow eastward, so the prime meridian angle W grows for prograde rotation
// and shrinks for Venus and Uranus. A null means no source supports a value, not zero.
//
// Values are transcribed from SOURCES and checked by bodies.test.ts against
// test/fixtures/body-constants.json (the published files) and body-literature.json (papers).

import { buildCatalogue } from './catalogue';
import { deepFreeze } from './immutable';

const SOURCES = {
  pck: 'NAIF pck00011.tpc (IAU 2015 report, Archinal et al. 2018)',
  gm: 'NAIF gm_de440.tpc',
  sbdb: 'JPL Small-Body Database physical parameters, read 2026-12-24, with its own references',
  nssdc: 'NASA NSSDC planetary fact sheets, read 2026-12-24',
  verbiscer2007: 'Verbiscer et al. 2007, Science 315, 815, as quoted by Wikipedia',
  vernazza2021: 'Vernazza et al. 2021, A&A 654, A56, as quoted by Wikipedia',
  esa2015: 'ESA Rosetta comet vital statistics, 2015, as quoted by Wikipedia',
  porter2024: 'Porter et al. 2024, New Horizons shape model (PDS), as quoted by Wikipedia',
  hofgartner2021: 'Hofgartner et al. 2021, Icarus 356, 113723, as quoted by Wikipedia',
  sicardy2011: 'Sicardy et al. 2011, Nature 478, 493',
  holler2021: 'Holler et al. 2021, arXiv:2009.13733: 1.6466e22 kg, times G = 6.6743e-20',
  szakats2022: 'Szakáts et al. 2022, as quoted by Wikipedia',
  ortiz2017: 'Ortiz et al. 2017, Nature 550, 219',
  proudfoot2024: 'Proudfoot et al. 2024, as quoted by Wikipedia: 3.952e21 kg, times G',
  brown2013: 'Brown 2013, ApJ Letters 767, L7',
  pal2012: 'Pál et al. 2012, arXiv:1204.0899',
} as const;
export type SourceId = keyof typeof SOURCES;
/** The citation behind a descriptor's `sources` entry. */
export const sourceCitation = (id: SourceId): string => SOURCES[id];

export type BodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'phobos'
  | 'deimos'
  | 'jupiter'
  | 'io'
  | 'europa'
  | 'ganymede'
  | 'callisto'
  | 'saturn'
  | 'mimas'
  | 'enceladus'
  | 'tethys'
  | 'dione'
  | 'rhea'
  | 'titan'
  | 'hyperion'
  | 'iapetus'
  | 'uranus'
  | 'miranda'
  | 'ariel'
  | 'umbriel'
  | 'titania'
  | 'oberon'
  | 'neptune'
  | 'triton'
  | 'pluto'
  | 'charon'
  | 'ceres'
  | 'pallas'
  | 'vesta'
  | 'hygiea'
  | 'bennu'
  | 'ryugu'
  | '67p'
  | 'arrokoth'
  | 'eris'
  | 'haumea'
  | 'makemake'
  | 'sedna';

export type BodyKind =
  'star' | 'planet' | 'dwarfPlanet' | 'satellite' | 'asteroid' | 'comet' | 'transNeptunian';

/** 'thin' is Mars down to Triton; an 'exosphere' is collisionless and has no visible limb. */
export type Atmosphere = 'none' | 'exosphere' | 'thin' | 'thick' | 'gaseous';

type Vec3 = readonly [number, number, number];

export type BodyShape =
  | { readonly kind: 'sphere'; readonly radiusKm: number }
  | { readonly kind: 'oblate'; readonly equatorialKm: number; readonly polarKm: number }
  | { readonly kind: 'triaxial'; readonly semiAxesKm: Vec3 };

/**
 * One periodic term of the IAU model, degrees. Its angle is phase + rate·T + acceleration·T², T in
 * Julian centuries of TDB; the sine moves right ascension and W, the cosine declination.
 */
export type SpinTerm = readonly [
  phase: number,
  ratePerCentury: number,
  accelerationPerCentury2: number,
  raAmplitude: number,
  decAmplitude: number,
  primeMeridianAmplitude: number,
];

/** An IAU rotation model: polynomials in T (pole, per century) and in days (W), plus terms. */
export interface IauSpin {
  readonly kind: 'iau';
  readonly raDeg: readonly [atJ2000: number, perCentury: number];
  readonly decDeg: readonly [atJ2000: number, perCentury: number];
  readonly primeMeridianDeg: readonly [atJ2000: number, perDay: number, perDay2: number];
  readonly terms: readonly SpinTerm[];
}

/** What is known of the rotation where no prime meridian is agreed. */
export interface PartialSpin {
  readonly kind: 'partial';
  readonly poleRaDecDeg: readonly [number, number] | null;
  readonly periodHours: number | null;
}

export interface GeometricAlbedo {
  /** At zero phase, for the whole disc; a body with two unlike faces gives [darkest, brightest]. */
  readonly value: number | readonly [darkest: number, brightest: number];
  readonly uncertainty: number | null;
  readonly band: string;
  readonly phaseDeg: 0;
}

/**
 * The brightest I/F expected anywhere on the disc: a model for exposure, not a measurement. At
 * zero phase the disc is taken as I/F = A·μ^(2k − 1) (Minnaert), whose disc average is the
 * geometric albedo, so A = p·(2k + 1)/2: p itself for a flat, Moon-like disc (k = 0.5) and 1.5p for
 * a Lambert sphere (k = 1). A is then multiplied by how much brighter than average the brightest
 * terrain is. Both factors are our estimates.
 */
export interface PeakReflectance {
  readonly basis: 'modelled';
  readonly iOverF: number;
  readonly limbExponent: number;
  readonly brightestTerrain: number;
}

export interface BodyDescriptor {
  readonly id: BodyId;
  readonly name: string;
  readonly naifId: number;
  readonly kind: BodyKind;
  /** What it orbits; null for the Sun only. */
  readonly parent: BodyId | null;
  readonly shape: BodyShape;
  readonly gmKm3PerS2: number | null;
  readonly spin: IauSpin | PartialSpin;
  /** Keeps one face to its parent (for Pluto and Eris, to its moon); null if unknown. */
  readonly synchronous: boolean | null;
  readonly rings: boolean | null;
  readonly atmosphere: Atmosphere | null;
  readonly geometricAlbedo: GeometricAlbedo | null;
  readonly peakReflectance: PeakReflectance | null;
  readonly sources: {
    readonly shape: SourceId;
    readonly gm: SourceId | null;
    readonly spin: SourceId | null;
    readonly albedo: SourceId | null;
  };
  readonly note?: string;
}

const sphere = (radiusKm: number): BodyShape => ({ kind: 'sphere', radiusKm });
const oblate = (equatorialKm: number, polarKm: number): BodyShape => ({
  kind: 'oblate',
  equatorialKm,
  polarKm,
});
const triaxial = (a: number, b: number, c: number): BodyShape => ({
  kind: 'triaxial',
  semiAxesKm: [a, b, c],
});
const iau = (model: Omit<IauSpin, 'kind'>): IauSpin => ({ kind: 'iau', ...model });
const partialSpin = (
  poleRaDecDeg: PartialSpin['poleRaDecDeg'],
  periodHours: number | null,
): PartialSpin => ({ kind: 'partial', poleRaDecDeg, periodHours });
const albedo = (
  value: GeometricAlbedo['value'],
  uncertainty: number | null = null,
  band = 'V',
): GeometricAlbedo => ({ value, uncertainty, band, phaseDeg: 0 });

const brightestFace = ({ value }: GeometricAlbedo): number =>
  typeof value === 'number' ? value : value[1];

type BodyInput = Omit<BodyDescriptor, 'peakReflectance'> & {
  readonly peak: Pick<PeakReflectance, 'limbExponent' | 'brightestTerrain'> | null;
};

function body({ peak, ...rest }: BodyInput): BodyDescriptor {
  if (peak === null || rest.geometricAlbedo === null) return { ...rest, peakReflectance: null };
  const centre = (brightestFace(rest.geometricAlbedo) * (2 * peak.limbExponent + 1)) / 2;
  return {
    ...rest,
    peakReflectance: { basis: 'modelled', iOverF: centre * peak.brightestTerrain, ...peak },
  };
}

const CATALOGUE = buildCatalogue([
  body({
    id: 'sun',
    name: 'Sun',
    naifId: 10,
    kind: 'star',
    parent: null,
    shape: sphere(695700),
    gmKm3PerS2: 132712440041.27942,
    spin: iau({
      raDeg: [286.13, 0],
      decDeg: [63.87, 0],
      primeMeridianDeg: [84.176, 14.1844, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'gaseous',
    geometricAlbedo: null,
    peak: null,
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: null },
  }),
  body({
    id: 'mercury',
    name: 'Mercury',
    naifId: 199,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(2440.53, 2438.26),
    gmKm3PerS2: 22031.868551400003,
    spin: iau({
      raDeg: [281.0103, -0.0328],
      decDeg: [61.4155, -0.0049],
      primeMeridianDeg: [329.5988, 6.1385108, 0],
      terms: [
        [174.7910857, 149472.53587500003, 0, 0, 0, 0.01067257],
        [349.5821714, 298945.07175000006, 0, 0, 0, -0.00112309],
        [164.3732571, 448417.60762500006, 0, 0, 0, -0.0001104],
        [339.1643429, 597890.1435000001, 0, 0, 0, -0.00002539],
        [153.9554286, 747362.679375, 0, 0, 0, -0.00000571],
      ],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.142),
    peak: { limbExponent: 0.5, brightestTerrain: 2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'venus',
    name: 'Venus',
    naifId: 299,
    kind: 'planet',
    parent: 'sun',
    shape: sphere(6051.8),
    gmKm3PerS2: 324858.592,
    spin: iau({
      raDeg: [272.76, 0],
      decDeg: [67.16, 0],
      primeMeridianDeg: [160.2, -1.4813688, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'thick',
    geometricAlbedo: albedo(0.689),
    peak: { limbExponent: 1, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
    note: 'Radius of the solid surface; the cloud tops are about 70 km higher.',
  }),
  body({
    id: 'earth',
    name: 'Earth',
    naifId: 399,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(6378.1366, 6356.7519),
    gmKm3PerS2: 398600.43550702266,
    spin: iau({
      raDeg: [0, -0.641],
      decDeg: [90, -0.557],
      primeMeridianDeg: [190.147, 360.9856235, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'thick',
    geometricAlbedo: albedo(0.434),
    peak: { limbExponent: 1, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'moon',
    name: 'Moon',
    naifId: 301,
    kind: 'satellite',
    parent: 'earth',
    shape: sphere(1737.4),
    gmKm3PerS2: 4902.80011845755,
    spin: iau({
      raDeg: [269.9949, 0.0031],
      decDeg: [66.5392, 0.013],
      primeMeridianDeg: [38.3213, 13.17635815, -1.4e-12],
      terms: [
        [125.045, -1935.5364525, 0, -3.8787, 1.5419, 3.561],
        [250.089, -3871.072905, 0, -0.1204, 0.0239, 0.1208],
        [260.008, 475263.3328725, 0, 0.07, -0.0278, -0.0642],
        [176.625, 487269.629985, 0, -0.0172, 0.0068, 0.0158],
        [357.529, 35999.0509575, 0, 0, 0, 0.0252],
        [311.589, 964468.49931, 0, 0.0072, -0.0029, -0.0066],
        [134.963, 477198.869325, 0, 0, 0.0009, -0.0047],
        [276.617, 12006.300765, 0, 0, 0, -0.0046],
        [34.226, 63863.5132425, 0, 0, 0, 0.0028],
        [15.134, -5806.6093575, 0, -0.0052, 0.0008, 0.0052],
        [119.743, 131.84064, 0, 0, 0, 0.004],
        [239.961, 6003.1503825, 0, 0, 0, 0.0019],
        [25.053, 473327.79642, 0, 0.0043, -0.0009, -0.0044],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.12),
    peak: { limbExponent: 0.5, brightestTerrain: 2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'mars',
    name: 'Mars',
    naifId: 499,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(3396.19, 3376.2),
    gmKm3PerS2: 42828.37362069909,
    spin: iau({
      raDeg: [317.269202, -0.10927547],
      decDeg: [54.432516, -0.05827105],
      primeMeridianDeg: [176.049863, 350.891982443297, 0],
      terms: [
        [198.991226, 19139.4819985, 0, 0.000068, 0, 0],
        [226.292679, 38280.8511281, 0, 0.000238, 0, 0],
        [249.663391, 57420.7251593, 0, 0.000052, 0, 0],
        [266.18351, 76560.636795, 0, 0.000009, 0, 0],
        [79.398797, 0.5042615, 0, 0.419057, 0, 0],
        [122.433576, 19139.9407476, 0, 0, 0.000051, 0],
        [43.058401, 38280.8753272, 0, 0, 0.000141, 0],
        [57.663379, 57420.7517205, 0, 0, 0.000031, 0],
        [79.476401, 76560.6495004, 0, 0, 0.000005, 0],
        [166.325722, 0.5042615, 0, 0, 1.591274, 0],
        [129.071773, 19140.0328244, 0, 0, 0, 0.000145],
        [36.352167, 38281.0473591, 0, 0, 0, 0.000157],
        [56.668646, 57420.929536, 0, 0, 0, 0.00004],
        [67.364003, 76560.2552215, 0, 0, 0, 0.000001],
        [104.79268, 95700.4387578, 0, 0, 0, 0.000001],
        [95.391654, 0.5042615, 0, 0, 0, 0.584542],
      ],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'thin',
    geometricAlbedo: albedo(0.17),
    peak: { limbExponent: 0.7, brightestTerrain: 2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
    note: "The kernel's linear pole alone is 1.5 degrees off: the last periodic term is nearly constant and must be added.",
  }),
  body({
    id: 'phobos',
    name: 'Phobos',
    naifId: 401,
    kind: 'satellite',
    parent: 'mars',
    shape: triaxial(13, 11.4, 9.1),
    gmKm3PerS2: 0.0007087546066894452,
    spin: iau({
      raDeg: [317.67071657, -0.10844326],
      decDeg: [52.88627266, -0.06134706],
      primeMeridianDeg: [35.1877444, 1128.84475928, 9.536137031212154e-9],
      terms: [
        [190.72646643, 15917.10818695, 0, -1.78428399, -1.07516537, 1.42421769],
        [21.4689247, 31834.27934054, 0, 0.02212824, 0.00668626, -0.02273783],
        [332.86082793, 19139.89694742, 0, -0.01028251, -0.0064874, 0.00410711],
        [394.93256437, 38280.79631835, 0, -0.00475595, 0.00281576, 0.00631964],
        [189.6327156, 41215158.1842005, 12.711923222, 0, 0, -1.143],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.07),
    peak: { limbExponent: 0.5, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'deimos',
    name: 'Deimos',
    naifId: 402,
    kind: 'satellite',
    parent: 'mars',
    shape: triaxial(7.8, 6, 5.1),
    gmKm3PerS2: 0.00009615569648120313,
    spin: iau({
      raDeg: [316.65705808, -0.10518014],
      decDeg: [53.50992033, -0.05979094],
      primeMeridianDeg: [79.39932954, 285.16188899, 0],
      terms: [
        [121.46893664, 660.22803474, 0, 3.09217726, 1.83936004, -2.73954829],
        [231.05028581, 660.9912354, 0, 0.22980637, 0.1432532, -0.39968606],
        [251.37314025, 1320.50145245, 0, 0.06418655, 0.01911409, -0.06563259],
        [217.98635955, 38279.9612555, 0, 0.02533537, -0.0148259, -0.0291294],
        [196.19729402, 19139.83628608, 0, 0.00778695, 0.0019243, 0.0169916],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.08),
    peak: { limbExponent: 0.5, brightestTerrain: 1.3 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'jupiter',
    name: 'Jupiter',
    naifId: 599,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(71492, 66854),
    gmKm3PerS2: 126686531.9003704,
    spin: iau({
      raDeg: [268.056595, -0.006499],
      decDeg: [64.495303, 0.002413],
      primeMeridianDeg: [284.95, 870.536, 0],
      terms: [
        [99.360714, 4850.4046, 0, 0.000117, 0.00005, 0],
        [175.895369, 1191.9605, 0, 0.000938, 0.000404, 0],
        [300.323162, 262.5475, 0, 0.001432, 0.000617, 0],
        [114.012305, 6070.2476, 0, 0.00003, -0.000013, 0],
        [49.511251, 64.3, 0, 0.00215, 0.000926, 0],
      ],
    }),
    synchronous: false,
    rings: true,
    atmosphere: 'gaseous',
    geometricAlbedo: albedo(0.538),
    peak: { limbExponent: 1, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'io',
    name: 'Io',
    naifId: 501,
    kind: 'satellite',
    parent: 'jupiter',
    shape: triaxial(1829.4, 1819.4, 1815.7),
    gmKm3PerS2: 5959.915466180539,
    spin: iau({
      raDeg: [268.05, -0.009],
      decDeg: [64.5, 0.003],
      primeMeridianDeg: [200.39, 203.4889538, 0],
      terms: [
        [283.9, 4850.7, 0, 0.094, 0.04, -0.085],
        [355.8, 1191.3, 0, 0.024, 0.011, -0.022],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'thin',
    geometricAlbedo: albedo(0.62),
    peak: { limbExponent: 0.7, brightestTerrain: 1.4 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'europa',
    name: 'Europa',
    naifId: 502,
    kind: 'satellite',
    parent: 'jupiter',
    shape: triaxial(1562.6, 1560.3, 1559.5),
    gmKm3PerS2: 3202.712099607295,
    spin: iau({
      raDeg: [268.08, -0.009],
      decDeg: [64.51, 0.003],
      primeMeridianDeg: [36.022, 101.3747235, 0],
      terms: [
        [355.8, 1191.3, 0, 1.086, 0.468, -0.98],
        [119.9, 262.1, 0, 0.06, 0.026, -0.054],
        [229.8, 64.3, 0, 0.015, 0.007, -0.014],
        [352.25, 2382.6, 0, 0.009, 0.002, -0.008],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.68),
    peak: { limbExponent: 0.7, brightestTerrain: 1.2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'ganymede',
    name: 'Ganymede',
    naifId: 503,
    kind: 'satellite',
    parent: 'jupiter',
    shape: sphere(2631.2),
    gmKm3PerS2: 9887.832752719638,
    spin: iau({
      raDeg: [268.2, -0.009],
      decDeg: [64.57, 0.003],
      primeMeridianDeg: [44.064, 50.3176081, 0],
      terms: [
        [355.8, 1191.3, 0, -0.037, -0.016, 0.033],
        [119.9, 262.1, 0, 0.431, 0.186, -0.389],
        [229.8, 64.3, 0, 0.091, 0.039, -0.082],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.44),
    peak: { limbExponent: 0.6, brightestTerrain: 1.6 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'callisto',
    name: 'Callisto',
    naifId: 504,
    kind: 'satellite',
    parent: 'jupiter',
    shape: sphere(2410.3),
    gmKm3PerS2: 7179.283402579837,
    spin: iau({
      raDeg: [268.72, -0.009],
      decDeg: [64.83, 0.003],
      primeMeridianDeg: [259.51, 21.5710715, 0],
      terms: [
        [119.9, 262.1, 0, -0.068, -0.029, 0.061],
        [229.8, 64.3, 0, 0.59, 0.254, -0.533],
        [113.35, 6070, 0, 0.01, -0.004, -0.009],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.19),
    peak: { limbExponent: 0.5, brightestTerrain: 2.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'saturn',
    name: 'Saturn',
    naifId: 699,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(60268, 54364),
    gmKm3PerS2: 37931206.23436167,
    spin: iau({
      raDeg: [40.589, -0.036],
      decDeg: [83.537, -0.004],
      primeMeridianDeg: [38.9, 810.7939024, 0],
      terms: [],
    }),
    synchronous: false,
    rings: true,
    atmosphere: 'gaseous',
    geometricAlbedo: albedo(0.499),
    peak: { limbExponent: 1, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
    note: "Prime meridian is System III; the albedo is the globe's, without the rings.",
  }),
  body({
    id: 'mimas',
    name: 'Mimas',
    naifId: 601,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(207.8, 196.7, 190.6),
    gmKm3PerS2: 2.503488768152587,
    spin: iau({
      raDeg: [40.66, -0.036],
      decDeg: [83.52, -0.004],
      primeMeridianDeg: [333.46, 381.994555, 0],
      terms: [
        [177.4, -36505.5, 0, 13.56, -1.53, -13.48],
        [316.45, 506.2, 0, 0, 0, -44.85],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.962, 0.004, 'V (550 nm)'),
    peak: { limbExponent: 0.7, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'verbiscer2007' },
  }),
  body({
    id: 'enceladus',
    name: 'Enceladus',
    naifId: 602,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(256.6, 251.4, 248.3),
    gmKm3PerS2: 7.210366688598896,
    spin: iau({
      raDeg: [40.66, -0.036],
      decDeg: [83.52, -0.004],
      primeMeridianDeg: [6.32, 262.7318996, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'thin',
    geometricAlbedo: albedo(1.375, 0.008, 'V (550 nm)'),
    peak: { limbExponent: 0.7, brightestTerrain: 1.05 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'verbiscer2007' },
  }),
  body({
    id: 'tethys',
    name: 'Tethys',
    naifId: 603,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(538.4, 528.3, 526.3),
    gmKm3PerS2: 41.21352885489587,
    spin: iau({
      raDeg: [40.66, -0.036],
      decDeg: [83.52, -0.004],
      primeMeridianDeg: [8.95, 190.6979085, 0],
      terms: [
        [300, -7225.9, 0, 9.66, -1.09, -9.6],
        [316.45, 506.2, 0, 0, 0, 2.23],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(1.229, 0.005, 'V (550 nm)'),
    peak: { limbExponent: 0.7, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'verbiscer2007' },
  }),
  body({
    id: 'dione',
    name: 'Dione',
    naifId: 604,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(563.4, 561.3, 559.6),
    gmKm3PerS2: 73.11607172482067,
    spin: iau({
      raDeg: [40.66, -0.036],
      decDeg: [83.52, -0.004],
      primeMeridianDeg: [357.6, 131.5349316, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.998, 0.004, 'V (550 nm)'),
    peak: { limbExponent: 0.7, brightestTerrain: 1.3 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'verbiscer2007' },
  }),
  body({
    id: 'rhea',
    name: 'Rhea',
    naifId: 605,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(765, 763.1, 762.4),
    gmKm3PerS2: 153.9417519146563,
    spin: iau({
      raDeg: [40.38, -0.036],
      decDeg: [83.55, -0.004],
      primeMeridianDeg: [235.16, 79.6900478, 0],
      terms: [[345.2, -1016.3, 0, 3.1, -0.35, -3.08]],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.949, 0.003, 'V (550 nm)'),
    peak: { limbExponent: 0.7, brightestTerrain: 1.2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'verbiscer2007' },
  }),
  body({
    id: 'titan',
    name: 'Titan',
    naifId: 606,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(2575.15, 2574.78, 2574.47),
    gmKm3PerS2: 8978.137095521046,
    spin: iau({
      raDeg: [39.4827, 0],
      decDeg: [83.4279, 0],
      primeMeridianDeg: [186.5855, 22.5769768, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'thick',
    geometricAlbedo: albedo(0.22),
    peak: { limbExponent: 1, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
    note: 'Radius of the solid surface; the haze reaches several hundred km higher.',
  }),
  body({
    id: 'hyperion',
    name: 'Hyperion',
    naifId: 607,
    kind: 'satellite',
    parent: 'saturn',
    shape: triaxial(180.1, 133, 102.7),
    gmKm3PerS2: 0.3704913747932265,
    spin: partialSpin(null, null),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.3),
    peak: { limbExponent: 0.5, brightestTerrain: 1.4 },
    sources: { shape: 'pck', gm: 'gm', spin: null, albedo: 'nssdc' },
    note: 'Tumbles chaotically: the kernel gives no pole or period, and neither does this.',
  }),
  body({
    id: 'iapetus',
    name: 'Iapetus',
    naifId: 608,
    kind: 'satellite',
    parent: 'saturn',
    shape: oblate(745.7, 712.1),
    gmKm3PerS2: 120.5151060137642,
    spin: iau({
      raDeg: [318.16, -3.949],
      decDeg: [75.03, -1.143],
      primeMeridianDeg: [355.2, 4.5379572, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo([0.05, 0.5]),
    peak: { limbExponent: 0.7, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'uranus',
    name: 'Uranus',
    naifId: 799,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(25559, 24973),
    gmKm3PerS2: 5793951.256527211,
    spin: iau({
      raDeg: [257.311, 0],
      decDeg: [-15.175, 0],
      primeMeridianDeg: [203.81, -501.1600928, 0],
      terms: [],
    }),
    synchronous: false,
    rings: true,
    atmosphere: 'gaseous',
    geometricAlbedo: albedo(0.488),
    peak: { limbExponent: 1, brightestTerrain: 1.1 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'miranda',
    name: 'Miranda',
    naifId: 705,
    kind: 'satellite',
    parent: 'uranus',
    shape: triaxial(240.4, 234.2, 232.9),
    gmKm3PerS2: 4.3195168992321,
    spin: iau({
      raDeg: [257.43, 0],
      decDeg: [-15.08, 0],
      primeMeridianDeg: [30.7, -254.6906892, 0],
      terms: [
        [102.23, -2024.22, 0, 4.41, 4.25, 1.15],
        [316.41, 2863.96, 0, 0, 0, -1.27],
        [204.46, -4048.44, 0, -0.04, -0.02, -0.09],
        [632.82, 5727.92, 0, 0, 0, 0.15],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.32),
    peak: { limbExponent: 0.6, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'ariel',
    name: 'Ariel',
    naifId: 701,
    kind: 'satellite',
    parent: 'uranus',
    shape: triaxial(581.1, 577.9, 577.7),
    gmKm3PerS2: 83.46344431770477,
    spin: iau({
      raDeg: [257.43, 0],
      decDeg: [-15.1, 0],
      primeMeridianDeg: [156.22, -142.8356681, 0],
      terms: [
        [316.41, 2863.96, 0, 0, 0, 0.05],
        [304.01, -51.94, 0, 0.29, 0.28, 0.08],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.39),
    peak: { limbExponent: 0.6, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'umbriel',
    name: 'Umbriel',
    naifId: 702,
    kind: 'satellite',
    parent: 'uranus',
    shape: sphere(584.7),
    gmKm3PerS2: 85.09338094489388,
    spin: iau({
      raDeg: [257.43, 0],
      decDeg: [-15.1, 0],
      primeMeridianDeg: [108.05, -86.8688923, 0],
      terms: [
        [316.41, 2863.96, 0, 0, 0, -0.09],
        [308.71, -93.17, 0, 0.21, 0.2, 0.06],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.21),
    peak: { limbExponent: 0.5, brightestTerrain: 2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'titania',
    name: 'Titania',
    naifId: 703,
    kind: 'satellite',
    parent: 'uranus',
    shape: sphere(788.9),
    gmKm3PerS2: 226.9437003741248,
    spin: iau({
      raDeg: [257.43, 0],
      decDeg: [-15.1, 0],
      primeMeridianDeg: [77.74, -41.3514316, 0],
      terms: [[340.82, -75.32, 0, 0.29, 0.28, 0.08]],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.27),
    peak: { limbExponent: 0.6, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'oberon',
    name: 'Oberon',
    naifId: 704,
    kind: 'satellite',
    parent: 'uranus',
    shape: sphere(761.4),
    gmKm3PerS2: 205.3234302535623,
    spin: iau({
      raDeg: [257.43, 0],
      decDeg: [-15.1, 0],
      primeMeridianDeg: [6.77, -26.7394932, 0],
      terms: [[259.14, -504.81, 0, 0.16, 0.16, 0.04]],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.23),
    peak: { limbExponent: 0.6, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'neptune',
    name: 'Neptune',
    naifId: 899,
    kind: 'planet',
    parent: 'sun',
    shape: oblate(24764, 24341),
    gmKm3PerS2: 6835103.145462294,
    spin: iau({
      raDeg: [299.36, 0],
      decDeg: [43.46, 0],
      primeMeridianDeg: [249.978, 541.1397757, 0],
      terms: [[357.85, 52.316, 0, 0.7, -0.51, -0.48]],
    }),
    synchronous: false,
    rings: true,
    atmosphere: 'gaseous',
    geometricAlbedo: albedo(0.442),
    peak: { limbExponent: 1, brightestTerrain: 1.4 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'triton',
    name: 'Triton',
    naifId: 801,
    kind: 'satellite',
    parent: 'neptune',
    shape: sphere(1352.6),
    gmKm3PerS2: 1428.495462910464,
    spin: iau({
      raDeg: [299.36, 0],
      decDeg: [41.17, 0],
      primeMeridianDeg: [296.53, -61.2572637, 0],
      terms: [
        [177.85, 52.316, 0, -32.35, 22.55, 22.25],
        [355.7, 104.632, 0, -6.28, 2.1, 6.73],
        [533.55, 156.948, 0, -2.08, 0.55, 2.05],
        [711.4, 209.264, 0, -0.74, 0.16, 0.74],
        [889.25, 261.58, 0, -0.28, 0.05, 0.28],
        [1067.1, 313.896, 0, -0.11, 0.02, 0.11],
        [1244.95, 366.212, 0, -0.07, 0.01, 0.05],
        [1422.8, 418.528, 0, -0.02, 0, 0.02],
        [1600.65, 470.844, 0, -0.01, 0, 0.01],
      ],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'thin',
    geometricAlbedo: albedo(0.72),
    peak: { limbExponent: 0.7, brightestTerrain: 1.2 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'pluto',
    name: 'Pluto',
    naifId: 999,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: sphere(1188.3),
    gmKm3PerS2: 869.6138177608748,
    spin: iau({
      raDeg: [132.993, 0],
      decDeg: [-6.163, 0],
      primeMeridianDeg: [302.695, 56.3625225, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'thin',
    geometricAlbedo: albedo(0.52),
    peak: { limbExponent: 0.7, brightestTerrain: 1.8 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
    note: 'Orbits the Pluto system barycentre, which is outside it.',
  }),
  body({
    id: 'charon',
    name: 'Charon',
    naifId: 901,
    kind: 'satellite',
    parent: 'pluto',
    shape: sphere(606),
    gmKm3PerS2: 105.8799888601881,
    spin: iau({
      raDeg: [132.993, 0],
      decDeg: [-6.163, 0],
      primeMeridianDeg: [122.695, 56.3625225, 0],
      terms: [],
    }),
    synchronous: true,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.42),
    peak: { limbExponent: 0.6, brightestTerrain: 1.5 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'nssdc' },
  }),
  body({
    id: 'ceres',
    name: 'Ceres',
    naifId: 2000001,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: oblate(487.3, 446),
    gmKm3PerS2: 62.62888864440993,
    spin: iau({
      raDeg: [291.418, 0],
      decDeg: [66.764, 0],
      primeMeridianDeg: [170.65, 952.1532, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.09, 0.003),
    peak: { limbExponent: 0.5, brightestTerrain: 6 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'sbdb' },
    note: 'The brightest terrain is the salt of Occator crater.',
  }),
  body({
    id: 'pallas',
    name: 'Pallas',
    naifId: 2000002,
    kind: 'asteroid',
    parent: 'sun',
    shape: triaxial(284, 266, 224),
    gmKm3PerS2: 13.665878145967422,
    spin: iau({ raDeg: [33, 0], decDeg: [-3, 0], primeMeridianDeg: [38, 1105.8036, 0], terms: [] }),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.155),
    peak: { limbExponent: 0.5, brightestTerrain: 1.3 },
    sources: { shape: 'sbdb', gm: 'gm', spin: 'pck', albedo: 'sbdb' },
  }),
  body({
    id: 'vesta',
    name: 'Vesta',
    naifId: 2000004,
    kind: 'asteroid',
    parent: 'sun',
    shape: triaxial(289, 280, 229),
    gmKm3PerS2: 17.288232879171513,
    spin: iau({
      raDeg: [309.031, 0],
      decDeg: [42.235, 0],
      primeMeridianDeg: [285.39, 1617.3329428, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.4228, 0.053),
    peak: { limbExponent: 0.6, brightestTerrain: 1.7 },
    sources: { shape: 'pck', gm: 'gm', spin: 'pck', albedo: 'sbdb' },
  }),
  body({
    id: 'hygiea',
    name: 'Hygiea',
    naifId: 2000010,
    kind: 'asteroid',
    parent: 'sun',
    shape: triaxial(225, 215, 212),
    gmKm3PerS2: 5.625147645385229,
    spin: partialSpin([318.4, -46.6], 13.82559),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.0717, 0.002),
    peak: { limbExponent: 0.5, brightestTerrain: 1.3 },
    sources: { shape: 'vernazza2021', gm: 'gm', spin: 'vernazza2021', albedo: 'sbdb' },
    note: 'Pole converted from ecliptic (306, -29) degrees, uncertain by 3 degrees.',
  }),
  body({
    id: 'bennu',
    name: 'Bennu',
    naifId: 2101955,
    kind: 'asteroid',
    parent: 'sun',
    shape: triaxial(0.25235, 0.2459, 0.22835),
    gmKm3PerS2: 4.8904e-9,
    spin: partialSpin([85.4522, -60.3678], 4.296061),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.044, 0.002),
    peak: { limbExponent: 0.5, brightestTerrain: 3 },
    sources: { shape: 'sbdb', gm: 'sbdb', spin: 'sbdb', albedo: 'sbdb' },
  }),
  body({
    id: 'ryugu',
    name: 'Ryugu',
    naifId: 2162173,
    kind: 'asteroid',
    parent: 'sun',
    shape: oblate(0.502, 0.438),
    gmKm3PerS2: 3.0e-8,
    spin: partialSpin([96.3956, -66.3937], 7.63262),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.045, 0.002),
    peak: { limbExponent: 0.5, brightestTerrain: 2 },
    sources: { shape: 'sbdb', gm: 'sbdb', spin: 'sbdb', albedo: 'sbdb' },
  }),
  body({
    id: '67p',
    name: '67P/Churyumov–Gerasimenko',
    naifId: 1000012,
    kind: 'comet',
    parent: 'sun',
    shape: triaxial(2.4, 1.55, 1.2),
    gmKm3PerS2: 6.622e-7,
    spin: iau({
      raDeg: [69.54, 0],
      decDeg: [64.11, 0],
      primeMeridianDeg: [114.69, 696.543884683, 0],
      terms: [],
    }),
    synchronous: false,
    rings: false,
    atmosphere: 'exosphere',
    geometricAlbedo: albedo(0.06),
    peak: { limbExponent: 0.5, brightestTerrain: 2 },
    sources: { shape: 'pck', gm: 'sbdb', spin: 'pck', albedo: 'esa2015' },
    note: "Axes of the kernel's ellipsoid; the nucleus has two lobes. Its period changes at each perihelion. The coma is the atmosphere, and only near the Sun.",
  }),
  body({
    id: 'arrokoth',
    name: 'Arrokoth',
    naifId: 2486958,
    kind: 'transNeptunian',
    parent: 'sun',
    shape: triaxial(17.273, 9.919, 6.911),
    gmKm3PerS2: null,
    spin: partialSpin([319.37, -25.588], 15.938),
    synchronous: false,
    rings: false,
    atmosphere: 'none',
    geometricAlbedo: albedo(0.21, 0.05, 'V (550 nm)'),
    peak: { limbExponent: 0.5, brightestTerrain: 1.5 },
    sources: { shape: 'porter2024', gm: null, spin: 'porter2024', albedo: 'hofgartner2021' },
    note: 'Half the overall extents; the body has two lobes.',
  }),
  body({
    id: 'eris',
    name: 'Eris',
    naifId: 2136199,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: sphere(1163),
    gmKm3PerS2: 1098.99,
    spin: partialSpin(null, 378.864),
    synchronous: true,
    rings: false,
    atmosphere: null,
    geometricAlbedo: albedo(0.96, 0.09),
    peak: { limbExponent: 0.7, brightestTerrain: 1.05 },
    sources: { shape: 'sicardy2011', gm: 'holler2021', spin: 'szakats2022', albedo: 'sicardy2011' },
    note: "GM includes the moon Dysnomia. Older light curves gave 25.9 h, as JPL's database still does.",
  }),
  body({
    id: 'haumea',
    name: 'Haumea',
    naifId: 2136108,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: triaxial(1161, 852, 513),
    gmKm3PerS2: 263.77,
    spin: partialSpin([285.1, -10.6], 3.915341),
    synchronous: false,
    rings: true,
    atmosphere: null,
    geometricAlbedo: albedo(0.51, 0.02),
    peak: { limbExponent: 0.7, brightestTerrain: 1.1 },
    sources: { shape: 'ortiz2017', gm: 'proudfoot2024', spin: 'ortiz2017', albedo: 'ortiz2017' },
    note: "The pole is the ring's, which lies in the equator. GM includes the moons.",
  }),
  body({
    id: 'makemake',
    name: 'Makemake',
    naifId: 2136472,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: oblate(717, 711),
    gmKm3PerS2: null,
    spin: partialSpin(null, 22.8266),
    synchronous: false,
    rings: false,
    atmosphere: null,
    geometricAlbedo: albedo(0.81),
    peak: { limbExponent: 0.7, brightestTerrain: 1.1 },
    sources: { shape: 'brown2013', gm: null, spin: 'sbdb', albedo: 'brown2013' },
    note: 'The polar radius is the projected one; the pole is unknown.',
  }),
  body({
    id: 'sedna',
    name: 'Sedna',
    naifId: 2090377,
    kind: 'dwarfPlanet',
    parent: 'sun',
    shape: sphere(497.5),
    gmKm3PerS2: null,
    spin: partialSpin(null, 10.273),
    synchronous: false,
    rings: false,
    atmosphere: null,
    geometricAlbedo: albedo(0.32, 0.06),
    peak: { limbExponent: 0.7, brightestTerrain: 1.2 },
    sources: { shape: 'pal2012', gm: null, spin: 'sbdb', albedo: 'pal2012' },
    note: 'Radius from thermal emission, uncertain by 40 km.',
  }),
]);

/** Every body, parents before their satellites. */
export const BODY_IDS: readonly BodyId[] = deepFreeze(Array.from(CATALOGUE.values(), (b) => b.id));

/** Whether a string from outside, such as a URL, names a body. */
export const isBodyId = (id: string): id is BodyId => CATALOGUE.has(id);

/** What is known of a body, as a frozen object. Throws if the catalogue has no such id. */
export function getBody(id: BodyId): BodyDescriptor {
  const found = CATALOGUE.get(id);
  if (found === undefined) throw new Error(`no body "${id}" in the catalogue`);
  return found;
}

/** Semi-axes in km: the longest, towards the prime meridian; the other equatorial one; the polar. */
export function semiAxesKm(id: BodyId): Vec3 {
  const { shape } = getBody(id);
  switch (shape.kind) {
    case 'sphere':
      return [shape.radiusKm, shape.radiusKm, shape.radiusKm];
    case 'oblate':
      return [shape.equatorialKm, shape.equatorialKm, shape.polarKm];
    case 'triaxial':
      return shape.semiAxesKm;
  }
}
