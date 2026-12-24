// Canonical capture viewpoints for the Moon.
import {
  BODY_DEFAULTS,
  SPACE_DEFAULTS,
  type BodyCheck,
  type BodySetup,
  type Viewpoint,
} from './types.ts';

/** The Moon's radius from the PCK (public/data/moon/ephemeris.json), for choosing distances. */
const MOON_RADIUS_KM = 1737.4;

/** Four radii from the centre with a 40° field: the disc fills about 70% of the frame height. */
const MOON_SETUP: BodySetup = {
  ...BODY_DEFAULTS,
  distanceKm: 4 * MOON_RADIUS_KM,
};

/**
 * I/F at the map's standard geometry (i = g = 60°, e = 0°): about the median 1° tile's,
 * 0.038891 (public/data/moon/hapke.json medianAtStandard).
 */
const UNIFORM_ALBEDO = 0.0389;

/**
 * IAU Gazetteer features (test/fixtures/iau-gazetteer-moon.json).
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

const NIGHT_DEPTH_WITH_RELIEF_DEG = 6.5;

/** Albategnius (test/fixtures/iau-gazetteer-moon.json): 7° of sun elevation at first quarter. */
const ALBATEGNIUS = { lonDeg: 4.0092, latDeg: -11.24, diameterKm: 130.84 } as const;

/** Natural detail varies; a seam doubles the step or worse. */
const SEAM_CHECK: BodyCheck = { kind: 'seam', name: 'no line at ±180°', maxRatio: 1.5 };

export const viewpoints: readonly Viewpoint[] = [
  {
    ...SPACE_DEFAULTS,
    id: 'moon-full',
    description:
      'The full Moon of 2026-01-03 seen from Earth, lunar north up. Tycho, Copernicus and Aristarchus must be bright, Mare Crisium and the Apollo 11 site dark, each where the IAU Gazetteer puts it.',
    scene: 'moon',
    body: MOON_SETUP,
    bodyChecks: GAZETTEER_CHECKS,
  },
  {
    ...SPACE_DEFAULTS,
    id: 'moon-full-mirrored',
    description:
      'Negative control: the same view with the map mirrored east–west. The Gazetteer checks must fail, proving moon-full can see a mirrored Moon.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, mirrored: true },
    bodyChecks: GAZETTEER_CHECKS,
    negativeControl: true,
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'uniform-ls-full',
    description:
      'A uniform Moon (the median tile\u2019s reflectance and Hapke parameters) at the full-Moon geometry. Every pixel must match Hapke from core/hapke.ts: nearly flat to the limb, with the opposition surge.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, albedo: { uniform: UNIFORM_ALBEDO } },
    bodyChecks: [photometry('Hapke per pixel')],
  },
  {
    ...SPACE_DEFAULTS,
    id: 'uniform-lambert-full',
    description:
      'Negative control: the uniform Moon shaded by Lambert, equal to Hapke at the disc centre at zero phase. The photometry check must fail, proving it can tell the two apart.',
    scene: 'moon',
    body: { ...MOON_SETUP, relief: false, albedo: { uniform: UNIFORM_ALBEDO }, shading: 'lambert' },
    bodyChecks: [photometry('Hapke per pixel')],
    negativeControl: true,
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'uniform-relief-full',
    description:
      'The uniform Moon with LOLA relief at full phase. Hapke with sun and view almost aligned barely depends on the surface normal, so the relief must nearly vanish: the smooth-sphere prediction still holds within 2 levels on 95% of the disc.',
    scene: 'moon',
    body: { ...MOON_SETUP, albedo: { uniform: UNIFORM_ALBEDO } },
    bodyChecks: [photometry('relief vanishes at full phase', 'hapke', 0.95, 8)],
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'moon-orbit',
    description:
      'Orbit mode (?orbit=7) at first quarter. Check the foreground relief and horizon profile.',
    scene: 'moon',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01', orbitSeed: 7 },
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'moon-earth',
    description:
      'Earth from the Moon at first quarter, through a 2.4\u00b0 field so it fills the view: its face as Himawari-9 and GOES-18 measured it at 2026-01-26 05:00 UTC, half lit, Asia and Australia in the afternoon (docs/stories/SS-13c.md). For eyes.',
    scene: 'moon',
    body: {
      ...MOON_SETUP,
      epoch: 'first-quarter-2026-01',
      fovDeg: 2.4,
      lookAtEarth: true,
      relief: false,
    },
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'moon-seam',
    description:
      'The ±180° meridian from over 165°E 25°N, unlit albedo, so the wrap crosses 2x2 pixel quads the way it does for anyone orbiting. The texture wrap must leave no line.',
    scene: 'moon',
    body: { ...MOON_SETUP, vantage: { kind: 'over', lonDeg: 165, latDeg: 25 }, shading: 'albedo' },
    bodyChecks: [SEAM_CHECK],
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'app',
    description:
      'What the interactive app shows on load: the first-quarter Moon from Earth, lunar north up, stars at physical exposure (so none show).',
    scene: 'moon',
    body: { ...MOON_SETUP, epoch: 'first-quarter-2026-01' },
  },
];
