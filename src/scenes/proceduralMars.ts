// Mars: MOLA/HRSC heights and OMEGA/HRSC colour as harmonic fields evaluated per vertex
// (core/marsSurface.ts), named IAU craters and generated relief by camera height
// (surfaceDetail.ts), the fitted Hapke law, and a thin dusty atmosphere. Two draw calls, no textures.
import { Group, Matrix3, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  dot,
  float,
  Fn,
  If,
  max,
  mix,
  normalize,
  normalLocal,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { craterLevels } from '../core/detail';
import { hapke } from '../core/hapke';
import { MARS_LANDMARKS } from '../core/landmarks';
import type { MarsEpoch } from '../core/mars';
import { MARS_COLOUR, marsGrid } from '../core/marsSurface';
import { j2000ToScene, type Vec3 } from '../core/moon';
import { AU_KM, EXPOSURE } from '../core/photometry';
import { chasmaWalls } from './chasmata';
import { hapkeNode } from './hapkeNode';
import {
  bodyToSceneMatrix4,
  createAtmosphereMesh,
  createDisplacedBodyGeometry,
  packSurface,
} from './proceduralBody';
import { fresnelRim, type Vec3Node } from './proceduralNoise';
import {
  indexCraters,
  LEAST_FACING,
  namedCraters,
  pixelFootprint,
  relief,
  towardsViewer,
} from './surfaceDetail';

/** Martian craters turn from bowls into flat-floored ones at about 7 km (Garvin & Frawley 1998). */
const COMPLEX_KM = 7;

/** Harvested Mars Hapke parameters from public/data/mars/photometry.json (Mallama & Hilton 2018). */
const MARS_HAPKE_PARAMS = {
  w: 0.49982,
  b: 0.01,
  c: 1,
  bs0: 1.13406,
  hs: 0.13523,
} as const;
const MARS_THETA_DEG = 0.014;
const COS_30 = Math.cos((30 * Math.PI) / 180);
const MARS_HAPKE_STANDARD = hapke(COS_30, 1, COS_30, MARS_HAPKE_PARAMS, MARS_THETA_DEG) / COS_30;

export interface ProceduralMarsOptions {
  readonly epoch: MarsEpoch;
  readonly radiiKm: Vec3;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
}

/** Create Mars and its atmosphere (two draw calls). */
export function createProceduralMars(options: ProceduralMarsOptions): {
  readonly group: Group;
  readonly highestPointKm: number;
} {
  const { epoch, radiiKm } = options;
  const grid = marsGrid(256, 128);
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry(radiiKm, {
    ...grid,
    surface: packSurface(grid.reflectance530, grid.ratio750, grid.heightKm),
  });

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const toScene = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sunScene = j2000ToScene(epoch.sunDirectionJ2000);
  const sun = uniform(new Vector3(...sunScene));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(EXPOSURE / (r * r));

  const named = namedCraters(MARS_LANDMARKS, radiiKm[0], COMPLEX_KM);
  indexCraters(geometry, grid, named);
  const levels = craterLevels({
    radiusKm: radiiKm[0],
    largestKm: 90,
    finestCellKm: 2,
    complexKm: COMPLEX_KM,
  });
  const hapkeNodes = {
    w: float(MARS_HAPKE_PARAMS.w),
    b: float(MARS_HAPKE_PARAMS.b),
    c: float(MARS_HAPKE_PARAMS.c),
    bs0: float(MARS_HAPKE_PARAMS.bs0),
    hs: float(MARS_HAPKE_PARAMS.hs),
  };

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('marsDir');
    const shapeNormal = normalize(normalLocal).toVar('marsShapeNormal');
    const sphere = normalize(positionWorld).toVar('marsSphere');
    const view = normalize(cameraPosition.sub(positionWorld)).toVar('marsView');
    const measured = attribute<'vec3'>('surface', 'vec3').toVar('marsMeasured');
    const sunHeight = dot(sphere, sun).toVar('marsSunHeight');
    const colour = vec3(0).toVar('marsColour');

    // The night side is black: it needs no relief, no colour and no scattering law.
    const sunlit =
      options.shading === 'hapke' ? sunHeight.greaterThan(-0.05) : float(1).greaterThan(0);
    If(sunlit, () => {
      // Old southern highlands keep their craters; the northern plains and Tharsis are resurfaced.
      const height = measured.z;
      const old = smoothstep(-2.2, 0.6, height).mul(smoothstep(3.6, 6.5, height).oneMinus());
      const ice = smoothstep(0.24, 0.34, measured.x).mul(smoothstep(0.93, 0.965, abs(d.z)));
      const footprint = pixelFootprint(
        radiiKm[0],
        normalize(toScene.mul(shapeNormal)),
        view,
      ).toVar();
      const detail = relief({
        d,
        footprint,
        named,
        craters: levels,
        craterDensity: mix(0.1, 0.55, old).mul(ice.oneMinus()).toVar(),
        roughness: [23, 57, 133, 310, 720],
        roughSlope: mix(0.035, 0.07, old).toVar(),
      });
      const normal = towardsViewer(
        toScene.mul(normalize(shapeNormal.sub(detail.slope).sub(chasmaWalls(d, footprint)))),
        view,
      ).toVar();

      const reflectance = max(
        measured.x.mul(detail.mottle.mul(0.14).add(1)).add(detail.fresh.mul(0.008)),
        0.04,
      );
      const ground = max(
        vec3(...MARS_COLOUR.base).add(vec3(...MARS_COLOUR.slope).mul(measured.y)),
        0,
      ).mul(reflectance);

      const mu0 = dot(normal, sun).toVar();
      const mu = max(dot(normal, view), LEAST_FACING).toVar();
      if (options.shading === 'albedo') {
        colour.assign(ground);
      } else if (options.shading === 'lambert') {
        colour.assign(ground.mul(max(mu0, 0)));
      } else {
        If(mu0.greaterThan(1e-6), () => {
          colour.assign(
            ground
              .mul(hapkeNode(mu0, mu, dot(sun, view), hapkeNodes, MARS_THETA_DEG))
              .div(MARS_HAPKE_STANDARD)
              .mul(smoothstep(-0.04, 0.03, sunHeight)),
          );
        });
      }
    });

    if (options.shading === 'hapke') {
      // Dust in the air: brighter towards the sunlit limb, blue around the terminator, where
      // Martian dust scatters forwards.
      const rim = fresnelRim(sphere, view, 3.2);
      const dayHaze = vec3(0.2, 0.135, 0.075).mul(smoothstep(-0.05, 0.55, sunHeight));
      const twilight: Vec3Node = vec3(0.05, 0.066, 0.1).mul(
        smoothstep(-0.16, 0.05, sunHeight).mul(smoothstep(0.05, 0.28, sunHeight).oneMinus()),
      );
      colour.addAssign(dayHaze.add(twilight).mul(rim).mul(0.36));
    }
    return vec4(colour.mul(scale), 1);
  })();

  const group = new Group();
  group.name = 'mars';

  const surface = new Mesh(geometry, material);
  surface.name = 'mars-surface';
  surface.matrixAutoUpdate = false;
  surface.matrix.copy(bodyMatrix);
  surface.matrixWorldNeedsUpdate = true;
  group.add(surface);

  // Thin dusty Martian atmospheric limb halo (1 additional draw call)
  if (options.shading === 'hapke') {
    const atmosphere = createAtmosphereMesh({
      radiiKm,
      scale: 1.018,
      sunScene,
      bodyMatrix,
      dayColour: [0.62, 0.43, 0.24],
      twilightColour: [0.3, 0.38, 0.55],
      intensity: (EXPOSURE / (r * r)) * 0.16,
      rimPower: 3.8,
      name: 'mars-atmosphere',
    });
    group.add(atmosphere);
  }

  return { group, highestPointKm: Math.max(0, maxHeightKm) };
}
