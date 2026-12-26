// The Moon's world module (PROC-4): 100% procedural Moon, procedural Earth with clouds &
// atmosphere, procedural starfield, analytical ephemeris, and compact IAU landmarks — zero static
// world data.
import { PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { MoonEpochId } from '../capture/viewpoints/types';
import {
  computeMoonEpoch,
  EARTH_BODY,
  FIXED_EPOCH_UTC,
  MOON_BODY,
  type MoonEpoch,
} from '../core/api/bodies';
import { bodyFixedToSceneMatrix, j2000ToScene, moonViewPose } from '../core/api/geometry';
import {
  MOON_ORBIT_DEFAULT_HEIGHT_KM,
  MOON_SEEDED_ORBIT_MAX_HEIGHT_KM,
  MOON_SEEDED_ORBIT_MIN_HEIGHT_KM,
  moonOrbitMinimumHeightKm,
} from '../core/api/orbit';
import { enhancementMultiplier } from '../core/api/enhancements';
import { earthshineFactor } from '../core/api/photometry';
import { MOON_LANDMARKS } from '../core/landmarks/moon';
import { createEarth, EARTH_DISC_IOVERF } from '../scenes/earth';
import { createLabels, loadLabelFont } from '../scenes/labels';
import { createProceduralMoon } from '../scenes/proceduralMoon';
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
): MoonEpoch {
  if (captureId === null && fixedEpoch === null) {
    return computeMoonEpoch(Date.now(), 'now');
  }
  const id = (captureId === null ? fixedEpoch : null) ?? viewpointEpoch;
  return computeMoonEpoch(Date.parse(FIXED_EPOCH_UTC[id]), id);
}

export async function createStage(context: StageContext): Promise<Stage> {
  const { reversedDepth, captureId, params } = context;
  const fixedEpoch = epochParam(params);
  const listed = context.viewpoint.body;
  if (listed === null)
    throw new Error(`${context.viewpoint.id} is a Moon scene without a Moon setup`);

  const [field] = await Promise.all([loadStarField(), loadLabelFont(siteUrl)]);
  const radiusKm = MOON_BODY.radiiKm[0];
  const setup = placedAt(context.viewpoint, params, radiusKm).body ?? listed;
  const epoch = resolveEpoch(captureId, fixedEpoch, setup.epoch);

  const evenLight = uniform(setup.lighting === 'even' ? 1 : 0);
  const earthshineBoost = uniform(
    setup.earthshine === 'boosted' ? enhancementMultiplier('earthshine-boost') : 1,
  );
  const earthRadiusKm = EARTH_BODY.radiiKm[0];

  const scene = new Scene();
  const { mesh: moonMesh, highestPointKm } = createProceduralMoon({
    epoch,
    radiusKm,
    shading: setup.shading,
    evenLight,
    earthshineBoost,
    earthshine: {
      direction: j2000ToScene(epoch.earthDirectionJ2000),
      factor: EARTH_DISC_IOVERF.map((f) =>
        earthshineFactor(f, earthRadiusKm, epoch.earthDistanceKm),
      ) as [number, number, number],
    },
  });
  scene.add(moonMesh);

  const starExposure = uniform(0);
  scene.add(createStarMesh(field, { reversedDepth, exposure: starExposure }));

  // Procedural Earth in the Moon's sky (continents, oceans, clouds, Rayleigh limb halo)
  const earth = createEarth(epoch, EARTH_BODY);
  scene.add(earth);

  const bodyToScene = bodyFixedToSceneMatrix(epoch);
  const labels = createLabels(
    MOON_LANDMARKS,
    bodyToScene,
    radiusKm,
    j2000ToScene(epoch.sunDirectionJ2000),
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

  const camera = new PerspectiveCamera(setup.fovDeg, 1, 0.5, 1e7);
  const pose = moonViewPose(epoch, setup.vantage, setup.distanceKm);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(0, 0, 0);
  camera.rotateX((setup.tiltDeg * Math.PI) / 180);
  if (setup.lookAtEarth) camera.lookAt(new Vector3().setFromMatrixPosition(earth.matrix));

  return {
    scene,
    camera,
    radiusKm,
    highestPointKm,
    starExposure,
    labels,
    landmarks: MOON_LANDMARKS,
    bodyToScene,
    albedoDecodedMean: null,
    orbitInputs: {
      gmKm3PerS2: MOON_BODY.gmKm3PerS2,
      sun: j2000ToScene(epoch.sunDirectionJ2000),
      earth: j2000ToScene(epoch.earthDirectionJ2000).map((c) => c * epoch.earthDistanceKm) as [
        number,
        number,
        number,
      ],
    },
    orbitRules: {
      altitudeZoom: true,
      minClearanceHeightKm: moonOrbitMinimumHeightKm(highestPointKm),
      startHeightKm: MOON_ORBIT_DEFAULT_HEIGHT_KM,
      seededHeightRangeKm: [MOON_SEEDED_ORBIT_MIN_HEIGHT_KM, MOON_SEEDED_ORBIT_MAX_HEIGHT_KM],
    },
  };
}
