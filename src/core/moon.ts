// The Moon's geometry at an epoch, from the SS-5 manifest (public/data/moon/ephemeris.json).
//
// Frames. The body-fixed frame is MOON_ME (mean Earth/polar axis): +x towards longitude 0 on
// the equator, +z towards the north pole, longitudes planetocentric and east-positive. The
// manifest's `j2000ToBodyFixed` is SPICE's pxform("J2000", "MOON_ME") at the epoch, row-major,
// so body = M · j2000 and, M being a rotation, j2000 = Mᵀ · body. Scene axes come from
// core/frames.ts. The Moon's centre is the scene origin.
import { ICRF_TO_SCENE } from './frames.ts';
import { requireFinite, requireInRange, requirePositive } from './validate.ts';

export type Vec3 = readonly [number, number, number];
export type Mat3Rows = readonly [Vec3, Vec3, Vec3];

/** One epoch of the manifest. Directions are unit vectors in J2000, from the Moon's centre. */
export interface MoonEpoch {
  readonly id: string;
  readonly utc: string;
  readonly phaseAngleDeg: number;
  readonly sunDirectionJ2000: Vec3;
  readonly sunDistanceKm: number;
  readonly earthDirectionJ2000: Vec3;
  readonly earthDistanceKm: number;
  readonly j2000ToBodyFixed: Mat3Rows;
  /** pxform("J2000", "IAU_EARTH") when Earth's light left for the Moon (SS-13c), row-major. */
  readonly j2000ToEarthFixed: Mat3Rows;
  /** Earth's own distance from the Sun then, km. */
  readonly earthSunDistanceKm: number;
}

export interface MoonEphemeris {
  readonly body: {
    readonly radiiKm: Vec3;
    readonly bodyFixedFrame: string;
    /** gm_de440.tpc BODY301_GM, km³/s². */
    readonly gmKm3PerS2: number;
  };
  readonly epochs: readonly MoonEpoch[];
  /** pck00011.tpc BODY399_RADII, km (docs/stories/SS-13b.md). */
  readonly earth: { readonly radiiKm: Vec3 };
}

/** Body-fixed unit vector for planetocentric, east-positive longitude and latitude. */
export function lonLatToBodyFixed(lonDeg: number, latDeg: number): [number, number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
}

/** What the frame helpers need of an epoch: any world's (core/mars.ts MarsEpoch too). */
export type Oriented = Pick<MoonEpoch, 'j2000ToBodyFixed'>;

/** j2000 = Mᵀ · body. */
export function bodyFixedToJ2000(epoch: Oriented, v: Vec3): [number, number, number] {
  const m = epoch.j2000ToBodyFixed;
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
}

export function j2000ToScene(v: Vec3): [number, number, number] {
  const s = ICRF_TO_SCENE;
  return [
    s[0] * v[0] + s[1] * v[1] + s[2] * v[2],
    s[3] * v[0] + s[4] * v[1] + s[5] * v[2],
    s[6] * v[0] + s[7] * v[1] + s[8] * v[2],
  ];
}

/**
 * Row-major 3x3 rotation taking body-fixed vectors to scene vectors: S · Mᵀ. The Moon mesh's
 * object space is the body-fixed frame, so this is its model matrix.
 */
export function bodyFixedToSceneMatrix(epoch: Oriented): number[] {
  const out: number[] = [];
  const columns = [
    j2000ToScene(bodyFixedToJ2000(epoch, [1, 0, 0])),
    j2000ToScene(bodyFixedToJ2000(epoch, [0, 1, 0])),
    j2000ToScene(bodyFixedToJ2000(epoch, [0, 0, 1])),
  ] as const;
  for (let row = 0; row < 3; row++) {
    for (const column of columns) out.push(column[row] ?? 0);
  }
  return out;
}

/** Where a camera looks at the Moon from: Earth's direction at the epoch, or over a point. */
export type MoonVantage =
  | { readonly kind: 'earth' }
  | { readonly kind: 'over'; readonly lonDeg: number; readonly latDeg: number };

export interface MoonViewPose {
  /** Scene km. The camera looks at the Moon's centre, the origin. */
  readonly position: [number, number, number];
  /** The Moon's north pole in scene axes, so lunar north is up on screen. */
  readonly up: [number, number, number];
}

export function moonViewPose(
  epoch: Oriented & Pick<MoonEpoch, 'earthDirectionJ2000'>,
  vantage: MoonVantage,
  distanceKm: number,
): MoonViewPose {
  requirePositive('distanceKm', distanceKm);
  if (vantage.kind === 'over') {
    requireFinite('lonDeg', vantage.lonDeg);
    requireInRange('latDeg', vantage.latDeg, -90, 90);
  }
  const direction =
    vantage.kind === 'earth'
      ? epoch.earthDirectionJ2000
      : bodyFixedToJ2000(epoch, lonLatToBodyFixed(vantage.lonDeg, vantage.latDeg));
  const [x, y, z] = j2000ToScene(direction);
  return {
    position: [x * distanceKm, y * distanceKm, z * distanceKm],
    up: j2000ToScene(bodyFixedToJ2000(epoch, [0, 0, 1])),
  };
}

/** The steepest a camera may pitch up from looking straight down, degrees. */
export const MAX_TILT_DEG = 85;

/**
 * How far a camera looking at the Moon's centre from `distanceKm` may pitch up towards the
 * horizon, degrees: until the view's centre reaches the horizon of a sphere through the ground
 * beneath it, `groundRadiusKm`, and never past MAX_TILT_DEG. Far away that is a few degrees, so
 * the Moon stays in view; near the ground it is almost level.
 */
export function maxTiltDeg(distanceKm: number, groundRadiusKm: number): number {
  const horizon = (Math.asin(Math.min(1, groundRadiusKm / distanceKm)) * 180) / Math.PI;
  return Math.min(MAX_TILT_DEG, horizon);
}

export function findEpoch(ephemeris: MoonEphemeris, id: string): MoonEpoch {
  const epoch = ephemeris.epochs.find((e) => e.id === id);
  if (epoch === undefined) throw new Error(`no Moon epoch "${id}" in the manifest`);
  return epoch;
}
