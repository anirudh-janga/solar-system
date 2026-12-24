// The contract between the app in capture mode and the headless harness.
// The app sets window.__capture exactly once, after the frame's GPU work has completed.
import type { ReadinessState } from '../worlds/host';

export interface CaptureAdapter {
  readonly vendor: string;
  readonly architecture: string;
  readonly isFallbackAdapter: boolean;
}

export type CaptureReport =
  | {
      readonly status: 'ready';
      readonly viewpoint: string;
      /** Read back from the live renderer, not assumed. */
      readonly backend: 'webgpu' | 'other';
      readonly threeRevision: string;
      /** The scene pass's depth texture type, read back after rendering. */
      readonly sceneDepth: 'float32' | 'other';
      readonly adapter: CaptureAdapter;
      /** Drawing-buffer size in device pixels. */
      readonly canvas: { readonly width: number; readonly height: number };
      readonly devicePixelRatio: number;
      /** Mean of the decoded Moon albedo bytes (0-255), or null when the map was not loaded. */
      readonly albedoDecodedMean: number | null;
      /** Terrain tiles drawn once loading settled, or null without relief (SS-10). */
      readonly terrainTiles: number | null;
    }
  | { readonly status: 'refused'; readonly reason: string };

declare global {
  interface Window {
    __capture?: CaptureReport;
    /** Typed readiness state for interactive and capture verification. */
    __ready?: ReadinessState;
    /** Frames rendered by the interactive loop, read by tools/perf/alloc.ts. */
    __stats?: { frames: number };
  }
}
