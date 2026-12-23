// Mars's page (PROC-5): 100% procedural Mars with thin dusty atmosphere, procedural Phobos &
// Deimos, analytical Earth & Moon sky points, procedural starfield, and compact IAU landmarks.
// Zero static world textures, terrain tile servers, or binary ephemeris files.
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { MoonEpochId } from '../capture/viewpoints';
import { computeMarsEpoch, FIXED_EPOCH_UTC, MARS_BODY } from '../core/ephemeris';
import { MARS_LANDMARKS } from '../core/landmarks';
import type { MarsEpoch } from '../core/mars';
import { neighbourPose } from '../core/marsMoons';
import { bodyFixedToSceneMatrix, j2000ToScene, moonViewPose } from '../core/moon';
import { createLabels, loadLabelFont } from '../scenes/labels';
import { createProceduralMars } from '../scenes/proceduralMars';
import { createProceduralMarsMoons } from '../scenes/proceduralMarsMoons';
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

export async function createMarsStage(context: StageContext): Promise<Stage> {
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
  labels.group.visible = setup.labels;
  if (setup.labels) labels.set(true, null);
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

  const when = epoch.utc.replace('T', ' ').slice(0, 16);
  const caption = `Mars from Earth · ${epoch.id === 'now' ? 'now, ' : ''}${when} UTC · phase angle ${epoch.phaseAngleDeg.toFixed(1)}° · season Ls ${epoch.solarLongitudeLsDeg.toFixed(0)}° · procedural WebGPU`;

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
    terrain: null,
    terrainAvailable: null,
    orbitInputs: {
      gmKm3PerS2: MARS_BODY.gmKm3PerS2,
      sun: j2000ToScene(epoch.sunDirectionJ2000),
      albedoTexelKm: 2.0,
      earth: null,
    },
    ui: marsUi(caption, fixedEpoch),
  };
}

const ABOUT = [
  'Mars: the dark regions, dusty plains, polar ice, volcanoes and basins follow measured heights (Mars Global Surveyor) and colour (Mars Express), down to about 240 km. Valles Marineris’s canyons and the named craters stand at their catalogue places. Finer ground is generated, not measured: smaller craters and rough terrain appear as you come closer.',
  'Atmosphere & lighting: sunlit by our analytical J2000 ephemeris with Mallama & Hilton (2018) Hapke scattering and a thin dusty Martian atmospheric limb halo (warm butterscotch-amber on the day limb, subtle cool twilight near the terminator).',
  'Moons: Phobos and Deimos have their measured shapes and stand where they really are, always keeping the same face to Mars. Their small craters and Phobos’s grooves are generated. Earth and the Moon shine in Mars’s sky.',
  'Mars’s colour and part of its relief are adapted from Mars Express HRSC data. Credit for HRSC data: ESA/DLR/FU Berlin (CC BY-SA 3.0 IGO).',
  'Moving: drag to orbit, pinch or scroll to zoom, and drag two fingers up (mouse: right-drag or shift-drag) to tilt toward the horizon.',
];

function marsUi(caption: string, fixedEpoch: MoonEpochId | null): WorldUi {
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
