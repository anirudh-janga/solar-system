// What a world module hands the shared shell (src/main.ts): its scene, camera, bounds,
// orbit rules, labels, and optional per-frame update hook. One module per world builds it
// (src/worlds/<id>.ts), loaded lazily as its own chunk via src/worlds/registry.ts.
import { Object3D, PerspectiveCamera, Scene, type UniformNode } from 'three/webgpu';
import type { CameraPose, Viewpoint } from '../capture/viewpoints/types';
import type { Labels, Landmark } from '../scenes/labels';
import { siteUrl } from '../site';

export type WorldId = string;

/** Pure, independently importable metadata for a world (zero three.js imports). */
export interface WorldMeta {
  readonly id: WorldId;
  readonly title: string;
  readonly defaultViewpointId: string;
  readonly ariaLabel?: string;
  readonly defaultPose?: CameraPose;
}

/** Per-world orbit and zoom behaviour, replacing world-name switches in main.ts. */
export interface OrbitRules {
  /** Use altitude-scaled manual zoom instead of OrbitControls' built-in zoom. */
  readonly altitudeZoom: boolean;
  /** Fixed minimum clearance above the surface (km), or null to use the sharpness-based floor. */
  readonly minClearanceHeightKm: number | null;
  /** Preferred start height (km) when entering orbit from a distant view; null keeps current height. */
  readonly startHeightKm: number | null;
  /** Fixed [minKm, maxKm] height range for seeded orbits; null uses the sharpness-based range. */
  readonly seededHeightRangeKm: readonly [number, number] | null;
}

export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** For world scenes: the radius orbit limits and fitting use, km. */
  readonly radiusKm: number | null;
  /** The highest ground above `radiusKm`, km: the floor where no terrain is under the camera. */
  readonly highestPointKm: number;
  /** Physical star exposure follows the pixel's solid angle, so it changes on resize. */
  readonly starExposure: UniformNode<'float', number> | null;
  /** The page's exposure over core/photometry.ts's EXPOSURE (Mercury's, W7); 1 if absent. */
  readonly exposureScale?: number;
  readonly albedoDecodedMean: number | null;
  /**
   * What orbit mode needs: the world's GM and the Sun's direction (scene), the optional albedo
   * texel size for sharpness-based orbit floors, and Earth's centre (scene, km) for the earthrise
   * tilt (docs/stories/SS-11e.md), where Earth is the world's neighbour.
   */
  readonly orbitInputs: {
    readonly gmKm3PerS2: number;
    readonly sun: readonly [number, number, number];
    readonly albedoTexelKm?: number | null;
    readonly earth: readonly [number, number, number] | null;
  } | null;
  /** Optional world-specific orbit and manual zoom rules. */
  readonly orbitRules?: OrbitRules;
  /** Landmark labels (docs/stories/SS-15.md), and the landmarks with the body-to-scene rotation. */
  readonly labels: Labels | null;
  readonly landmarks: readonly Landmark[];
  readonly bodyToScene: readonly number[] | null;
  /**
   * Optional allocation-free per-frame update hook. `clock` is a host-owned Float64Array
   * allocated once at setup (see ClockSlots in host.ts).
   */
  frame?(clock: Float64Array): void;
  /** Optional resource cleanup when switching worlds or tearing down. */
  dispose?(): void;
}

/** What building a stage needs from the app. */
export interface StageContext {
  readonly viewpoint: Viewpoint;
  readonly reversedDepth: boolean;
  readonly maxAnisotropy: number;
  /** `?capture=<id>`, or null in interactive use. */
  readonly captureId: string | null;
  readonly params: URLSearchParams;
}

export interface WorldBounds {
  readonly radiusKm: number;
  readonly highestPointKm: number;
}

export interface WorldFrameOut {
  /** Pre-allocated scratch storage owned by the host so update() never allocates. */
  readonly values: Float64Array;
}

/**
 * Frozen lazy world factory contract for new worlds. Host owns camera, clock slots,
 * focus, request and ready flags; build(context) returns the scene group, bounds,
 * allocation-free update(clock, out) and dispose().
 */
export interface WorldBuildResult {
  readonly group: Object3D;
  readonly bounds: WorldBounds;
  update(clock: Float64Array, out: WorldFrameOut): void;
  dispose(): void;
}

export interface WorldFactory {
  readonly meta: WorldMeta;
  build(context: StageContext): Promise<WorldBuildResult>;
}

/** Shape a world module (`src/worlds/<id>.ts`) may export. */
export interface WorldModule {
  readonly createStage?: (context: StageContext) => Promise<Stage>;
  readonly factory?: WorldFactory;
}

/** Adapts a `WorldFactory` to the host `Stage` interface using host-allocated frame scratch. */
export async function wrapWorldFactory(
  factory: WorldFactory,
  context: StageContext,
): Promise<Stage> {
  const built = await factory.build(context);
  const scene = new Scene();
  scene.add(built.group);
  const camera = createCamera(context.viewpoint.camera ?? factory.meta.defaultPose ?? null);
  const out: WorldFrameOut = { values: new Float64Array(8) };
  return {
    scene,
    camera,
    radiusKm: built.bounds.radiusKm,
    highestPointKm: built.bounds.highestPointKm,
    starExposure: null,
    albedoDecodedMean: null,
    orbitInputs: null,
    labels: null,
    landmarks: [],
    bodyToScene: null,
    frame(clock: Float64Array): void {
      built.update(clock, out);
    },
    dispose(): void {
      built.dispose();
    },
  };
}

export async function loadJson<T>(path: string): Promise<T> {
  const response = await fetch(siteUrl(path));
  if (!response.ok) throw new Error(`${path} failed to load: HTTP ${response.status}`);
  return (await response.json()) as T;
}

export function createCamera(pose: CameraPose | null): PerspectiveCamera {
  if (pose === null) return new PerspectiveCamera(50, 1, 0.1, 10);
  const camera = new PerspectiveCamera(pose.fovDeg, 1, pose.near, pose.far);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(...pose.target);
  return camera;
}

/**
 * `?at=lon,lat,height,tilt`: start over any place instead of the page's view. Longitude and
 * latitude in degrees (east-positive, planetocentric), height in km above `radiusKm`, tilt in
 * degrees from straight down towards the world's north. Works with `?capture=<id>` too.
 */
export function placedAt(
  viewpoint: Viewpoint,
  params: URLSearchParams,
  radiusKm: number,
): Viewpoint {
  const at = params.get('at');
  if (at === null || viewpoint.body === null) return viewpoint;
  const [lonDeg, latDeg, heightKm, tiltDeg] = at.split(',').map(Number);
  if ([lonDeg, latDeg, heightKm].some((v) => v === undefined || !Number.isFinite(v))) {
    throw new Error(`?at= needs lon,lat,height[,tilt], got "${at}"`);
  }
  return {
    ...viewpoint,
    body: {
      ...viewpoint.body,
      vantage: { kind: 'over', lonDeg: lonDeg ?? 0, latDeg: latDeg ?? 0 },
      distanceKm: radiusKm + (heightKm ?? 0),
      fovDeg: 60,
      tiltDeg: Number.isFinite(tiltDeg) ? (tiltDeg ?? 0) : 0,
    },
  };
}
