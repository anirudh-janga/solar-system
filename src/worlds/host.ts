// Host contracts for the control-free shell: URL parameter parsing with extension points,
// pre-allocated clock slots, readiness & benchmark trace interfaces, and host injection hooks
// for navigation, gesture rigs, clock sources, state providers and system scenes.
import type { PerspectiveCamera, Scene } from 'three/webgpu';
import type { Stage, WorldId } from './stage';

/** All supported shell query parameters (modes are URL parameters only). */
export const SHELL_QUERY_PARAMS = [
  'world',
  'capture',
  'at',
  'orbit',
  'epoch',
  'preset',
  'speed',
  'exposure',
  'spectrum',
  'mode',
  'labels',
  'relief',
  'debug',
  'software',
] as const;

export interface ParsedShellParams {
  readonly world: WorldId | null;
  readonly capture: string | null;
  readonly at: string | null;
  readonly orbit: string | null;
  readonly epoch: string | null;
  readonly preset: string | null;
  readonly speed: number | null;
  readonly exposure: string | null;
  readonly spectrum: string | null;
  readonly mode: string | null;
  readonly labels: boolean;
  readonly reliefOff: boolean;
  readonly debug: boolean;
  readonly software: boolean;
  readonly raw: URLSearchParams;
  readonly extensions: Record<string, unknown>;
}

export type UrlParserExtension = (params: URLSearchParams) => Record<string, unknown>;

export function parseShellParams(
  search: string | URLSearchParams,
  extensions: readonly UrlParserExtension[] = [],
): ParsedShellParams {
  const raw = typeof search === 'string' ? new URLSearchParams(search) : search;
  const speedStr = raw.get('speed');
  const speedNum = speedStr !== null && speedStr !== '' ? Number(speedStr) : null;
  const speed = speedNum !== null && Number.isFinite(speedNum) && speedNum > 0 ? speedNum : null;
  const mergedExtensions: Record<string, unknown> = {};
  for (const ext of extensions) {
    Object.assign(mergedExtensions, ext(raw));
  }
  return {
    world: raw.get('world'),
    capture: raw.get('capture'),
    at: raw.get('at'),
    orbit: raw.get('orbit'),
    epoch: raw.get('epoch'),
    preset: raw.get('preset'),
    speed,
    exposure: raw.get('exposure'),
    spectrum: raw.get('spectrum'),
    mode: raw.get('mode'),
    labels: raw.has('labels') && raw.get('labels') !== '0' && raw.get('labels') !== 'off',
    reliefOff: raw.get('relief') === 'off',
    debug: raw.has('debug'),
    software: raw.has('software'),
    raw,
    extensions: mergedExtensions,
  };
}

/**
 * Host-owned Float64Array slot layout passed to `Stage.frame(clock)` and hooks.
 * Allocated once at setup so the per-frame callback never allocates.
 */
export const CLOCK_SLOT_TIME_MS = 0;
export const CLOCK_SLOT_DELTA_MS = 1;
export const CLOCK_SLOT_PREV_MS = 2;
export const CLOCK_SLOT_SIM_SPEED = 3;
export const CLOCK_SLOT_COUNT = 4;

export function allocateClockSlots(initialSpeed = 1): Float64Array {
  const slots = new Float64Array(CLOCK_SLOT_COUNT);
  slots[CLOCK_SLOT_PREV_MS] = -1;
  slots[CLOCK_SLOT_SIM_SPEED] = initialSpeed;
  return slots;
}

/** Typed readiness state published by the shell once the first frame or refusal settles. */
export interface ReadinessState {
  readonly status: 'booting' | 'ready' | 'refused';
  readonly worldId: WorldId | null;
  readonly viewpointId: string | null;
  readonly reason?: string;
}

/** Reusable zero-allocation benchmark trace hook invoked once per rendered frame. */
export interface BenchmarkTraceHook {
  onFrame(frameIndex: number, clock: Float64Array, cpuWorkMs: number): void;
}

/** Replaceable clock hook for driving simulation time or replaying fixed traces. */
export interface ClockHook {
  step(nowMs: number, clock: Float64Array): void;
}

/** Replaceable gesture/camera rig hook. */
export interface GestureRigHook {
  update(clock: Float64Array): void;
  dispose?(): void;
}

/** Host injection point for direct navigation (e.g., fly-to-body, zoom-out-level). */
export interface NavigationHook {
  focusWorld?(id: WorldId): void;
  stepOut?(): void;
}

/** Host injection point for external state providers (clock, exposure, selection). */
export interface StateProvider {
  readonly id: string;
  read?(out: Float64Array): void;
}

/** Host injection point for a multi-body system scene. */
export interface SystemSceneProvider {
  attach?(scene: Scene, camera: PerspectiveCamera, stage: Stage): void;
}

export interface HostInjection {
  readonly clock?: ClockHook;
  readonly gestureRig?: GestureRigHook;
  readonly benchmark?: BenchmarkTraceHook;
  readonly navigation?: NavigationHook;
  readonly stateProviders?: readonly StateProvider[];
  readonly systemScene?: SystemSceneProvider;
  readonly urlExtensions?: readonly UrlParserExtension[];
}
