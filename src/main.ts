import {
  Color,
  FloatType,
  PerspectiveCamera,
  Quaternion,
  REVISION,
  RenderPipeline,
  Scene,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { pass } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CaptureReport } from './capture/protocol';
import { findViewpoint } from './capture/viewpoints/index';
import type { Viewpoint } from './capture/viewpoints/types';
import { maxTiltDeg, METRE } from './core/api/geometry';
import {
  orbitHeading,
  randomOrbit,
  seededRandom,
  sharpHeightKm,
  upAndNorth,
  zoomHeightKm,
  type Orbit,
} from './core/api/orbit';
import { physicalStarExposure, pixelSolidAngle } from './core/api/photometry';
import { decideSupport, refusalMessages, type Refusal } from './core/api/platform';
import { installErrorReporting, watchDevice } from './debug/errors';
import { DebugOverlay } from './debug/overlay';
import { describeAdapter, logAdapter, probeAdapter, requestDevice } from './gpu/adapter';
import { createRenderer, isWebGPUBackend, WebGL2FallbackError } from './gpu/renderer';
import { createDepthTestScene } from './scenes/depthTest';
import { OrbitFlight } from './scenes/orbitFlight';
import { createStarMesh, loadStarField, NOMINAL_STAR_EXPOSURE, STAR_BOOST } from './scenes/stars';
import {
  allocateClockSlots,
  CLOCK_SLOT_DELTA_MS,
  CLOCK_SLOT_PREV_MS,
  CLOCK_SLOT_TIME_MS,
  parseShellParams,
  type HostInjection,
  type ReadinessState,
} from './worlds/host';
import { getWorld, hasWorld, loadWorldStage } from './worlds/registry';
import { createCamera, type Stage, type StageContext } from './worlds/stage';

/**
 * Scaffolding colour: deliberately not black and not three.js's default, so a successful
 * clear can never be mistaken for a blank or failed canvas. Kept for the harness and depth
 * viewpoints; everything that shows space uses true black.
 */
export const SCAFFOLD_COLOUR = '#1b3a5c';
/** Space is true black, and nothing here adds light it did not come by honestly. */
export const SPACE_COLOUR = '#000000';

/** Sharper than 2x costs fill rate for detail nobody can see. */
const MAX_PIXEL_RATIO = 2;

/** Orbit limits, in the world's radii from its centre. */
const MIN_DISTANCE_RADII = 1.12;
const MAX_DISTANCE_RADII = 60;
/** On load the disc spans this fraction of the screen's shorter side. */
const FIT_FRACTION = 0.8;

/** Largest size a measured sample may take on screen in orbit mode, in device pixels. */
const ORBIT_MAX_PX_PER_SAMPLE = 3;
/** Altitude zoom scale: 500 px doubles altitude. */
const ORBIT_WHEEL_PER_PIXEL = Math.LN2 / 500;
/** Dragging the full height of the screen tilts the view this far, degrees. */
const TILT_PER_SCREEN_DEG = 120;

const HARNESS_SCENES = new Set([
  'empty',
  'depth-test-10m',
  'depth-test-coplanar',
  'stars',
  'stars-mirrored',
]);

/** A frame counter the allocation test reads. A number property: incrementing never allocates. */
const stats = { frames: 0 };
window.__stats = stats;

function setReadyState(state: ReadinessState): void {
  window.__ready = state;
  if (state.status === 'ready') {
    document.documentElement.dataset['ready'] = 'true';
  }
}

function withoutReliefIfAsked(
  viewpoint: Viewpoint | undefined,
  reliefOff: boolean,
): Viewpoint | undefined {
  if (!reliefOff || viewpoint?.body == null) return viewpoint;
  return { ...viewpoint, body: { ...viewpoint.body, relief: false } };
}

function showRefusal(
  refusal: Refusal,
  report: (result: CaptureReport) => void,
  worldId: string | null,
  viewpointId: string | null,
): void {
  const { title, detail } = refusalMessages[refusal];
  document.getElementById('app')?.remove();
  const panel = document.getElementById('unsupported');
  const heading = panel?.querySelector('h1');
  const text = panel?.querySelector('p');
  if (panel && heading && text) {
    heading.textContent = title;
    text.textContent = detail;
    panel.dataset['refusal'] = refusal;
    panel.hidden = false;
  }
  console.warn(`[gpu] refused: ${refusal}`);
  setReadyState({ status: 'refused', worldId, viewpointId, reason: refusal });
  report({ status: 'refused', reason: refusal });
}

function showRouteError(
  reason: string,
  report: (result: CaptureReport) => void,
  worldId: string | null,
  viewpointId: string | null,
): void {
  document.getElementById('app')?.remove();
  const panel = document.getElementById('unsupported');
  const heading = panel?.querySelector('h1');
  const text = panel?.querySelector('p');
  if (panel && heading && text) {
    heading.textContent = 'Route not found';
    text.textContent = reason;
    panel.dataset['refusal'] = 'unknown-route';
    panel.hidden = false;
  }
  console.error(`[route] ${reason}`);
  setReadyState({ status: 'refused', worldId, viewpointId, reason });
  report({ status: 'refused', reason });
}

async function createHarnessStage(context: StageContext): Promise<Stage> {
  const { viewpoint, reversedDepth } = context;
  const plain = (scene: Scene): Stage => ({
    scene,
    camera: createCamera(viewpoint.camera),
    radiusKm: null,
    highestPointKm: 0,
    starExposure: null,
    albedoDecodedMean: null,
    orbitInputs: null,
    labels: null,
    landmarks: [],
    bodyToScene: null,
  });
  switch (viewpoint.scene) {
    case 'empty':
      return plain(new Scene());
    case 'depth-test-10m':
      return plain(createDepthTestScene(10 * METRE));
    case 'depth-test-coplanar':
      return plain(createDepthTestScene(0));
    case 'stars':
    case 'stars-mirrored': {
      const scene = new Scene();
      const mirrored = viewpoint.scene === 'stars-mirrored';
      const field = await loadStarField();
      scene.add(
        createStarMesh(field, { reversedDepth, mirrored, exposure: NOMINAL_STAR_EXPOSURE }),
      );
      return plain(scene);
    }
    default:
      throw new Error(`Unexpected harness scene: ${viewpoint.scene}`);
  }
}

async function createStage(context: StageContext): Promise<Stage> {
  if (HARNESS_SCENES.has(context.viewpoint.scene)) {
    return createHarnessStage(context);
  }
  return loadWorldStage(context.viewpoint.scene, context);
}

export async function startShell(host: HostInjection = {}): Promise<void> {
  const shellParams = parseShellParams(location.search, host.urlExtensions);
  const captureId = shellParams.capture;
  const debug = shellParams.debug;

  const report = (result: CaptureReport): void => {
    // The first report wins: a later error must not overwrite a refusal, or vice versa.
    if (captureId !== null && window.__capture === undefined) window.__capture = result;
  };

  installErrorReporting((message) => {
    setReadyState({
      status: 'refused',
      worldId: shellParams.world,
      viewpointId: captureId,
      reason: message,
    });
    report({ status: 'refused', reason: message });
  });

  setReadyState({ status: 'booting', worldId: shellParams.world, viewpointId: captureId });

  let viewpoint: Viewpoint | undefined;
  let activeWorldId: string | null = null;
  let activeTitle = 'Solar System';
  let activeAriaLabel = 'Solar System';

  if (captureId !== null) {
    viewpoint = findViewpoint(captureId);
    if (viewpoint === undefined) {
      showRouteError(`unknown viewpoint: ${captureId}`, report, null, captureId);
      return;
    }
    const worldEntry = getWorld(viewpoint.scene);
    if (worldEntry !== undefined) {
      activeWorldId = worldEntry.id;
      activeTitle = worldEntry.title;
      activeAriaLabel = worldEntry.ariaLabel ?? worldEntry.title;
    }
  } else if (shellParams.world === null) {
    const { mountHomePage } = await import('./ui/home');
    mountHomePage();
    return;
  } else {
    const requestedWorld = shellParams.world;
    if (!hasWorld(requestedWorld)) {
      showRouteError(`unknown world: ${requestedWorld}`, report, requestedWorld, null);
      return;
    }
    const worldEntry = getWorld(requestedWorld);
    if (worldEntry === undefined) {
      showRouteError(`unknown world: ${requestedWorld}`, report, requestedWorld, null);
      return;
    }
    activeWorldId = worldEntry.id;
    activeTitle = worldEntry.title;
    activeAriaLabel = worldEntry.ariaLabel ?? worldEntry.title;
    viewpoint = withoutReliefIfAsked(
      findViewpoint(worldEntry.defaultViewpointId),
      shellParams.reliefOff,
    );
    if (viewpoint === undefined) {
      showRouteError(
        `unknown default viewpoint "${worldEntry.defaultViewpointId}" for world "${requestedWorld}"`,
        report,
        requestedWorld,
        worldEntry.defaultViewpointId,
      );
      return;
    }
  }

  // The approximation is never checked against anything (docs/stories/SS-10b.md).
  if (
    captureId !== null &&
    shellParams.raw.get('detail') === 'approx' &&
    (viewpoint.bodyChecks.length > 0 ||
      viewpoint.checks.length > 0 ||
      viewpoint.starChecks.length > 0)
  ) {
    report({ status: 'refused', reason: 'the approximation is never used in a checked capture' });
    setReadyState({
      status: 'refused',
      worldId: activeWorldId,
      viewpointId: viewpoint.id,
      reason: 'the approximation is never used in a checked capture',
    });
    return;
  }

  document.title = `${activeTitle} · Solar System`;

  // Headless captures run on SwiftShader, a software adapter. Never allowed by default:
  // only in capture mode or with an explicit `?software`.
  const allowSoftwareAdapter = captureId !== null || shellParams.software;

  const probe = await probeAdapter(allowSoftwareAdapter);
  const decision = decideSupport(probe.facts);
  if (!decision.ok || probe.adapter === null) {
    showRefusal(decision.ok ? 'no-adapter' : decision.refusal, report, activeWorldId, viewpoint.id);
    return;
  }

  logAdapter(probe.adapter);
  const device = await requestDevice(probe.adapter);
  watchDevice(device);
  const canvas = document.getElementById('app') as HTMLCanvasElement;
  canvas.setAttribute('aria-label', activeAriaLabel);

  let renderer: WebGPURenderer;
  try {
    renderer = await createRenderer({
      canvas,
      device,
      antialias: true,
      reversedDepthBuffer: viewpoint.reversedDepthBuffer,
      trackTimestamp: debug,
    });
  } catch (error) {
    if (error instanceof WebGL2FallbackError) {
      showRefusal('webgl2-fallback', report, activeWorldId, viewpoint.id);
      return;
    }
    throw error;
  }

  const background = viewpoint.background === 'space' ? SPACE_COLOUR : SCAFFOLD_COLOUR;
  renderer.setClearColor(new Color(background), 1);
  const stage = await createStage({
    viewpoint,
    reversedDepth: viewpoint.reversedDepthBuffer,
    maxAnisotropy: renderer.getMaxAnisotropy(),
    captureId,
    params: shellParams.raw,
  });
  const { scene, camera, starExposure } = stage;
  host.systemScene?.attach?.(scene, camera, stage);

  /** 1 at physical exposure, STAR_BOOST with the labelled boost on. */
  const starBoost = new Float64Array([viewpoint.body?.stars === 'boosted' ? STAR_BOOST : 1]);

  // Render through a scene pass, never renderer.render(). In three r184 the default path
  // draws the scene into an intermediate target for sRGB output whose depth is always
  // depth24plus, even with reversed-Z on, which throws away reversed-Z's precision.
  // PassNode switches its depth to float under reversed-Z (docs/stories/SS-3.md).
  const scenePass = pass(scene, camera);
  const pipeline = new RenderPipeline(renderer, scenePass);

  const resize = (): void => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    stage.labels?.setViewport(height, camera.fov);
    if (starExposure !== null) {
      starExposure.value =
        physicalStarExposure(pixelSolidAngle(camera.fov, height)) *
        (starBoost[0] ?? 1) *
        (stage.exposureScale ?? 1);
    }
  };

  if (captureId !== null) {
    // Capture mode: exactly one frame, no clock, no controls. Ready means the GPU has
    // finished it and the compositor has had a chance to present it.
    resize();
    const orbitSeed = viewpoint.body?.orbitSeed ?? null;
    if (orbitSeed !== null) seededOrbitFlight(stage, camera, canvas.height, orbitSeed);
    const orbitFrom = viewpoint.body?.orbitFrom ?? null;
    if (orbitFrom !== null) {
      const minHeight = minimumOrbitHeightKm(stage, camera, canvas.height);
      const orbit =
        minHeight === null ? null : orbitOverLandmark(stage, orbitFrom.landmark, minHeight);
      if (orbit !== null && stage.radiusKm !== null) {
        new OrbitFlight(
          camera,
          { ...orbit, theta0: (orbitFrom.angleDeg * Math.PI) / 180 },
          stage.radiusKm,
          false,
          stage.orbitInputs?.earth ?? null,
        );
      }
    }
    pipeline.render();
    await device.queue.onSubmittedWorkDone();
    await new Promise(requestAnimationFrame);
    const { vendor, architecture, isFallbackAdapter } = describeAdapter(probe.adapter);
    setReadyState({ status: 'ready', worldId: activeWorldId, viewpointId: viewpoint.id });
    report({
      status: 'ready',
      viewpoint: viewpoint.id,
      backend: isWebGPUBackend(renderer) ? 'webgpu' : 'other',
      threeRevision: REVISION,
      sceneDepth: scenePass.renderTarget.depthTexture?.type === FloatType ? 'float32' : 'other',
      adapter: { vendor, architecture, isFallbackAdapter },
      canvas: { width: canvas.width, height: canvas.height },
      devicePixelRatio: window.devicePixelRatio,
      albedoDecodedMean: stage.albedoDecodedMean,
      terrainTiles: null,
    });
    return;
  }

  const controls = new OrbitControls(camera, canvas);
  const useAltitudeZoom = stage.orbitRules?.altitudeZoom === true && stage.radiusKm !== null;
  controls.enableZoom = !useAltitudeZoom;
  if (viewpoint.camera !== null) controls.target.set(...viewpoint.camera.target);
  /** Pitch applied after the controls aim at the target. */
  let tilt = new Quaternion();
  if (stage.radiusKm !== null) {
    // Fit the disc to the screen's shorter side, keeping the viewpoint's direction; `?at=`
    // keeps the height it asked for.
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, aspect);
    const distance = stage.radiusKm / Math.sin(Math.atan(FIT_FRACTION * tanHalf));
    if (shellParams.at === null) camera.position.setLength(distance);
    const fixedClearance = stage.orbitRules?.minClearanceHeightKm ?? null;
    controls.minDistance =
      fixedClearance !== null
        ? stage.radiusKm + fixedClearance
        : Math.max(MIN_DISTANCE_RADII * stage.radiusKm, stage.radiusKm + stage.highestPointKm + 25);
    controls.maxDistance = MAX_DISTANCE_RADII * stage.radiusKm;
    // Orbiting stays centred on the world: panning would move the target off its centre.
    controls.enablePan = false;
    const groundKm = new Float64Array([stage.radiusKm + stage.highestPointKm]);
    tilt = createTilt(controls, canvas, viewpoint.body?.tiltDeg ?? 0, groundKm);
  }
  controls.enableDamping = true;
  controls.update();

  // Orbit mode (`?orbit` or `?orbit=<seed>`): controls step aside while the camera flies.
  let flight: OrbitFlight | null = null;
  const zoomOrbit = (factor: number): void => {
    const minHeight = minimumOrbitHeightKm(stage, camera, canvas.height);
    if (flight === null || minHeight === null || stage.radiusKm === null) return;
    const maxHeight = (MAX_DISTANCE_RADII - 1) * stage.radiusKm;
    const height = flight.describe().heightKm * factor;
    flight.setHeight(Math.min(Math.max(height, minHeight), maxHeight));
  };
  const zoomAltitude = (factor: number): void => {
    const minHeight = minimumOrbitHeightKm(stage, camera, canvas.height);
    if (!useAltitudeZoom || minHeight === null || stage.radiusKm === null) return;
    const maxHeight = (MAX_DISTANCE_RADII - 1) * stage.radiusKm;
    const currentHeight = camera.position.length() - stage.radiusKm;
    const height = zoomHeightKm(currentHeight, factor, minHeight, maxHeight);
    camera.position.setLength(stage.radiusKm + height);
  };
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (flight === null && !useAltitudeZoom) return;
      event.preventDefault();
      const factor = Math.exp(event.deltaY * ORBIT_WHEEL_PER_PIXEL);
      if (flight !== null) zoomOrbit(factor);
      else zoomAltitude(factor);
    },
    { passive: false },
  );
  const pinch = new Map<number, { x: number; y: number }>();
  const spread = (): number => {
    const [a, b] = [...pinch.values()];
    return a === undefined || b === undefined ? 0 : Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch')
      pinch.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pinch.has(event.pointerId)) return;
    const before = spread();
    pinch.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = spread();
    // Fingers apart: the orbit comes down; together: it goes up.
    if (pinch.size === 2 && before > 0 && after > 0) {
      if (flight !== null) zoomOrbit(before / after);
      else if (useAltitudeZoom) zoomAltitude(before / after);
    }
  });
  const lift = (event: PointerEvent): void => {
    pinch.delete(event.pointerId);
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  const overlay = debug ? new DebugOverlay(renderer, device.features.has('timestamp-query')) : null;

  // Resizing happens here, never in the frame loop: it stores fractional numbers (aspect,
  // star exposure) in object fields, which allocates. ResizeObserver callbacks run after
  // layout and before paint, so the next frame already renders at the new size.
  resize();
  new ResizeObserver(resize).observe(canvas);

  if (shellParams.orbit !== null) {
    const seed =
      shellParams.orbit === '' ? Math.floor(Math.random() * 2 ** 31) : Number(shellParams.orbit);
    flight = seededOrbitFlight(stage, camera, canvas.height, Number.isFinite(seed) ? seed : 0);
    if (flight !== null) {
      controls.enabled = false;
      if (shellParams.speed !== null) flight.setTimeFactor(shellParams.speed);
    }
  }

  // The per-frame path. It allocates nothing: no `new`, no closures, no array or object
  // literals, and no fractional numbers stored in captured variables, which V8 boxes on the
  // heap on every write. Timing state lives in a host-owned Float64Array allocated once at setup.
  // tools/perf/alloc.ts measures this on every PR.
  const clock = allocateClockSlots(shellParams.speed ?? 1);
  const clockHook = host.clock;
  const gestureRig = host.gestureRig;
  const benchmark = host.benchmark;
  const stageFrame = stage.frame;
  const frame = (time: number): void => {
    if (stats.frames === 0) overlay?.firstFrame(performance.now());
    if (clockHook !== undefined) {
      clockHook.step(time, clock);
    } else {
      const previous = clock[CLOCK_SLOT_PREV_MS] ?? -1;
      clock[CLOCK_SLOT_DELTA_MS] = previous >= 0 ? time - previous : 0;
      clock[CLOCK_SLOT_TIME_MS] = time;
      clock[CLOCK_SLOT_PREV_MS] = time;
    }
    if (stageFrame !== undefined) {
      stageFrame(clock);
    }
    if (gestureRig !== undefined) {
      gestureRig.update(clock);
    } else if (flight === null) {
      controls.update();
      // The controls aimed the camera at the world's centre; pitch it up by the tilt.
      camera.quaternion.multiply(tilt);
    } else {
      flight.frame(time);
    }
    if (overlay === null && benchmark === undefined) {
      pipeline.render();
    } else {
      const start = performance.now();
      pipeline.render();
      const workMs = performance.now() - start;
      if (overlay !== null && stats.frames > 0) {
        overlay.frame(time, clock[CLOCK_SLOT_DELTA_MS] ?? 0, workMs);
      }
      benchmark?.onFrame(stats.frames, clock, workMs);
    }
    stats.frames++;
  };
  await renderer.setAnimationLoop(frame);
  setReadyState({ status: 'ready', worldId: activeWorldId, viewpointId: viewpoint.id });
}

/**
 * Tilting towards the horizon: two fingers dragged up together, or a mouse dragged up with
 * the right button or with shift held. The tilt is a pitch about the camera's own right axis,
 * applied every frame after the controls aim the camera at the world's centre, and limited by
 * maxTiltDeg so the view never leaves the world. Recomputed only on gestures, never per frame.
 * Returns the quaternion the frame loop applies.
 */
function createTilt(
  controls: OrbitControls,
  canvas: HTMLCanvasElement,
  initialDeg: number,
  groundKm: Float64Array,
): Quaternion {
  const camera = controls.object as PerspectiveCamera;
  const quaternion = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  const tilt = new Float64Array([initialDeg]);
  const set = (deg: number): void => {
    const max = maxTiltDeg(camera.position.length(), groundKm[0] ?? 0);
    tilt[0] = Math.min(Math.max(deg, 0), max);
    quaternion.setFromAxisAngle(axis, ((tilt[0] ?? 0) * Math.PI) / 180);
  };
  const perPixel = (): number => TILT_PER_SCREEN_DEG / Math.max(1, canvas.clientHeight);

  const touches = new Map<number, { x: number; y: number }>();
  let mouseY: number | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    } else if (event.button === 2 || (event.button === 0 && event.shiftKey)) {
      mouseY = event.clientY;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch') {
      if (mouseY === null) return;
      set((tilt[0] ?? 0) - (event.clientY - mouseY) * perPixel());
      mouseY = event.clientY;
      return;
    }
    const moved = touches.get(event.pointerId);
    if (moved === undefined) return;
    const other = [...touches].find(([id]) => id !== event.pointerId)?.[1];
    if (touches.size === 2 && other !== undefined) {
      // Both fingers moving up or down together tilt; a pinch (the gap between them
      // changing more than they move) is left to the controls' zoom.
      const dy = event.clientY - moved.y;
      const gapBefore = Math.hypot(moved.x - other.x, moved.y - other.y);
      const gapAfter = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (Math.abs(gapAfter - gapBefore) < 0.5 * Math.abs(dy)) {
        // Each finger reports its own moves, so each carries half the tilt.
        set((tilt[0] ?? 0) - 0.5 * dy * perPixel());
      }
    }
    moved.x = event.clientX;
    moved.y = event.clientY;
  });
  const release = (event: PointerEvent): void => {
    touches.delete(event.pointerId);
    if (event.pointerType !== 'touch') mouseY = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  // Zooming out lowers the limit; keep the tilt inside it.
  controls.addEventListener('end', () => set(tilt[0] ?? 0));
  set(initialDeg);
  return quaternion;
}

/**
 * The sharpness-based orbit floor, km, for this stage and screen: where the nearest ground in view
 * shows each measured sample at most ORBIT_MAX_PX_PER_SAMPLE device pixels across. The sample is
 * half the albedo map's texel or 0.5 km, whichever is coarser. null without orbit inputs.
 */
function sharpOrbitHeightKm(
  stage: Stage,
  camera: PerspectiveCamera,
  heightPx: number,
): number | null {
  const inputs = stage.orbitInputs;
  const radiusKm = stage.radiusKm;
  if (inputs === null || radiusKm === null) return null;
  const sampleKm = Math.max((inputs.albedoTexelKm ?? 1.5) / 2, 0.5);
  const fov = (camera.fov * Math.PI) / 180;
  return sharpHeightKm(radiusKm, sampleKm, fov / heightPx, fov, ORBIT_MAX_PX_PER_SAMPLE);
}

/** Uses the stage's fixed clearance floor when configured, otherwise the sharpness floor. */
function minimumOrbitHeightKm(
  stage: Stage,
  camera: PerspectiveCamera,
  heightPx: number,
): number | null {
  const fixedClearance = stage.orbitRules?.minClearanceHeightKm ?? null;
  if (fixedClearance !== null) {
    return stage.radiusKm === null ? null : fixedClearance;
  }
  return sharpOrbitHeightKm(stage, camera, heightPx);
}

/**
 * The random orbit `?orbit=<seed>` and the captures fly over ground where the Sun is 8° to 35° up.
 * Uses the stage's seeded height range when configured, otherwise its sharpness-based floor.
 */
function seededOrbitFlight(
  stage: Stage,
  camera: PerspectiveCamera,
  heightPx: number,
  seed: number,
): OrbitFlight | null {
  const minHeight = minimumOrbitHeightKm(stage, camera, heightPx);
  if (minHeight === null || stage.orbitInputs === null || stage.radiusKm === null) return null;
  const { gmKm3PerS2, sun, earth } = stage.orbitInputs;
  const seededRange = stage.orbitRules?.seededHeightRangeKm ?? null;
  const orbit =
    seededRange !== null
      ? randomOrbit(
          seededRandom(seed),
          stage.radiusKm,
          gmKm3PerS2,
          Math.max(minHeight, seededRange[0]),
          sun,
          [8, 35],
          Math.max(minHeight, seededRange[1]),
        )
      : randomOrbit(seededRandom(seed), stage.radiusKm, gmKm3PerS2, minHeight, sun);
  return new OrbitFlight(camera, orbit, stage.radiusKm, false, earth);
}

/**
 * A circular orbit from over a landmark, heading due north along its meridian, `heightKm` up.
 * Null without a body or if the landmark is unknown.
 */
function orbitOverLandmark(stage: Stage, name: string, heightKm: number): Orbit | null {
  const landmark = stage.landmarks.find((l) => l.name === name);
  const m = stage.bodyToScene;
  if (
    landmark === undefined ||
    m === null ||
    stage.orbitInputs === null ||
    stage.radiusKm === null
  ) {
    return null;
  }
  const toScene = (v: readonly [number, number, number]): [number, number, number] => [
    (m[0] ?? 0) * v[0] + (m[1] ?? 0) * v[1] + (m[2] ?? 0) * v[2],
    (m[3] ?? 0) * v[0] + (m[4] ?? 0) * v[1] + (m[5] ?? 0) * v[2],
    (m[6] ?? 0) * v[0] + (m[7] ?? 0) * v[1] + (m[8] ?? 0) * v[2],
  ];
  const { up, north } = upAndNorth(landmark.lonDeg, landmark.latDeg);
  return orbitHeading(
    toScene(up),
    toScene(north),
    stage.radiusKm,
    stage.orbitInputs.gmKm3PerS2,
    heightKm,
  );
}

void startShell();
