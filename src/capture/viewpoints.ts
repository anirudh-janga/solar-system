// Canonical viewpoints for headless captures. Once a viewpoint has a committed baseline,
// it never changes: a new view gets a new id. The harness and the app both read this list.
import { raDecToScene } from '../core/frames.ts';
import type { MoonVantage } from '../core/moon.ts';

export type SceneId =
  | 'empty'
  | 'depth-test-10m'
  | 'depth-test-coplanar'
  | 'stars'
  | 'stars-mirrored'
  | 'moon'
  | 'mars'
  | 'mercury';

/** Epoch ids in public/data/moon/ephemeris.json, and in Mars's (docs/stories/SS-14.md W2). */
export type MoonEpochId = 'full-2026-01' | 'first-quarter-2026-01';

/**
 * A Moon scene. The camera looks at the Moon's centre from `vantage`, lunar north up; the
 * harness rebuilds the same camera from these values in J2000, without the app's axis
 * mapping or three.js, to predict what each pixel must show.
 */
export interface BodySetup {
  readonly epoch: MoonEpochId;
  readonly vantage: MoonVantage;
  /** From the Moon's centre, km. */
  readonly distanceKm: number;
  /** Vertical field of view, degrees. */
  readonly fovDeg: number;
  /**
   * Pitch up from looking at the Moon's centre, towards lunar north, degrees. 0 looks straight
   * down; near the ground, 80 looks across the terrain towards the horizon.
   */
  readonly tiltDeg: number;
  /** Orbit mode (docs/stories/SS-11b.md): the seed of a random orbit, shown at its start. */
  readonly orbitSeed: number | null;
  /**
   * The orbit the Orbit button flies (docs/stories/SS-15.md): from over the landmark, due north,
   * at the lowest sharp height, shown `angleDeg` along it. Null for no orbit.
   */
  readonly orbitFrom: { readonly landmark: string; readonly angleDeg: number } | null;
  /** Landmark labels shown (docs/stories/SS-15.md), at once and fully faded in. */
  readonly labels: boolean;
  /** Turn from the vantage to look at Earth's centre instead of the Moon's (SS-13c). */
  readonly lookAtEarth: boolean;
  /**
   * The LRO WAC map, or for photometry checks a uniform I/F at the map's standard
   * geometry, scattered with the median tile's Hapke parameters (docs/stories/SS-8b.md).
   */
  readonly albedo: 'map' | { readonly uniform: number };
  /** 'lambert' only in a negative control; 'albedo' is unlit, for checking the map itself. */
  readonly shading: 'hapke' | 'lambert' | 'albedo';
  /** Negative control only: the map sampled at −longitude. */
  readonly mirrored: boolean;
  /** Explicit gradients at the ±180° wrap. Off only in a negative control. */
  readonly seamFix: boolean;
  /** Physical exposure, or the labelled boost (docs/stories/SS-4.md). */
  readonly stars: 'physical' | 'boosted';
  /** Sunlight, or the labelled even lighting that shows the night and far sides. */
  readonly lighting: 'sun' | 'even';
  /** Physical earthshine, or the labelled boost where the Sun is down (SS-13e). */
  readonly earthshine: 'physical' | 'boosted';
  /** LOLA relief (SS-8). Off for the smooth-sphere photometry checks. */
  readonly relief: boolean;
  /** Negative control only: east-west flipped normals. */
  readonly reliefFlipped: boolean;
  /**
   * Mars only (docs/stories/SS-14.md, W8): an instant of the timeline, ISO 8601 UTC, in place of
   * `epoch`, for what the fixed epochs do not show (a lit crater on Phobos, an eclipse).
   */
  readonly utc: string | null;
  /**
   * Mars only (W8): look at one of its moons instead of at Mars, from `distanceKm` straight over
   * the point at `lonDeg`, `latDeg` of the moon's own frame, Mars's north up
   * (core/marsMoons.ts neighbourPose). `mirrored`, in a negative control only, draws the moon's
   * shape mirrored east-west.
   */
  readonly neighbour: {
    readonly moon: 'phobos' | 'deimos';
    readonly lonDeg: number;
    readonly latDeg: number;
    readonly distanceKm: number;
    readonly mirrored: boolean;
  } | null;
}

/**
 * Checks on a Moon capture. The harness casts a ray through every pixel onto the sphere
 * itself, from ephemeris.json in J2000, and knows each pixel's longitude, latitude, μ0 and μ.
 */
export type BodyCheck =
  | {
      /**
       * Every pixel of the disc, more than `limbInsetPx` inside the limb, within `tolerance`
       * 8-bit levels of core/hapke.ts's value for a uniform Moon with the median tile's
       * parameters. Proves the TSL shading mirrors the unit-tested function, the sun direction,
       * the terminator 90° from the sub-solar point, the 1/r² and the exposure.
       */
      readonly kind: 'photometry';
      readonly name: string;
      /** 'even': lit from behind the viewer everywhere, i = e and g = 0, with no dependence on the sun. */
      readonly model: 'hapke' | 'even';
      readonly albedo: number;
      readonly tolerance: number;
      readonly minFraction: number;
      readonly limbInsetPx: number;
    }
  | {
      /**
       * An IAU Gazetteer feature must be brighter or darker than its surroundings: the mean
       * red channel within `coreKm` of it (great-circle, on the surface), against a ring, or
       * against the median of the whole lit disc. Coordinates are copied from
       * test/fixtures/iau-gazetteer-moon.json; a test asserts they still match.
       */
      readonly kind: 'feature';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly coreKm: number;
      readonly against: readonly [number, number] | 'disc-median';
      readonly expect: 'brighter' | 'darker';
    }
  | {
      /**
       * The whole disc's brightness as a V magnitude at 1 AU, against Mars's measured one,
       * Mallama & Hilton (2018) Eq. 6 with its longitude and season terms
       * (core/marsPhotometry.ts), at the capture's geometry.
       * The harness sums the drawn colour's luminance over the disc's solid angle.
       */
      readonly kind: 'disc-magnitude';
      readonly name: string;
      readonly toleranceMag: number;
    }
  | {
      /** Where the sun is below the horizon by more than `minDepthDeg`, pixels are black. */
      readonly kind: 'night';
      readonly name: string;
      readonly minDepthDeg: number;
      readonly minFraction: number;
    }
  | {
      /**
       * No line along the ±180° meridian. For each image row the meridian crosses, the step
       * between the two pixels either side of it and the pixels around them, compared with
       * the same step at control positions a few pixels away in the same rows. Passes when
       * the meridian's mean step is at most `maxRatio` times the control's.
       */
      readonly kind: 'seam';
      readonly name: string;
      readonly maxRatio: number;
    }
  | {
      /**
       * Relief lit from a low sun: a crater's sunward inner wall must be brighter than the
       * opposite wall. Pixels are classed by the harness's own ray cast: great-circle distance
       * from the Gazetteer centre between `inner` fractions of the diameter, and the bearing
       * from the centre within 45° of west or of east.
       */
      readonly kind: 'walls';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly diameterKm: number;
      readonly inner: readonly [number, number];
      readonly brighter: 'west' | 'east';
    }
  | {
      /**
       * Mars's moon in view (W8): its drawn brightness, summed over the image's solid angle,
       * against its scattering law summed over its shape's facets on the CPU
       * (core/marsMoons.ts), from the same camera, within `tolerance` (a fraction).
       */
      readonly kind: 'neighbour-brightness';
      readonly name: string;
      readonly tolerance: number;
    }
  | {
      /**
       * Mars's moon in view (W8): a crater's sunward inner wall brighter than the opposite one,
       * at the places the harness's own ray cast onto the moon's shape puts them: the bands
       * between `inner` fractions of the radius east and west of the Gazetteer centre.
       */
      readonly kind: 'neighbour-walls';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly diameterKm: number;
      readonly inner: readonly [number, number];
      readonly brighter: 'west' | 'east';
    }
  | {
      /** Nothing in the frame brighter than `maxLevel` 8-bit levels (an eclipse). */
      readonly kind: 'black';
      readonly name: string;
      readonly maxLevel: number;
    };

/**
 * 'space' is true black, as space is. 'scaffold' is the SS-1 colour, kept for the harness
 * and depth viewpoints so a successful clear can never be mistaken for a failed one.
 */
export type Background = 'space' | 'scaffold';

/** Kilometres, in the scene's frame. */
export type Vec3 = readonly [number, number, number];

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly up: Vec3;
  /** Vertical field of view, degrees. */
  readonly fovDeg: number;
  readonly near: number;
  readonly far: number;
}

/**
 * An assertion about the pixels of a capture, checked by the harness on every run. Region
 * and colour are in capture pixels and 8-bit sRGB. Passes when at least `minFraction` of the
 * region is within `tolerance` levels of `colour` on every channel.
 */
export interface PixelCheck {
  readonly name: string;
  readonly region: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly colour: readonly [number, number, number];
  readonly tolerance: number;
  readonly minFraction: number;
}

/**
 * Where a camera at the origin points on the sky, for the star-position checks. The harness
 * projects expected star positions with its own gnomonic projection from these values,
 * independently of the scene's axis mapping and of three.js.
 */
export interface SkyPointing {
  readonly raDeg: number;
  readonly decDeg: number;
  /** Vertical field of view, degrees. Celestial north is up. */
  readonly fovDeg: number;
}

/**
 * A star that must appear where an independent catalogue says it is: the brightest pixel
 * within `maxOffsetPx` of the expected position must be at least `minPeak` (0-255, max
 * channel). Coordinates are SIMBAD's, copied from test/fixtures/simbad-stars.json; a test
 * asserts they still match.
 */
export interface StarCheck {
  readonly name: string;
  readonly raDeg: number;
  readonly decDeg: number;
  readonly maxOffsetPx: number;
  readonly minPeak: number;
}

export interface Viewpoint {
  readonly id: string;
  /** What the capture proves, in one sentence. */
  readonly description: string;
  readonly scene: SceneId;
  /** Canvas size in CSS pixels. Captures always run at devicePixelRatio 1. */
  readonly width: number;
  readonly height: number;
  /** Simulation time, as an ISO 8601 TDB epoch. null until the scene has a clock. */
  readonly epoch: string | null;
  /** null for scenes with nothing to look at. */
  readonly camera: CameraPose | null;
  readonly reversedDepthBuffer: boolean;
  readonly background: Background;
  /** For viewpoints with star checks: the camera's pointing on the sky. */
  readonly sky: SkyPointing | null;
  readonly checks: readonly PixelCheck[];
  readonly starChecks: readonly StarCheck[];
  /** For Moon scenes: what, and seen how. */
  readonly body: BodySetup | null;
  readonly bodyChecks: readonly BodyCheck[];
  /**
   * A negative control: its checks are expected to FAIL, proving they can detect the fault.
   * If they pass, the harness errors. Never baselined.
   */
  readonly negativeControl: boolean;
}

/** Depth-test colours, unlit, so the check depends on depth alone. */
export const DEPTH_TEST_FRONT = [0xd0, 0x40, 0x40] as const;
export const DEPTH_TEST_BACK = [0x40, 0xa0, 0xd0] as const;

const DEPTH_TEST_CAMERA: CameraPose = {
  // 10,000 km out, looking at two face-on quads (see src/scenes/depthTest.ts).
  position: [0, 0, 10_000],
  target: [0, 0, 0],
  up: [0, 1, 0],
  fovDeg: 30,
  near: 1,
  far: 100_000,
};

/** The central 20% of a 1024 x 1024 capture, well inside the front quad. */
const CENTRE = { x: 410, y: 410, width: 204, height: 204 };

const frontWins: PixelCheck = {
  name: 'front quad wins across the centre',
  region: CENTRE,
  colour: DEPTH_TEST_FRONT,
  tolerance: 2,
  minFraction: 0.999,
};

const backWinsTies: PixelCheck = {
  name: 'back quad wins exact ties across the centre',
  region: CENTRE,
  colour: DEPTH_TEST_BACK,
  tolerance: 2,
  minFraction: 0.999,
};

/** Orion, centred between the belt and the sword, celestial north up. */
const ORION_SKY: SkyPointing = { raDeg: 83.8, decDeg: -1.0, fovDeg: 40 };

const ORION_CAMERA: CameraPose = {
  position: [0, 0, 0],
  target: raDecToScene(ORION_SKY.raDeg, ORION_SKY.decDeg),
  // Scene +Y is the north celestial pole (core/frames.ts), so north is up on screen.
  up: [0, 1, 0],
  fovDeg: ORION_SKY.fovDeg,
  near: 0.1,
  far: 100,
};

/** SIMBAD ICRS J2000 (test/fixtures/simbad-stars.json). V magnitudes 0.5 to 2.2. */
const ORION_STARS: readonly StarCheck[] = [
  { name: 'Betelgeuse', raDeg: 88.79293899077537, decDeg: 7.407063995272694 },
  { name: 'Rigel', raDeg: 78.63446706693006, decDeg: -8.201638364722209 },
  { name: 'Bellatrix', raDeg: 81.28276355652378, decDeg: 6.3497032644440665 },
  { name: 'Saiph', raDeg: 86.93912016833333, decDeg: -9.66960491861111 },
  { name: 'Alnitak', raDeg: 85.18969642916667, decDeg: -1.9425723222222224 },
  { name: 'Alnilam', raDeg: 84.05338894077023, decDeg: -1.2019191358333312 },
  { name: 'Mintaka', raDeg: 83.00166705557675, decDeg: -0.29909510708333326 },
].map((s) => ({ ...s, maxOffsetPx: 2, minPeak: 100 }));

/** The Moon's radius from the PCK (public/data/moon/ephemeris.json), for choosing distances. */
const MOON_RADIUS_KM = 1737.4;

/** Four radii from the centre with a 40° field: the disc fills about 70% of the frame height. */
const MOON_SETUP: BodySetup = {
  epoch: 'full-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 4 * MOON_RADIUS_KM,
  fovDeg: 40,
  tiltDeg: 0,
  orbitSeed: null,
  orbitFrom: null,
  labels: false,
  lookAtEarth: false,
  albedo: 'map',
  shading: 'hapke',
  mirrored: false,
  seamFix: true,
  stars: 'physical',
  lighting: 'sun',
  earthshine: 'physical',
  relief: true,
  reliefFlipped: false,
  utc: null,
  neighbour: null,
};

/**
 * I/F at the map's standard geometry (i = g = 60°, e = 0°): about the median 1° tile's,
 * 0.038891 (public/data/moon/hapke.json medianAtStandard).
 */
const UNIFORM_ALBEDO = 0.0389;

/**
 * IAU Gazetteer features (test/fixtures/iau-gazetteer-moon.json). Radii and the qualitative
 * expectations are SS-5's texture tests (pipeline/test_moon.py), applied to rendered pixels.
 * The Apollo 11 site is compared with the median of the lit disc, as SS-5 compared it with
 * the map's median.
 */
const GAZETTEER_CHECKS: readonly BodyCheck[] = (
  [
    {
      name: 'Tycho',
      lonDeg: -11.2153,
      latDeg: -43.2958,
      coreKm: 30,
      against: [80, 160],
      expect: 'brighter',
    },
    {
      name: 'Copernicus',
      lonDeg: -20.0786,
      latDeg: 9.6209,
      coreKm: 30,
      against: [80, 160],
      expect: 'brighter',
    },
    {
      name: 'Aristarchus',
      lonDeg: -47.4901,
      latDeg: 23.7299,
      coreKm: 15,
      against: [40, 80],
      expect: 'brighter',
    },
    {
      name: 'Mare Crisium',
      lonDeg: 59.1037,
      latDeg: 16.1774,
      coreKm: 150,
      against: [350, 450],
      expect: 'darker',
    },
    {
      name: 'Statio Tranquillitatis',
      lonDeg: 23.4732,
      latDeg: 0.6741,
      coreKm: 20,
      against: 'disc-median',
      expect: 'darker',
    },
  ] as const
).map((f) => ({ kind: 'feature', ...f }));

const photometry = (
  name: string,
  model: 'hapke' | 'even' = 'hapke',
  minFraction = 0.99,
  limbInsetPx = 2,
): BodyCheck => ({
  kind: 'photometry',
  name,
  model,
  albedo: UNIFORM_ALBEDO,
  tolerance: 2,
  minFraction,
  limbInsetPx,
});

/**
 * With relief, high ground catches sunlight past the terminator. The highest point in the
 * shipped height map is 9.98 km (public/data/moon/terrain.json), which sees the Sun until
 * it is acos(1737.4 / 1747.38) = 6.14° below the smooth horizon; add the Sun's angular
 * radius, 0.27°. Beyond 6.5° nothing can be lit.
 */
const NIGHT_DEPTH_WITH_RELIEF_DEG = 6.5;

/** Albategnius (test/fixtures/iau-gazetteer-moon.json): 7° of sun elevation at first quarter. */
const ALBATEGNIUS = { lonDeg: 4.0092, latDeg: -11.24, diameterKm: 130.84 } as const;

/** Natural detail varies; a seam doubles the step or worse. */
const SEAM_CHECK: BodyCheck = { kind: 'seam', name: 'no line at ±180°', maxRatio: 1.5 };

/** Mars's equatorial radius from the PCK (public/data/mars/ephemeris.json), for choosing distances. */
const MARS_RADIUS_KM = 3396.19;

/**
 * Teisserenc de Bort, as public/data/mars/landmarks.json has it from the Gazetteer; a test asserts
 * it. Chosen for a fresh 115 km crater with the Sun 11° up on 26 January 2026: Cassini (408 km), the
 * first choice, is old and gentle, and across it the Sun's own height changes by 7°, which
 * outweighed its walls (east 71.4 against west 78.5, 2026-10-03).
 */
const TEISSERENC_DE_BORT = { lonDeg: 45.0726, latDeg: 0.4335, diameterKm: 114.888 } as const;

/**
 * Mars far away, as a disc: 40 radii out the visible cap is all but a hemisphere (87.1° from
 * the centre), so the disc's mean brightness is its geometric-albedo-like p Φ(α). A 3.6° field
 * makes the disc 80% of the frame. The smooth ellipsoid: the photometry checks are written for it.
 */
const MARS_DISC: BodySetup = {
  ...MOON_SETUP,
  epoch: 'full-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 40 * MARS_RADIUS_KM,
  fovDeg: 3.6,
  relief: false,
};

/** Phobos over Stickney (Gazetteer 1°N, 49°W) from 60 km: the moon spans about half the frame. */
const PHOBOS_OVER_STICKNEY = {
  moon: 'phobos',
  lonDeg: -49,
  latDeg: 1,
  distanceKm: 60,
  mirrored: false,
} as const;

/**
 * A close view of one of Mars's moons (W8) at an instant when the Sun is 24° up over Stickney,
 * in its west, and both moons are in sunlight (core/marsMoons.ts, scanned 2026-10-04).
 */
const PHOBOS_VIEW: BodySetup = {
  ...MARS_DISC,
  utc: '2026-01-26T08:00:00Z',
  fovDeg: 30,
  neighbour: PHOBOS_OVER_STICKNEY,
};

/** The owner's 2% (2026-10-04, the W8 spec): the drawn moon against its law. */
const MOON_BRIGHTNESS: BodyCheck = {
  kind: 'neighbour-brightness',
  name: 'Phobos\u2019s summed brightness',
  tolerance: 0.02,
};

/** Stickney, from the Phobos Gazetteer (public/data/mars/moons.json), 9 km across. */
const STICKNEY_WALLS: BodyCheck = {
  kind: 'neighbour-walls',
  name: 'Stickney\u2019s sunward wall',
  lonDeg: -49,
  latDeg: 1,
  diameterKm: 9,
  inner: [0.35, 0.6],
  brighter: 'east',
};

/**
 * Mars's whole-disc brightness against its measured one, within the owner's 0.06 mag (2026-10-03,
 * the W7 spec): Eq. 6 with Mallama's longitude and season corrections, read from his published
 * code (core/marsPhotometry.ts) after the spec was approved.
 */
const MARS_DISC_MAGNITUDE: BodyCheck = {
  kind: 'disc-magnitude',
  name: 'whole-disc V magnitude',
  toleranceMag: 0.06,
};

/**
 * IAU Gazetteer features Earth sees on 3 January 2026 (sub-Earth point 29.8°E, 8.6°S), copied
 * from test/fixtures/iau-gazetteer-mars.json with its expectations (SS-14 W3); a test asserts
 * they still match. Each against the median of the lit disc.
 */
const MARS_GAZETTEER_CHECKS: readonly BodyCheck[] = (
  [
    { name: 'Syrtis Major', lonDeg: 70, latDeg: 9.885, coreKm: 250, expect: 'darker' },
    { name: 'Hellas', lonDeg: 70, latDeg: -39.6672, coreKm: 400, expect: 'brighter' },
    { name: 'Arabia Terra', lonDeg: 5.7185, latDeg: 21.249, coreKm: 500, expect: 'brighter' },
  ] as const
).map((f) => ({ kind: 'feature', against: 'disc-median', ...f }));

/** Mercury's equatorial radius from the PCK (public/data/mercury/ephemeris.json). */
const MERCURY_RADIUS_KM = 2440.53;

/**
 * Mercury from Earth as a disc, as MARS_DISC, at the first-quarter instant (26 January 2026):
 * phase 8.9°, sub-Earth point 20.4°E, 4.9°S (SS-16 W2). The smooth ellipsoid.
 */
const MERCURY_DISC: BodySetup = {
  ...MOON_SETUP,
  epoch: 'first-quarter-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 40 * MERCURY_RADIUS_KM,
  fovDeg: 3.6,
  relief: false,
};

/** The owner's 0.06 mag (2026-10-09, the W7 spec), against Mallama & Hilton (2018) Eq. 2. */
const MERCURY_DISC_MAGNITUDE: BodyCheck = {
  kind: 'disc-magnitude',
  name: 'whole-disc V magnitude',
  toleranceMag: 0.06,
};

/**
 * Gazetteer features Earth sees on 26 January 2026, as public/data/mercury/landmarks.json places
 * them (a test asserts it), chosen from the W3 map before any capture was read (2026-10-10): mean
 * over the core against the map's median, Debussy 1.19, Kuiper 1.26 (bright rayed craters),
 * Rachmaninoff 0.93. Each against the median of the lit disc.
 */
const MERCURY_GAZETTEER_CHECKS: readonly BodyCheck[] = (
  [
    {
      name: 'Debussy',
      lonDeg: 12.537700000000001,
      latDeg: -33.9513,
      coreKm: 60,
      expect: 'brighter',
    },
    {
      name: 'Kuiper',
      lonDeg: -31.320299999999975,
      latDeg: -11.336300000000001,
      coreKm: 60,
      expect: 'brighter',
    },
    {
      name: 'Rachmaninoff',
      lonDeg: 57.370200000000004,
      latDeg: 27.6609,
      coreKm: 150,
      expect: 'darker',
    },
  ] as const
).map((f) => ({ kind: 'feature', against: 'disc-median', ...f }));

/**
 * Craters near the terminator on 26 January 2026, as public/data/mercury/landmarks.json has them
 * from the Gazetteer (a test asserts it), chosen before any capture was read (2026-10-11): Gaudí
 * (81 km, 76.9°N) in the MLA blend band with the Sun 9.8° up in the west, and Mistral (102 km,
 * 4.7°N) in the stereo DEM's region with the Sun 7.4° up in the east.
 */
const GAUDI = { lonDeg: 69.1576, latDeg: 76.9025, diameterKm: 81 } as const;
const MISTRAL = { lonDeg: -54.6715, latDeg: 4.6997, diameterKm: 102 } as const;

const SPACE = {
  width: 1024,
  height: 1024,
  epoch: null,
  camera: null,
  reversedDepthBuffer: true,
  background: 'space',
  sky: null,
  checks: [],
  starChecks: [],
  body: null,
  bodyChecks: [],
  negativeControl: false,
} as const;

export const viewpoints: readonly Viewpoint[] = [
  {
    ...SPACE,
    id: 'clear',
    description:
      'The SS-1 clear colour. Proves the harness end to end: build, serve, WebGPU on SwiftShader, ready signal, capture, compare.',
    scene: 'empty',
    background: 'scaffold',
  },
  {
    ...SPACE,
    id: 'depth-reversed',
    description:
      'Two face-on quads 10 m apart seen from 10,000 km, reversed-Z (depth32float). The nearer quad must win, drawn first so a tie would lose.',
    scene: 'depth-test-10m',
    camera: DEPTH_TEST_CAMERA,
    background: 'scaffold',
    checks: [frontWins],
  },
  {
    ...SPACE,
    id: 'depth-standard',
    description:
      'Negative control: the same 10 m scene with standard depth (depth24plus). The nearer quad must fail to win, proving depth-reversed can tell the difference.',
    scene: 'depth-test-10m',
    camera: DEPTH_TEST_CAMERA,
    reversedDepthBuffer: false,
    background: 'scaffold',
    checks: [frontWins],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'depth-tie',
    description:
      'Tie control: the quads coplanar with reversed-Z. The later-drawn back quad must win, proving the front quad in depth-reversed wins by resolved depth, not by draw order.',
    scene: 'depth-test-coplanar',
    camera: DEPTH_TEST_CAMERA,
    background: 'scaffold',
    checks: [backWinsTies],
  },
  {
    ...SPACE,
    id: 'orion',
    description:
      'Orion from the Bright Star Catalogue, celestial north up. Seven bright stars must land where SIMBAD puts them: Betelgeuse upper left, Rigel lower right, the belt running Alnitak to Mintaka from east (left) to west.',
    scene: 'stars',
    camera: ORION_CAMERA,
    sky: ORION_SKY,
    starChecks: ORION_STARS,
  },
  {
    ...SPACE,
    id: 'orion-mirrored',
    description:
      'Negative control: the same view with the sky mirrored, as a determinant −1 axis mapping would do. The star checks must fail, proving orion can see a mirrored sky.',
    scene: 'stars-mirrored',
    camera: ORION_CAMERA,
    sky: ORION_SKY,
    starChecks: ORION_STARS,
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'moon-full',
    description:
      'The full Moon of 2026-01-03 seen from Earth, lunar north up. Tycho, Copernicus and Aristarchus must be bright, Mare Crisium and the Apollo 11 site dark, each where the IAU Gazetteer puts it.',
    scene: 'moon',
    body: MOON_SETUP,
    bodyChecks: GAZETTEER_CHECKS,
  },
  {
    ...SPACE,
    id: 'moon-full-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving moon-full can see a mirrored Moon.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, mirrored: true },
    bodyChecks: GAZETTEER_CHECKS,
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'moon-quarter',
    description:
      'The first-quarter Moon of 2026-01-26 seen from Earth. The terminator runs north–south near the centre, the lit half to the right, and the night side is black: no ambient light.',
    scene: 'moon',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01' },
    bodyChecks: [
      {
        kind: 'night',
        name: 'night side is black',
        minDepthDeg: NIGHT_DEPTH_WITH_RELIEF_DEG,
        minFraction: 0.999,
      },
    ],
  },
  {
    ...SPACE,
    id: 'uniform-ls-full',
    description:
      'A uniform Moon (the median tile\u2019s reflectance and Hapke parameters) at the full-Moon geometry. Every pixel must match Hapke from core/hapke.ts: nearly flat to the limb, with the opposition surge.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, albedo: { uniform: UNIFORM_ALBEDO } },
    bodyChecks: [photometry('Hapke per pixel')],
  },
  {
    ...SPACE,
    id: 'uniform-lambert-full',
    description:
      'Negative control: the uniform Moon shaded by Lambert, equal to Hapke at the disc centre at zero phase. The photometry check must fail, proving it can tell the two apart.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, albedo: { uniform: UNIFORM_ALBEDO }, shading: 'lambert' },
    bodyChecks: [photometry('Hapke per pixel')],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'uniform-ls-quarter',
    description:
      'The uniform Moon at first quarter. Every pixel must match Hapke, which puts the terminator exactly 90° from the sub-solar point and darkens the limb as the real Moon does at this phase.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      relief: false,
      epoch: 'first-quarter-2026-01',
      albedo: { uniform: UNIFORM_ALBEDO },
    },
    bodyChecks: [photometry('Hapke per pixel')],
  },
  {
    ...SPACE,
    id: 'uniform-even-far',
    description:
      'The uniform Moon from over the far side at first quarter, where the sun has set, with the labelled even lighting on. Every pixel must be its zero-phase Hapke value, lit from behind the viewer: the far side is fully visible.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      relief: false,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 180, latDeg: 0 },
      albedo: { uniform: UNIFORM_ALBEDO },
      lighting: 'even',
    },
    bodyChecks: [photometry('even lighting per pixel', 'even')],
  },
  {
    ...SPACE,
    id: 'uniform-even-far-sunlit',
    description:
      'Negative control: the same far-side view under real sunlight, where the sun has set. The even-lighting check must fail, proving the switch changes what is drawn.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      relief: false,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 180, latDeg: 0 },
      albedo: { uniform: UNIFORM_ALBEDO },
    },
    bodyChecks: [photometry('even lighting per pixel', 'even')],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'moon-even-far',
    description:
      'The far side at first quarter with even lighting on: the whole hemisphere visible at its zero-phase brightness. For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 180, latDeg: 0 },
      lighting: 'even',
    },
  },
  {
    ...SPACE,
    id: 'uniform-relief-full',
    description:
      'The uniform Moon with LOLA relief at full phase. Hapke with sun and view almost aligned barely depends on the surface normal, so the relief must nearly vanish: the smooth-sphere prediction still holds within 2 levels on 95% of the disc.',
    scene: 'moon',
    body: { ...MOON_SETUP, albedo: { uniform: UNIFORM_ALBEDO } },
    bodyChecks: [photometry('relief vanishes at full phase', 'hapke', 0.95, 8)],
  },
  {
    ...SPACE,
    id: 'uniform-relief-albategnius',
    description:
      'The uniform Moon with relief, looking down on Albategnius at first quarter, the Sun 7° up in the east. Its west inner wall faces the Sun and must be brighter than its east wall.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: ALBATEGNIUS.lonDeg, latDeg: ALBATEGNIUS.latDeg },
      distanceKm: 1.3 * MOON_RADIUS_KM,
      fovDeg: 20,
      albedo: { uniform: UNIFORM_ALBEDO },
    },
    bodyChecks: [
      {
        kind: 'walls',
        name: 'Albategnius sunward wall brighter',
        ...ALBATEGNIUS,
        inner: [0.25, 0.45],
        brighter: 'west',
      },
    ],
  },
  {
    ...SPACE,
    id: 'uniform-relief-albategnius-flipped',
    description:
      'Negative control: the same view with east-west flipped normals, the classic sign error. The wall check must fail.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: ALBATEGNIUS.lonDeg, latDeg: ALBATEGNIUS.latDeg },
      distanceKm: 1.3 * MOON_RADIUS_KM,
      fovDeg: 20,
      albedo: { uniform: UNIFORM_ALBEDO },
      reliefFlipped: true,
    },
    bodyChecks: [
      {
        kind: 'walls',
        name: 'Albategnius sunward wall brighter',
        ...ALBATEGNIUS,
        inner: [0.25, 0.45],
        brighter: 'west',
      },
    ],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'moon-albategnius',
    description:
      'Albategnius and its neighbours near the first-quarter terminator, textured, with relief. For eyes: crater walls and rims should read as three-dimensional.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: ALBATEGNIUS.lonDeg, latDeg: ALBATEGNIUS.latDeg },
      distanceKm: 1.5 * MOON_RADIUS_KM,
      fovDeg: 40,
    },
  },
  // Revisit the same patch under grazing light as the camera descends.
  ...[500, 200, 100, 50, 25].map((height): Viewpoint => ({
    ...SPACE,
    id: `moon-highlands-${height}km`,
    description: `Lunar highlands at first quarter from ${height} km. Check rim relief and continuity across the descent.`,
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 16, latDeg: -36 },
      distanceKm: MOON_RADIUS_KM + height,
    },
  })),
  {
    ...SPACE,
    id: 'moon-albategnius-60km',
    description:
      'Straight down on Albategnius from 60 km at first quarter. Check the procedural floor, central peak and small bowls lit from the east.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: ALBATEGNIUS.lonDeg, latDeg: ALBATEGNIUS.latDeg },
      distanceKm: MOON_RADIUS_KM + 60,
      fovDeg: 50,
    },
  },
  {
    ...SPACE,
    id: 'moon-albategnius-tilted',
    description:
      "From 6 km over Albategnius's floor, 12°S, looking north across the crater towards the horizon, tilted 80° from straight down, at first quarter. The central peak and the north rim stand up against black sky, lit from the east (right). For eyes.",
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: ALBATEGNIUS.lonDeg, latDeg: -12.0 },
      distanceKm: MOON_RADIUS_KM + 6,
      fovDeg: 60,
      tiltDeg: 80,
    },
  },
  {
    ...SPACE,
    id: 'moon-albategnius-peak',
    description:
      'Experimental view of the procedural Albategnius peak from 1.5 km above the reference sphere, below the interactive altitude limit.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 3.77, latDeg: -11.7 },
      distanceKm: MOON_RADIUS_KM + 1.5,
      fovDeg: 60,
      tiltDeg: 78,
    },
  },
  {
    ...SPACE,
    id: 'moon-theophilus-tilted',
    description:
      'Experimental Theophilus view from 2.5 km below the reference sphere. May intersect the procedural floor.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 26.2847, latDeg: -12.277 },
      distanceKm: MOON_RADIUS_KM - 2.5,
      fovDeg: 60,
      tiltDeg: 78,
    },
  },
  {
    ...SPACE,
    id: 'moon-orbit',
    description:
      'Orbit mode (?orbit=7) at first quarter. Check the foreground relief and horizon profile.',
    scene: 'moon',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE,
    id: 'moon-orbit-labels',
    description:
      'The Orbit button\u2019s orbit (docs/stories/SS-15.md) at its start over Albategnius, heading north along the 3.8\u00b0E meridian at the lowest sharp height, first quarter, with landmark labels on. Labels rise over the horizon ahead; small features wait until they are close. For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      orbitFrom: { landmark: 'Albategnius', angleDeg: 0 },
      labels: true,
    },
  },
  {
    ...SPACE,
    id: 'moon-earthrise',
    description:
      'The same orbit 252\u00b0 on, over the far side heading for the south pole, first quarter: Earth, sunlit, 4\u00b0 above the horizon ahead (docs/stories/SS-13b.md). For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      orbitFrom: { landmark: 'Albategnius', angleDeg: 252 },
    },
  },
  {
    ...SPACE,
    id: 'moon-earth',
    description:
      'Earth from the Moon at first quarter, through a 2.4\u00b0 field so it fills the view: its face as Himawari-9 and GOES-18 measured it at 2026-01-26 05:00 UTC, half lit, Asia and Australia in the afternoon (docs/stories/SS-13c.md). For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      fovDeg: 2.4,
      lookAtEarth: true,
      // The Moon is behind the camera: no terrain to stream.
      relief: false,
    },
  },
  {
    ...SPACE,
    id: 'moon-earthshine',
    description:
      'First quarter from over Oceanus Procellarum, with the labelled earthshine boost: the night side in Earth\u2019s light, measured by the weather satellites, beside the sunlit side as it always is (docs/stories/SS-13e.md). For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: -45, latDeg: 10 },
      earthshine: 'boosted',
    },
  },
  {
    ...SPACE,
    id: 'moon-earthrise-tilt',
    description:
      'The same orbit 266\u00b0 on, where Earth has climbed past the top of the plain view: the camera tilts up to keep it in frame, with the horizon still in view (docs/stories/SS-11e.md). For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      orbitFrom: { landmark: 'Albategnius', angleDeg: 266 },
    },
  },
  {
    ...SPACE,
    id: 'moon-seam',
    description:
      'The ±180° meridian from over 165°E 25°N, unlit albedo, so the wrap crosses 2x2 pixel quads the way it does for anyone orbiting. The texture wrap must leave no line.',
    scene: 'moon',
    body: { ...MOON_SETUP, vantage: { kind: 'over', lonDeg: 165, latDeg: 25 }, shading: 'albedo' },
    bodyChecks: [SEAM_CHECK],
  },
  {
    ...SPACE,
    id: 'moon-seam-naive',
    description:
      'Negative control: the same view with plain texture sampling at the wrap. The seam check must fail, proving moon-seam can see a seam.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      vantage: { kind: 'over', lonDeg: 165, latDeg: 25 },
      shading: 'albedo',
      seamFix: false,
    },
    bodyChecks: [SEAM_CHECK],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'moon-limb',
    description:
      'From 1.5 radii with a 90° field, unlit albedo, over Mare Imbrium: the closest the app allows. Towards the limb the surface is seen edge-on, where anisotropic filtering keeps detail that isotropic filtering blurs. For eyes: no automated check.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      vantage: { kind: 'over', lonDeg: -16, latDeg: 33 },
      distanceKm: 1.5 * MOON_RADIUS_KM,
      fovDeg: 90,
      shading: 'albedo',
    },
  },
  {
    ...SPACE,
    id: 'moon-south-pole',
    description:
      'Over 80°S, 0°E, unlit albedo, so the south pole sits just below the centre. Poleward of 70° the albedo is LOLA laser albedo, blended into the LRO WAC mosaic across 62–70° (docs/stories/SS-6b.md, SS-5b.md): no gaps, no step at the blend. For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      vantage: { kind: 'over', lonDeg: 0, latDeg: -80 },
      shading: 'albedo',
    },
  },
  {
    ...SPACE,
    id: 'mars-teisserenc-de-bort',
    description:
      'Teisserenc de Bort crater (115 km, 0.4\u00b0N 45.1\u00b0E) on 26 January 2026, the Sun 11\u00b0 up in the west: Mars\u2019s terrain from its data site, lit by the fitted law. Its eastern inner wall faces the Sun and must be the brighter.',
    scene: 'mars',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: {
        kind: 'over',
        lonDeg: TEISSERENC_DE_BORT.lonDeg,
        latDeg: TEISSERENC_DE_BORT.latDeg,
      },
      distanceKm: MARS_RADIUS_KM + 400,
      fovDeg: 40,
    },
    bodyChecks: [
      {
        kind: 'walls',
        name: 'Teisserenc de Bort\u2019s sunward wall',
        ...TEISSERENC_DE_BORT,
        inner: [0.35, 0.5],
        brighter: 'east',
      },
    ],
  },
  {
    ...SPACE,
    id: 'mars-valles-tilted',
    description:
      'Looking north across Valles Marineris (Melas and Coprates Chasmata) from over 15\u00b0S 72\u00b0W, 250 km up and tilted 50\u00b0 towards the horizon, 26 January 2026. For eyes: the canyon\u2019s walls and depth should read in true scale.',
    scene: 'mars',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: -72, latDeg: -15 },
      distanceKm: MARS_RADIUS_KM + 250,
      fovDeg: 60,
      tiltDeg: 50,
    },
  },
  {
    ...SPACE,
    id: 'mars-orbit',
    description:
      'Orbit mode (?orbit=7) at its start, 26 January 2026: a random orbit around Mars at the lowest height its website terrain stays sharp from for this 1024-pixel view. For eyes.',
    scene: 'mars',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE,
    id: 'mars-orbit-labels',
    description:
      'The orbit from over Valles Marineris heading north at the lowest sharp height, 26 January 2026, with the Gazetteer labels on. (Olympus Mons, the first choice, is on the night side then.) For eyes.',
    scene: 'mars',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      orbitFrom: { landmark: 'Valles Marineris', angleDeg: 0 },
      labels: true,
    },
  },
  {
    ...SPACE,
    id: 'mars-from-earth',
    description:
      'Mars from Earth on 3 January 2026, near conjunction: the smooth ellipsoid with the W3 map, its whole-disc brightness against Mallama & Hilton (2018) Eq. 6, and the Gazetteer features Earth sees.',
    scene: 'mars',
    body: MARS_DISC,
    bodyChecks: [MARS_DISC_MAGNITUDE, ...MARS_GAZETTEER_CHECKS],
  },
  {
    ...SPACE,
    id: 'mars-from-earth-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving mars-from-earth can see a mirrored Mars.',
    scene: 'mars',
    body: { ...MARS_DISC, mirrored: true },
    bodyChecks: [MARS_DISC_MAGNITUDE, ...MARS_GAZETTEER_CHECKS],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'mars-phase-40',
    description:
      'Mars at 40° phase, seen from over 8.9°W 8.5°S on 3 January 2026: the scattering law fitted to Eq. 6 where it is steep, the whole-disc brightness checked again, and the night side black.',
    scene: 'mars',
    body: { ...MARS_DISC, vantage: { kind: 'over', lonDeg: -8.9, latDeg: -8.5 } },
    bodyChecks: [
      MARS_DISC_MAGNITUDE,
      { kind: 'night', name: 'night side black', minDepthDeg: 1, minFraction: 0.99 },
    ],
  },
  {
    ...SPACE,
    id: 'mars-phobos',
    description:
      'Phobos from 60 km over Stickney (1\u00b0N 49\u00b0W, the Gazetteer) on 26 January 2026 at 08:00 UTC, the Sun 24\u00b0 up in Stickney\u2019s west: Willner et al.\u2019s shape lit by Fornasier et al.\u2019s law. Its summed brightness against the law over its facets, and Stickney\u2019s sunward (east) inner wall the brighter.',
    scene: 'mars',
    body: { ...PHOBOS_VIEW },
    bodyChecks: [MOON_BRIGHTNESS, STICKNEY_WALLS],
  },
  {
    ...SPACE,
    id: 'mars-phobos-mirrored',
    description:
      'Negative control: the same view with Phobos\u2019s shape mirrored east-west. Stickney is then not at the Gazetteer\u2019s place, and the walls check must fail.',
    scene: 'mars',
    body: { ...PHOBOS_VIEW, neighbour: { ...PHOBOS_OVER_STICKNEY, mirrored: true } },
    bodyChecks: [MOON_BRIGHTNESS, STICKNEY_WALLS],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'mars-deimos',
    description:
      'Deimos from 45 km over 0\u00b0N 120\u00b0W of its own frame on 26 January 2026 at 08:00 UTC, about 30\u00b0 from the Sun: Thomas\u2019s shape lit by Wargnier et al.\u2019s law, its summed brightness against the law over its facets.',
    scene: 'mars',
    body: {
      ...PHOBOS_VIEW,
      neighbour: { moon: 'deimos', lonDeg: -120, latDeg: 0, distanceKm: 45, mirrored: false },
    },
    bodyChecks: [{ ...MOON_BRIGHTNESS, name: 'Deimos\u2019s summed brightness' }],
  },
  {
    ...SPACE,
    id: 'mars-phobos-eclipse',
    description:
      'Phobos in Mars\u2019s shadow on 21 January 2026 at 02:52 UTC, nine minutes after SPICE puts it into the umbra, seen from 60 km on its side away from Mars: it must be black.',
    scene: 'mars',
    body: {
      ...PHOBOS_VIEW,
      utc: '2026-01-21T02:52:00Z',
      neighbour: { moon: 'phobos', lonDeg: 180, latDeg: 0, distanceKm: 60, mirrored: false },
    },
    bodyChecks: [{ kind: 'black', name: 'Phobos eclipsed', maxLevel: 1 }],
  },
  {
    ...SPACE,
    id: 'mars-moons-from-orbit',
    description:
      'Mars, Phobos and Deimos from 60,000 km over 20\u00b0N 10\u00b0E on 26 January 2026, with the labels on. For eyes: each moon where SPICE puts it, a point of light at its true brightness.',
    scene: 'mars',
    body: {
      ...MARS_DISC,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 10, latDeg: 20 },
      distanceKm: 60_000,
      fovDeg: 60,
      labels: true,
    },
  },
  {
    ...SPACE,
    id: 'mars-moons-boosted',
    description:
      'The same view as mars-moons-from-orbit with Stars \u00d7100,000 and no labels (owner, 2026-10-04: the boost lifts the moons\u2019 points too). For eyes: Phobos and Deimos as points beside Mars, among the boosted stars.',
    scene: 'mars',
    body: {
      ...MARS_DISC,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: 10, latDeg: 20 },
      distanceKm: 60_000,
      fovDeg: 60,
      stars: 'boosted',
    },
  },
  {
    ...SPACE,
    id: 'app',
    description:
      'What the interactive app shows on load: the first-quarter Moon from Earth, lunar north up, stars at physical exposure (so none show).',
    scene: 'moon',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01' },
  },
  {
    ...SPACE,
    id: 'mars-app',
    description:
      'What the Mars page shows on load: Mars from Earth at the first-quarter date, its terrain from Mars\u2019s data site, north up, stars at physical exposure.',
    scene: 'mars',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', distanceKm: 4 * MARS_RADIUS_KM },
  },
  {
    ...SPACE,
    id: 'mercury-from-earth',
    description:
      'Mercury from Earth on 26 January 2026 (phase 8.9°): the smooth ellipsoid with the W3 map, its whole-disc brightness against Mallama & Hilton (2018) Eq. 2, and Gazetteer features Earth sees.',
    scene: 'mercury',
    body: MERCURY_DISC,
    bodyChecks: [MERCURY_DISC_MAGNITUDE, ...MERCURY_GAZETTEER_CHECKS],
  },
  {
    ...SPACE,
    id: 'mercury-from-earth-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving mercury-from-earth can see a mirrored Mercury.',
    scene: 'mercury',
    body: { ...MERCURY_DISC, mirrored: true },
    bodyChecks: [MERCURY_DISC_MAGNITUDE, ...MERCURY_GAZETTEER_CHECKS],
    negativeControl: true,
  },
  {
    ...SPACE,
    id: 'mercury-from-earth-labels',
    description:
      'The same view as mercury-from-earth, closer, with the Gazetteer labels on. For eyes.',
    scene: 'mercury',
    body: { ...MERCURY_DISC, distanceKm: 4 * MERCURY_RADIUS_KM, fovDeg: 40, labels: true },
  },
  {
    ...SPACE,
    id: 'mercury-app',
    description:
      'What the Mercury page shows on load: Mercury from Earth at the first-quarter date, the smooth globe, north up, stars at physical exposure.',
    scene: 'mercury',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      distanceKm: 4 * MERCURY_RADIUS_KM,
      relief: false,
    },
  },
  {
    ...SPACE,
    id: 'mercury-page',
    description:
      'What the Mercury page shows on load since its terrain went live: Mercury from Earth at the first-quarter date, its terrain from Mercury\u2019s data site, north up, stars at physical exposure.',
    scene: 'mercury',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', distanceKm: 4 * MERCURY_RADIUS_KM },
  },
  {
    ...SPACE,
    id: 'mercury-orbit',
    description:
      'Orbit mode (?orbit=7) at its start, 26 January 2026: a random orbit around Mercury at the lowest height its website terrain stays sharp from for this 1024-pixel view. For eyes.',
    scene: 'mercury',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE,
    id: 'mercury-gaudi',
    description:
      'Gaudí crater (81 km, 76.9\u00b0N 69.2\u00b0E) on 26 January 2026, the Sun 9.8\u00b0 up in the west: Mercury\u2019s terrain in the MLA blend band, lit by the fitted law. Its eastern inner wall faces the Sun and must be the brighter.',
    scene: 'mercury',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: GAUDI.lonDeg, latDeg: GAUDI.latDeg },
      distanceKm: MERCURY_RADIUS_KM + 300,
      fovDeg: 40,
    },
    bodyChecks: [
      {
        kind: 'walls',
        name: 'Gaudí\u2019s sunward wall',
        ...GAUDI,
        inner: [0.35, 0.5],
        brighter: 'east',
      },
    ],
  },
  {
    ...SPACE,
    id: 'mercury-mistral',
    description:
      'Mistral crater (102 km, 4.7\u00b0N 54.7\u00b0W) on 26 January 2026, the Sun 7.4\u00b0 up in the east: Mercury\u2019s stereo-DEM terrain, lit by the fitted law. Its western inner wall faces the Sun and must be the brighter.',
    scene: 'mercury',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: MISTRAL.lonDeg, latDeg: MISTRAL.latDeg },
      distanceKm: MERCURY_RADIUS_KM + 400,
      fovDeg: 40,
    },
    bodyChecks: [
      {
        kind: 'walls',
        name: 'Mistral\u2019s sunward wall',
        ...MISTRAL,
        inner: [0.35, 0.5],
        brighter: 'west',
      },
    ],
  },
  {
    ...SPACE,
    id: 'mercury-neighbours-boosted',
    description:
      'Mercury on 26 January 2026 from 25 radii over its day side, Stars \u00d7100,000 and labels on: Venus (V \u22127.6, nearly full, 171\u00b0 from the Sun in Mercury\u2019s sky) beside the lit disc. The camera is 15\u00b0 east of the line from Venus through Mercury (anti-Venus point 28.8\u00b0E, 9.4\u00b0S). For eyes; Earth and the Moon are 9\u00b0 from the Sun then, behind the camera.',
    scene: 'mercury',
    body: {
      ...MERCURY_DISC,
      vantage: { kind: 'over', lonDeg: 43.8, latDeg: -9.4 },
      distanceKm: 25 * MERCURY_RADIUS_KM,
      fovDeg: 60,
      stars: 'boosted',
      labels: true,
    },
  },
];

export function findViewpoint(id: string): Viewpoint | undefined {
  return viewpoints.find((v) => v.id === id);
}
