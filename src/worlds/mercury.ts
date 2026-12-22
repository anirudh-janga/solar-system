// Mercury's page (PROC-6): 100% procedural Mercury, analytical Venus/Earth/Moon sky neighbours,
// procedural starfield, analytical ephemeris, and compact IAU landmarks — zero static world data.
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { MoonEpochId } from '../capture/viewpoints';
import {
  computeMercuryEpoch,
  computeMercuryNeighbours,
  FIXED_EPOCH_UTC,
  MERCURY_BODY,
} from '../core/ephemeris';
import { MERCURY_LANDMARKS } from '../core/landmarks';
import type { MercuryEpoch } from '../core/mercury';
import { bodyFixedToSceneMatrix, j2000ToScene, moonViewPose, type Vec3 } from '../core/moon';
import { EXPOSURE, MERCURY_EXPOSURE } from '../core/photometry';
import { fluxOfMagnitude, type StarField } from '../core/stars';
import { createLabels, loadLabelFont } from '../scenes/labels';
import { createProceduralMercury } from '../scenes/proceduralMercury';
import { createStarMesh, loadStarField } from '../scenes/stars';
import { siteUrl } from '../site';
import { createDateLinks } from '../ui/toggle';
import { placedAt, type Stage, type StageContext, type WorldUi } from './stage';

function epochParam(params: URLSearchParams): MoonEpochId | null {
  const choice = params.get('epoch');
  return choice === 'full' ? 'full-2026-01' : choice === 'quarter' ? 'first-quarter-2026-01' : null;
}

function resolveEpoch(
  captureId: string | null,
  fixedEpoch: MoonEpochId | null,
  viewpointEpoch: MoonEpochId,
): MercuryEpoch {
  if (captureId === null && fixedEpoch === null) {
    return computeMercuryEpoch(Date.now(), 'now');
  }
  const id = (captureId === null ? fixedEpoch : null) ?? viewpointEpoch;
  return computeMercuryEpoch(Date.parse(FIXED_EPOCH_UTC[id]), id);
}

/** Analytical Venus, Earth, and Moon in Mercury's sky (zero static binary fetches). */
function buildNeighbours(epoch: MercuryEpoch): {
  readonly sky: StarField;
  readonly labelled: readonly { readonly name: string; readonly position: Vec3 }[];
} {
  const points = computeMercuryNeighbours(epoch.tdbSecondsPastJ2000);
  const sceneDirs = points.map((p) => j2000ToScene(p.directionJ2000));
  const FAR_LABEL_KM = 5e6;
  // Subtle true-ish planetary tints (Venus creamy-gold, Earth pale blue, Moon neutral)
  const colours = new Float32Array([1.06, 1.0, 0.88, 0.85, 0.95, 1.15, 1, 1, 1]);
  return {
    sky: {
      count: points.length,
      directions: new Float32Array(sceneDirs.flat()),
      flux: new Float32Array(points.map((p) => fluxOfMagnitude(p.vmag))),
      colours,
      vmag: new Float32Array(points.map((p) => p.vmag)),
      hr: new Float32Array(points.length),
    },
    labelled: points.map((p, i) => {
      const d = sceneDirs[i] ?? [0, 0, 0];
      return {
        name: p.name,
        position: [d[0] * FAR_LABEL_KM, d[1] * FAR_LABEL_KM, d[2] * FAR_LABEL_KM] as Vec3,
      };
    }),
  };
}

export async function createMercuryStage(context: StageContext): Promise<Stage> {
  const { reversedDepth, captureId, params } = context;
  const fixedEpoch = epochParam(params);
  const listed = context.viewpoint.body;
  if (listed === null)
    throw new Error(`${context.viewpoint.id} is a Mercury scene without a setup`);

  const [field] = await Promise.all([loadStarField(), loadLabelFont(siteUrl)]);
  const radiiKm = MERCURY_BODY.radiiKm;
  const radiusKm = radiiKm[0];
  const setup = placedAt(context.viewpoint, params, radiusKm).body ?? listed;
  const epoch = resolveEpoch(captureId, fixedEpoch, setup.epoch);

  const scene = new Scene();
  const { mesh: mercuryMesh, highestPointKm } = createProceduralMercury({
    epoch,
    radiiKm,
    shading: setup.shading,
  });
  scene.add(mercuryMesh);

  const starExposure = uniform(0);
  scene.add(createStarMesh(field, { reversedDepth, exposure: starExposure }));

  const neighbours = buildNeighbours(epoch);
  scene.add(createStarMesh(neighbours.sky, { reversedDepth, exposure: starExposure }));

  const bodyToScene = bodyFixedToSceneMatrix(epoch);
  const labels = createLabels(
    MERCURY_LANDMARKS,
    bodyToScene,
    radiusKm,
    j2000ToScene(epoch.sunDirectionJ2000),
    neighbours.labelled,
  );
  labels.group.visible = setup.labels;
  if (setup.labels) labels.set(true, null);
  scene.add(labels.group);

  const camera = new PerspectiveCamera(setup.fovDeg, 1, 0.5, 1e8);
  const pose = moonViewPose(epoch, setup.vantage, setup.distanceKm);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(0, 0, 0);
  camera.rotateX((setup.tiltDeg * Math.PI) / 180);

  const when = epoch.utc.replace('T', ' ').slice(0, 16);
  const au = epoch.sunDistanceKm / 149_597_870.7;
  const caption = `Mercury from Earth · ${epoch.id === 'now' ? 'now, ' : ''}${when} UTC · phase angle ${epoch.phaseAngleDeg.toFixed(1)}° · ${au.toFixed(2)} AU from the Sun · procedural WebGPU`;

  return {
    scene,
    camera,
    radiusKm,
    highestPointKm,
    starExposure,
    exposureScale: MERCURY_EXPOSURE / EXPOSURE,
    labels,
    landmarks: MERCURY_LANDMARKS,
    bodyToScene,
    albedoDecodedMean: null,
    terrain: null,
    terrainAvailable: null,
    orbitInputs: {
      gmKm3PerS2: MERCURY_BODY.gmKm3PerS2,
      sun: j2000ToScene(epoch.sunDirectionJ2000),
      albedoTexelKm: 1.8,
      earth: null,
    },
    ui: mercuryUi(caption, fixedEpoch),
  };
}

const ABOUT = [
  'Procedural Mercury: 3D displaced heavily cratered crust featuring Caloris Planitia & surrounding Caloris Montes, antipodal chaotic terrain, Rembrandt & Beethoven basins, Borealis Planitia smooth volcanic plains, tectonic lobate scarps, dark Low-Reflectance Material (LRM) patches, and bright-rayed young craters (Debussy, Kuiper, Hokusai, Degas).',
  'Lighting & photometry: sunlit by our analytical J2000 ephemeris with MESSENGER-fitted Hapke scattering (Mallama & Hilton, 2018) and exposure scaled for Mercury’s intense inner-system sunlight.',
  'Sky neighbours: Venus, Earth, and the Moon placed analytically in Mercury’s sky at their true apparent magnitudes; Stars ×100,000 lifts them alongside the procedural Milky Way.',
  'Moving: drag to orbit, pinch or scroll to zoom, and drag two fingers up (mouse: right-drag or shift-drag) to tilt toward the horizon.',
];

function mercuryUi(caption: string, fixedEpoch: MoonEpochId | null): WorldUi {
  const current =
    fixedEpoch === 'first-quarter-2026-01'
      ? 'quarter'
      : fixedEpoch === 'full-2026-01'
        ? 'full'
        : null;
  return {
    caption,
    leading: (row) => {
      row.append(
        createDateLinks(
          [
            [null, 'Now'],
            ['quarter', '26 Jan 2026'],
            ['full', '3 Jan 2026'],
          ],
          current,
        ),
      );
    },
    trailing: () => {},
    about: ABOUT,
    summaryPrefix: [],
  };
}
