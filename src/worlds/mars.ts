// Mars's world module (PROC-5): 100% procedural Mars with thin dusty atmosphere, procedural Phobos
// & Deimos, analytical Earth & Moon sky points, procedural starfield, and compact IAU landmarks.
// Zero static world textures, terrain tile servers, or binary ephemeris files.
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { MoonEpochId } from '../capture/viewpoints/types';
import { computeMarsEpoch, FIXED_EPOCH_UTC, MARS_BODY } from '../core/ephemeris';
import { MARS_LANDMARKS } from '../core/landmarks/mars';
import type { MarsEpoch } from '../core/mars';
import { neighbourPose } from '../core/marsMoons';
import { bodyFixedToSceneMatrix, j2000ToScene, moonViewPose } from '../core/moon';
import { createLabels, loadLabelFont } from '../scenes/labels';
import { createProceduralMars } from '../scenes/proceduralMars';
import { createProceduralMarsMoons } from '../scenes/proceduralMarsMoons';
import { createStarMesh, loadStarField } from '../scenes/stars';
import { siteUrl } from '../site';
import { placedAt, type Stage, type StageContext } from './stage';

function epochParam(params: URLSearchParams): MoonEpochId | null {
  const choice = params.get('epoch');
  return choice === 'full' ? 'full-2026-01' : choice === 'quarter' ? 'first-quarter-2026-01' : null;
}

function resolveEpoch(
  captureId: string | null,
  fixedEpoch: MoonEpochId | null,
  viewpointEpoch: MoonEpochId,
  utcOverride: string | null,
): MarsEpoch {
  if (utcOverride !== null) {
    return computeMarsEpoch(Date.parse(utcOverride), 'utc');
  }
  if (captureId === null && fixedEpoch === null) {
    return computeMarsEpoch(Date.now(), 'now');
  }
  const id = (captureId === null ? fixedEpoch : null) ?? viewpointEpoch;
  return computeMarsEpoch(Date.parse(FIXED_EPOCH_UTC[id]), id);
}

export async function createStage(context: StageContext): Promise<Stage> {
  const { reversedDepth, captureId, params } = context;
  const fixedEpoch = epochParam(params);
  const listed = context.viewpoint.body;
  if (listed === null) throw new Error(`${context.viewpoint.id} is a Mars scene without a setup`);

  const [field] = await Promise.all([loadStarField(), loadLabelFont(siteUrl)]);
  const radiiKm = MARS_BODY.radiiKm;
  const radiusKm = radiiKm[0];
  const setup = placedAt(context.viewpoint, params, radiusKm).body ?? listed;
  const epoch = resolveEpoch(captureId, fixedEpoch, setup.epoch, setup.utc);

  const scene = new Scene();
  const { group: marsGroup, highestPointKm } = createProceduralMars({
    epoch,
    radiiKm,
    shading: setup.shading,
  });
  scene.add(marsGroup);

  const starExposure = uniform(0);
  scene.add(createStarMesh(field, { reversedDepth, exposure: starExposure }));

  // Procedural Phobos, Deimos, and analytical Earth & Moon in Mars's sky
  const pole = epoch.j2000ToBodyFixed[2];
  const moons = createProceduralMarsMoons(
    epoch,
    { radiiKm, poleScene: j2000ToScene(pole) },
    starExposure,
  );
  scene.add(moons.group);
  scene.add(createStarMesh(moons.sky, { reversedDepth, exposure: starExposure }));

  const bodyToScene = bodyFixedToSceneMatrix(epoch);
  const labels = createLabels(
    MARS_LANDMARKS,
    bodyToScene,
    radiusKm,
    j2000ToScene(epoch.sunDirectionJ2000),
    moons.labelled,
  );
  const showLabels =
    setup.labels ||
    (captureId === null &&
      params.has('labels') &&
      params.get('labels') !== '0' &&
      params.get('labels') !== 'off');
  labels.group.visible = showLabels;
  if (showLabels) labels.set(true, null);
  scene.add(labels.group);

  const near = setup.neighbour !== null ? 0.05 : 1;
  const camera = new PerspectiveCamera(setup.fovDeg, 1, near, 1e8);
  if (setup.neighbour !== null) {
    const n = setup.neighbour;
    const at = moons.at;
    const view = neighbourPose(
      n.moon === 'phobos' ? at.phobosJ2000Km : at.deimosJ2000Km,
      n.moon === 'phobos' ? at.j2000ToPhobos : at.j2000ToDeimos,
      pole,
      n.lonDeg,
      n.latDeg,
      n.distanceKm,
    );
    camera.position.set(...j2000ToScene(view.position));
    camera.up.set(...j2000ToScene(view.up));
    camera.lookAt(...j2000ToScene(view.target));
  } else {
    const pose = moonViewPose(epoch, setup.vantage, setup.distanceKm);
    camera.position.set(...pose.position);
    camera.up.set(...pose.up);
    camera.lookAt(0, 0, 0);
    camera.rotateX((setup.tiltDeg * Math.PI) / 180);
  }

  return {
    scene,
    camera,
    radiusKm,
    highestPointKm,
    starExposure,
    labels,
    landmarks: MARS_LANDMARKS,
    bodyToScene,
    albedoDecodedMean: null,
    orbitInputs: {
      gmKm3PerS2: MARS_BODY.gmKm3PerS2,
      sun: j2000ToScene(epoch.sunDirectionJ2000),
      albedoTexelKm: 2.0,
      earth: null,
    },
  };
}
