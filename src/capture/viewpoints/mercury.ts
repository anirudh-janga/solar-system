// Canonical capture viewpoints for Mercury.
import {
  BODY_DEFAULTS,
  SPACE_DEFAULTS,
  type BodyCheck,
  type BodySetup,
  type Viewpoint,
} from './types.ts';

/** Mercury's equatorial radius from the PCK (public/data/mercury/ephemeris.json). */
const MERCURY_RADIUS_KM = 2440.53;

const MERCURY_DISC: BodySetup = {
  ...BODY_DEFAULTS,
  epoch: 'first-quarter-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 40 * MERCURY_RADIUS_KM,
  fovDeg: 3.6,
  relief: false,
};

const MERCURY_DISC_MAGNITUDE: BodyCheck = {
  kind: 'disc-magnitude',
  name: 'whole-disc V magnitude',
  toleranceMag: 0.06,
};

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

const GAUDI = { lonDeg: 69.1576, latDeg: 76.9025, diameterKm: 81 } as const;
const MISTRAL = { lonDeg: -54.6715, latDeg: 4.6997, diameterKm: 102 } as const;

export const viewpoints: readonly Viewpoint[] = [
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-from-earth',
    description:
      'Mercury from Earth on 26 January 2026 (phase 8.9°): the smooth ellipsoid with the W3 map, its whole-disc brightness against Mallama & Hilton (2018) Eq. 2, and Gazetteer features Earth sees.',
    scene: 'mercury',
    body: MERCURY_DISC,
    bodyChecks: [MERCURY_DISC_MAGNITUDE, ...MERCURY_GAZETTEER_CHECKS],
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-from-earth-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving mercury-from-earth can see a mirrored Mercury.',
    scene: 'mercury',
    body: { ...MERCURY_DISC, mirrored: true },
    bodyChecks: [MERCURY_DISC_MAGNITUDE, ...MERCURY_GAZETTEER_CHECKS],
    negativeControl: true,
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-from-earth-labels',
    description:
      'The same view as mercury-from-earth, closer, with the Gazetteer labels on. For eyes.',
    scene: 'mercury',
    body: { ...MERCURY_DISC, distanceKm: 4 * MERCURY_RADIUS_KM, fovDeg: 40, labels: true },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-app',
    description:
      'What the Mercury page shows on load: Mercury from Earth at the first-quarter date, the smooth globe, north up, stars at physical exposure.',
    scene: 'mercury',
    body: {
      ...BODY_DEFAULTS,
      epoch: 'first-quarter-2026-01',
      distanceKm: 4 * MERCURY_RADIUS_KM,
      relief: false,
    },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-page',
    description:
      'What the Mercury page shows on load since its terrain went live: Mercury from Earth at the first-quarter date, its terrain from Mercury\u2019s data site, north up, stars at physical exposure.',
    scene: 'mercury',
    body: { ...BODY_DEFAULTS, epoch: 'first-quarter-2026-01', distanceKm: 4 * MERCURY_RADIUS_KM },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-orbit',
    description:
      'Orbit mode (?orbit=7) at its start, 26 January 2026: a random orbit around Mercury at the lowest height its website terrain stays sharp from for this 1024-pixel view. For eyes.',
    scene: 'mercury',
    body: { ...BODY_DEFAULTS, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mercury-gaudi',
    description:
      'Gaudí crater (81 km, 76.9\u00b0N 69.2\u00b0E) on 26 January 2026, the Sun 9.8\u00b0 up in the west: Mercury\u2019s terrain in the MLA blend band, lit by the fitted law. Its eastern inner wall faces the Sun and must be the brighter.',
    scene: 'mercury',
    body: {
      ...BODY_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'mercury-mistral',
    description:
      'Mistral crater (102 km, 4.7\u00b0N 54.7\u00b0W) on 26 January 2026, the Sun 7.4\u00b0 up in the east: Mercury\u2019s stereo-DEM terrain, lit by the fitted law. Its western inner wall faces the Sun and must be the brighter.',
    scene: 'mercury',
    body: {
      ...BODY_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
