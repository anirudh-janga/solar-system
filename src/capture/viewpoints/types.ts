// Shared types and defaults for per-world viewpoint files (pure TypeScript, zero three.js).
import type { MoonVantage } from '../../core/api/geometry.ts';

export type HarnessSceneId =
  'empty' | 'depth-test-10m' | 'depth-test-coplanar' | 'stars' | 'stars-mirrored';

export type SceneId = HarnessSceneId | (string & {});

/** Epoch ids in public/data/moon/ephemeris.json, and in Mars's (docs/stories/SS-14.md W2). */
export type MoonEpochId = 'full-2026-01' | 'first-quarter-2026-01';

export interface BodySetup {
  readonly epoch: MoonEpochId;
  readonly vantage: MoonVantage;
  /** From the body's centre, km. */
  readonly distanceKm: number;
  /** Vertical field of view, degrees. */
  readonly fovDeg: number;
  /**
   * Pitch up from looking at the body's centre, towards north, degrees. 0 looks straight
   * down; near the ground, 80 looks across the terrain towards the horizon.
   */
  readonly tiltDeg: number;
  /** Orbit mode (docs/stories/SS-11b.md): the seed of a random orbit, shown at its start. */
  readonly orbitSeed: number | null;
  /**
   * The orbit from over the landmark, due north, at the lowest sharp height, shown `angleDeg`
   * along it. Null for no orbit.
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
  /** Relief (SS-8). Off for the smooth-sphere photometry checks. */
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
   * the point at `lonDeg`, `latDeg` of the moon's own frame, Mars's north up.
   */
  readonly neighbour: {
    readonly moon: 'phobos' | 'deimos';
    readonly lonDeg: number;
    readonly latDeg: number;
    readonly distanceKm: number;
    readonly mirrored: boolean;
  } | null;
}

export type BodyCheck =
  | {
      readonly kind: 'photometry';
      readonly name: string;
      readonly model: 'hapke' | 'even';
      readonly albedo: number;
      readonly tolerance: number;
      readonly minFraction: number;
      readonly limbInsetPx: number;
    }
  | {
      readonly kind: 'feature';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly coreKm: number;
      readonly against: readonly [number, number] | 'disc-median';
      readonly expect: 'brighter' | 'darker';
    }
  | {
      readonly kind: 'disc-magnitude';
      readonly name: string;
      readonly toleranceMag: number;
    }
  | {
      readonly kind: 'night';
      readonly name: string;
      readonly minDepthDeg: number;
      readonly minFraction: number;
    }
  | {
      readonly kind: 'seam';
      readonly name: string;
      readonly maxRatio: number;
    }
  | {
      readonly kind: 'walls';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly diameterKm: number;
      readonly inner: readonly [number, number];
      readonly brighter: 'west' | 'east';
    }
  | {
      readonly kind: 'neighbour-brightness';
      readonly name: string;
      readonly tolerance: number;
    }
  | {
      readonly kind: 'neighbour-walls';
      readonly name: string;
      readonly lonDeg: number;
      readonly latDeg: number;
      readonly diameterKm: number;
      readonly inner: readonly [number, number];
      readonly brighter: 'west' | 'east';
    }
  | {
      readonly kind: 'black';
      readonly name: string;
      readonly maxLevel: number;
    };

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

export interface SkyPointing {
  readonly raDeg: number;
  readonly decDeg: number;
  /** Vertical field of view, degrees. Celestial north is up. */
  readonly fovDeg: number;
}

export interface StarCheck {
  readonly name: string;
  readonly raDeg: number;
  readonly decDeg: number;
  readonly maxOffsetPx: number;
  readonly minPeak: number;
}

export interface Viewpoint {
  readonly id: string;
  readonly description: string;
  readonly scene: SceneId;
  readonly width: number;
  readonly height: number;
  readonly epoch: string | null;
  readonly camera: CameraPose | null;
  readonly reversedDepthBuffer: boolean;
  readonly background: Background;
  readonly sky: SkyPointing | null;
  readonly checks: readonly PixelCheck[];
  readonly starChecks: readonly StarCheck[];
  readonly body: BodySetup | null;
  readonly bodyChecks: readonly BodyCheck[];
  readonly negativeControl: boolean;
}

/** Depth-test colours, unlit, so the check depends on depth alone. */
export const DEPTH_TEST_FRONT = [0xd0, 0x40, 0x40] as const;
export const DEPTH_TEST_BACK = [0x40, 0xa0, 0xd0] as const;

/** Shared defaults for a 1024x1024 reversed-Z space viewpoint. */
export const SPACE_DEFAULTS = {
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

/** Shared defaults for a body viewpoint setup. */
export const BODY_DEFAULTS: BodySetup = {
  epoch: 'full-2026-01',
  vantage: { kind: 'earth' },
  distanceKm: 4 * 1737.4,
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

/** Collects viewpoints from module exports and rejects duplicate IDs. */
export function mergeViewpointSets(sets: readonly (readonly Viewpoint[])[]): readonly Viewpoint[] {
  const seen = new Set<string>();
  const all: Viewpoint[] = [];
  for (const list of sets) {
    for (const vp of list) {
      if (seen.has(vp.id)) {
        throw new Error(`Duplicate viewpoint id: "${vp.id}"`);
      }
      seen.add(vp.id);
      all.push(vp);
    }
  }
  return all;
}
