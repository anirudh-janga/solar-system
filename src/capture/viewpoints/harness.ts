// Plain harness viewpoints (clear, depth-buffer precision, and starfield checks).
import { raDecToScene } from '../../core/api/geometry.ts';
import {
  DEPTH_TEST_BACK,
  DEPTH_TEST_FRONT,
  SPACE_DEFAULTS,
  type CameraPose,
  type PixelCheck,
  type SkyPointing,
  type StarCheck,
  type Viewpoint,
} from './types.ts';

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

export const viewpoints: readonly Viewpoint[] = [
  {
    ...SPACE_DEFAULTS,
    id: 'clear',
    description:
      'The SS-1 clear colour. Proves the harness end to end: build, serve, WebGPU on SwiftShader, ready signal, capture, compare.',
    scene: 'empty',
    background: 'scaffold',
  },
  {
    ...SPACE_DEFAULTS,
    id: 'depth-reversed',
    description:
      'Two face-on quads 10 m apart seen from 10,000 km, reversed-Z (depth32float). The nearer quad must win, drawn first so a tie would lose.',
    scene: 'depth-test-10m',
    camera: DEPTH_TEST_CAMERA,
    background: 'scaffold',
    checks: [frontWins],
  },
  {
    ...SPACE_DEFAULTS,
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
    ...SPACE_DEFAULTS,
    id: 'depth-tie',
    description:
      'Tie control: the quads coplanar with reversed-Z. The later-drawn back quad must win, proving the front quad in depth-reversed wins by resolved depth, not by draw order.',
    scene: 'depth-test-coplanar',
    camera: DEPTH_TEST_CAMERA,
    background: 'scaffold',
    checks: [backWinsTies],
  },
  {
    ...SPACE_DEFAULTS,
    id: 'orion',
    description:
      'Orion from the Bright Star Catalogue, celestial north up. Seven bright stars must land where SIMBAD puts them: Betelgeuse upper left, Rigel lower right, the belt running Alnitak to Mintaka from east (left) to west.',
    scene: 'stars',
    camera: ORION_CAMERA,
    sky: ORION_SKY,
    starChecks: ORION_STARS,
  },
  {
    ...SPACE_DEFAULTS,
    id: 'orion-mirrored',
    description:
      'Negative control: the same view with the sky mirrored, as a determinant −1 axis mapping would do. The star checks must fail, proving orion can see a mirrored sky.',
    scene: 'stars-mirrored',
    camera: ORION_CAMERA,
    sky: ORION_SKY,
    starChecks: ORION_STARS,
    negativeControl: true,
  },
];
