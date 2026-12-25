// Canonical capture viewpoints for Mars.
import {
  BODY_DEFAULTS,
  SPACE_DEFAULTS,
  type BodyCheck,
  type BodySetup,
  type Viewpoint,
} from './types.ts';

/** Mars's equatorial radius from the PCK (public/data/mars/ephemeris.json), for choosing distances. */
const MARS_RADIUS_KM = 3396.19;

const TEISSERENC_DE_BORT = { lonDeg: 45.0726, latDeg: 0.4335, diameterKm: 114.888 } as const;

const MARS_DISC: BodySetup = {
  ...BODY_DEFAULTS,
  epoch: 'full-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 40 * MARS_RADIUS_KM,
  fovDeg: 3.6,
  relief: false,
};

const PHOBOS_OVER_STICKNEY = {
  moon: 'phobos',
  lonDeg: -49,
  latDeg: 1,
  distanceKm: 60,
  mirrored: false,
} as const;

const PHOBOS_VIEW: BodySetup = {
  ...MARS_DISC,
  utc: '2026-01-26T08:00:00Z',
  fovDeg: 30,
  neighbour: PHOBOS_OVER_STICKNEY,
};

const MOON_BRIGHTNESS: BodyCheck = {
  kind: 'neighbour-brightness',
  name: 'Phobos\u2019s summed brightness',
  tolerance: 0.02,
};

const STICKNEY_WALLS: BodyCheck = {
  kind: 'neighbour-walls',
  name: 'Stickney\u2019s sunward wall',
  lonDeg: -49,
  latDeg: 1,
  diameterKm: 9,
  inner: [0.35, 0.6],
  brighter: 'east',
};

const MARS_DISC_MAGNITUDE: BodyCheck = {
  kind: 'disc-magnitude',
  name: 'whole-disc V magnitude',
  toleranceMag: 0.06,
};

const MARS_GAZETTEER_CHECKS: readonly BodyCheck[] = (
  [
    { name: 'Syrtis Major', lonDeg: 70, latDeg: 9.885, coreKm: 250, expect: 'darker' },
    { name: 'Hellas', lonDeg: 70, latDeg: -39.6672, coreKm: 400, expect: 'brighter' },
    { name: 'Arabia Terra', lonDeg: 5.7185, latDeg: 21.249, coreKm: 500, expect: 'brighter' },
  ] as const
).map((f) => ({ kind: 'feature', against: 'disc-median', ...f }));

export const viewpoints: readonly Viewpoint[] = [
  {
    ...SPACE_DEFAULTS,
    id: 'mars-teisserenc-de-bort',
    description:
      'Teisserenc de Bort crater (115 km, 0.4\u00b0N 45.1\u00b0E) on 26 January 2026, the Sun 11\u00b0 up in the west: Mars\u2019s terrain from its data site, lit by the fitted law. Its eastern inner wall faces the Sun and must be the brighter.',
    scene: 'mars',
    body: {
      ...BODY_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'mars-valles-tilted',
    description:
      'Looking north across Valles Marineris (Melas and Coprates Chasmata) from over 15\u00b0S 72\u00b0W, 250 km up and tilted 50\u00b0 towards the horizon, 26 January 2026. For eyes: the canyon\u2019s walls and depth should read in true scale.',
    scene: 'mars',
    body: {
      ...BODY_DEFAULTS,
      epoch: 'first-quarter-2026-01',
      vantage: { kind: 'over', lonDeg: -72, latDeg: -15 },
      distanceKm: MARS_RADIUS_KM + 250,
      fovDeg: 60,
      tiltDeg: 50,
    },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mars-orbit',
    description:
      'Orbit mode (?orbit=7) at its start, 26 January 2026: a random orbit around Mars at the lowest height its website terrain stays sharp from for this 1024-pixel view. For eyes.',
    scene: 'mars',
    body: { ...BODY_DEFAULTS, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mars-orbit-labels',
    description:
      'The orbit from over Valles Marineris heading north at the lowest sharp height, 26 January 2026, with the Gazetteer labels on. (Olympus Mons, the first choice, is on the night side then.) For eyes.',
    scene: 'mars',
    body: {
      ...BODY_DEFAULTS,
      epoch: 'first-quarter-2026-01',
      orbitFrom: { landmark: 'Valles Marineris', angleDeg: 0 },
      labels: true,
    },
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mars-from-earth',
    description:
      'Mars from Earth on 3 January 2026, near conjunction: the smooth ellipsoid with the W3 map, its whole-disc brightness against Mallama & Hilton (2018) Eq. 6, and the Gazetteer features Earth sees.',
    scene: 'mars',
    body: MARS_DISC,
    bodyChecks: [MARS_DISC_MAGNITUDE, ...MARS_GAZETTEER_CHECKS],
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mars-from-earth-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving mars-from-earth can see a mirrored Mars.',
    scene: 'mars',
    body: { ...MARS_DISC, mirrored: true },
    bodyChecks: [MARS_DISC_MAGNITUDE, ...MARS_GAZETTEER_CHECKS],
    negativeControl: true,
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'mars-phobos',
    description:
      'Phobos from 60 km over Stickney (1\u00b0N 49\u00b0W, the Gazetteer) on 26 January 2026 at 08:00 UTC, the Sun 24\u00b0 up in Stickney\u2019s west: Willner et al.\u2019s shape lit by Fornasier et al.\u2019s law. Its summed brightness against the law over its facets, and Stickney\u2019s sunward (east) inner wall the brighter.',
    scene: 'mars',
    body: { ...PHOBOS_VIEW },
    bodyChecks: [MOON_BRIGHTNESS, STICKNEY_WALLS],
  },
  {
    ...SPACE_DEFAULTS,
    id: 'mars-phobos-mirrored',
    description:
      'Negative control: the same view with Phobos\u2019s shape mirrored east-west. Stickney is then not at the Gazetteer\u2019s place, and the walls check must fail.',
    scene: 'mars',
    body: { ...PHOBOS_VIEW, neighbour: { ...PHOBOS_OVER_STICKNEY, mirrored: true } },
    bodyChecks: [MOON_BRIGHTNESS, STICKNEY_WALLS],
    negativeControl: true,
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'mars-app',
    description:
      'What the Mars page shows on load: Mars from Earth at the first-quarter date, its terrain from Mars\u2019s data site, north up, stars at physical exposure.',
    scene: 'mars',
    body: { ...BODY_DEFAULTS, epoch: 'first-quarter-2026-01', distanceKm: 4 * MARS_RADIUS_KM },
  },
];
