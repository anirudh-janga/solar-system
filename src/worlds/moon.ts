// The Moon's page (PROC-4): 100% procedural Moon, procedural Earth with clouds & atmosphere,
// procedural starfield, analytical ephemeris, and compact IAU landmarks — zero static world data.
import { PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { MoonEpochId } from '../capture/viewpoints';
import { computeMoonEpoch, EARTH_BODY, FIXED_EPOCH_UTC, MOON_BODY } from '../core/ephemeris';
import { MOON_LANDMARKS } from '../core/landmarks';
import { bodyFixedToSceneMatrix, j2000ToScene, moonViewPose, type MoonEpoch } from '../core/moon';
import { EARTHSHINE_BOOST_STOPS, earthshineFactor } from '../core/photometry';
import { createEarth, EARTH_DISC_IOVERF } from '../scenes/earth';
import { createLabels, loadLabelFont } from '../scenes/labels';
import { createProceduralMoon } from '../scenes/proceduralMoon';
import { createStarMesh, loadStarField } from '../scenes/stars';
import { siteUrl } from '../site';
import { createDateLinks, createToggle } from '../ui/toggle';
import { placedAt, type Stage, type StageContext, type WorldUi } from './stage';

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

export async function createMoonStage(context: StageContext): Promise<Stage> {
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
  const earthshineBoost = uniform(setup.earthshine === 'boosted' ? 2 ** EARTHSHINE_BOOST_STOPS : 1);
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
  labels.group.visible = setup.labels;
  if (setup.labels) labels.set(true, null);
  scene.add(labels.group);

  const camera = new PerspectiveCamera(setup.fovDeg, 1, 0.5, 1e7);
  const pose = moonViewPose(epoch, setup.vantage, setup.distanceKm);
  camera.position.set(...pose.position);
  camera.up.set(...pose.up);
  camera.lookAt(0, 0, 0);
  camera.rotateX((setup.tiltDeg * Math.PI) / 180);
  if (setup.lookAtEarth) camera.lookAt(new Vector3().setFromMatrixPosition(earth.matrix));

  const when = epoch.utc.replace('T', ' ').slice(0, 16);
  const caption = `The Moon from Earth · ${epoch.id === 'now' ? 'now, ' : ''}${when} UTC · phase angle ${epoch.phaseAngleDeg.toFixed(1)}° · procedural WebGPU`;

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
    terrain: null,
    terrainAvailable: null,
    orbitInputs: {
      gmKm3PerS2: MOON_BODY.gmKm3PerS2,
      sun: j2000ToScene(epoch.sunDirectionJ2000),
      albedoTexelKm: 1.5,
      earth: j2000ToScene(epoch.earthDirectionJ2000).map((c) => c * epoch.earthDistanceKm) as [
        number,
        number,
        number,
      ],
    },
    ui: moonUi({
      caption,
      fixedEpoch,
      onEvenLight: (even) => {
        evenLight.value = even ? 1 : 0;
      },
      onEarthshineBoost: (on) => {
        earthshineBoost.value = on ? 2 ** EARTHSHINE_BOOST_STOPS : 1;
      },
    }),
  };
}

const ABOUT = [
  'Procedural Moon: 3D displaced lunar terrain with real-coordinate nearside maria basins (Oceanus Procellarum, Imbrium, Serenitatis, Tranquillitatis, Crisium, Nectaris, Nubium, Humorum), far-side South Pole–Aitken basin, named complex craters, multi-scale GPU Voronoi cratering, bright ejecta rays, and micro-regolith normal perturbation.',
  'Lighting & photometry: sunlit by our analytical J2000 ephemeris with Sato et al. (2014) Hapke scattering and earthshine reflected from Earth onto the lunar night side. Earthshine: boosted lifts Earth’s light on the night side by 13 stops so it reads beside the sunlit Moon.',
  'Procedural Earth: continents, oceans with solar specular glint, polar ice caps, swirling procedural clouds, and a Rayleigh blue atmospheric limb halo with warm twilight scatter — generated live for any date.',
  'Stars: deterministic procedural Milky Way and ~8,500 blackbody-coloured stars anchored by iconic bright constellations, rendered in a single instanced WebGPU draw call.',
  'Moving: drag to orbit, pinch or scroll to zoom, and drag two fingers up (mouse: right-drag or shift-drag) to tilt toward the horizon. Orbit starts at 100 km from a distant view, keeps a closer height and heading, and zooms down to at least 25 km above reference and 10 km above the highest terrain. Seeded flights range from 75–150 km.',
];

function moonUi(options: {
  readonly caption: string;
  readonly fixedEpoch: MoonEpochId | null;
  readonly onEvenLight: (even: boolean) => void;
  readonly onEarthshineBoost: (on: boolean) => void;
}): WorldUi {
  const current =
    options.fixedEpoch === 'first-quarter-2026-01'
      ? 'quarter'
      : options.fixedEpoch === 'full-2026-01'
        ? 'full'
        : null;
  return {
    caption: options.caption,
    leading: (row, notes) => {
      const dates = createDateLinks(
        [
          [null, 'Now'],
          ['quarter', 'First quarter (26 Jan 2026)'],
          ['full', 'Full Moon (3 Jan 2026)'],
        ],
        current,
      );
      const lighting = createToggle(
        { off: 'Lighting: sun', on: 'Lighting: even' },
        'Even lighting shows the whole surface at zero-phase brightness.',
        notes,
        options.onEvenLight,
      );
      const earthshine = createToggle(
        { off: 'Earthshine: physical', on: 'Earthshine: boosted' },
        `Earthshine ×${(2 ** EARTHSHINE_BOOST_STOPS).toLocaleString('en')} (${EARTHSHINE_BOOST_STOPS} stops) brighter on the night side.`,
        notes,
        options.onEarthshineBoost,
      );
      row.append(dates, lighting, earthshine);
    },
    trailing: () => {},
    about: ABOUT,
    summaryPrefix: [],
  };
}
