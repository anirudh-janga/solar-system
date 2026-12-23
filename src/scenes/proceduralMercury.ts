// Mercury: MESSENGER heights and MDIS albedo as harmonic fields evaluated per vertex
// (core/mercurySurface.ts), named IAU craters and generated relief by camera height
// (surfaceDetail.ts), crater rays, and the fitted Hapke law. One draw call, no textures.
import { Matrix3, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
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
import { MERCURY_LANDMARKS } from '../core/landmarks';
import type { MercuryEpoch } from '../core/mercury';
import { MERCURY_TINT, mercuryGrid } from '../core/mercurySurface';
import { j2000ToScene, type Vec3 } from '../core/moon';
import { AU_KM, MERCURY_EXPOSURE } from '../core/photometry';
import { dirFromLonLatDeg } from '../core/lonLat';
import { hapkeNode } from './hapkeNode';
import { bodyToSceneMatrix4, createDisplacedBodyGeometry, packSurface } from './proceduralBody';
import { rayBrightness, raySystems } from './rays';
import {
  indexCraters,
  LEAST_FACING,
  namedCraters,
  pixelFootprint,
  relief,
  towardsViewer,
} from './surfaceDetail';

/** Mercury's craters turn from bowls into flat-floored ones at about 11 km (Pike 1988). */
const COMPLEX_KM = 11;

/** Young craters with long rays: name, reach in crater radii, strength. */
const RAYS = [
  ['Hokusai', 40, 1],
  ['Debussy', 28, 1],
  ['Kuiper', 18, 0.9],
  ['Degas', 16, 0.8],
  ['Bashō', 14, 0.7],
] as const;

/** Harvested MESSENGER Hapke law from public/data/mercury/photometry.json (Mallama & Hilton 2018). */
const MERCURY_HAPKE_PARAMS = {
  w: 0.26982,
  b: 0.24162,
  c: 0.55795,
  bs0: 2.16265,
  hs: 0.05042,
} as const;
const MERCURY_THETA_DEG = 18.774;
const COS_30 = Math.cos((30 * Math.PI) / 180);
const MERCURY_HAPKE_STANDARD = hapke(COS_30, 1, COS_30, MERCURY_HAPKE_PARAMS, MERCURY_THETA_DEG);

export interface ProceduralMercuryOptions {
  readonly epoch: MercuryEpoch;
  readonly radiiKm: Vec3;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
}

/** Create Mercury's mesh (one draw call). */
export function createProceduralMercury(options: ProceduralMercuryOptions): {
  readonly mesh: Mesh;
  readonly highestPointKm: number;
} {
  const { epoch, radiiKm } = options;
  const grid = mercuryGrid(256, 128);
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry(radiiKm, {
    ...grid,
    surface: packSurface(grid.albedo, grid.heightKm, grid.heightKm),
  });

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const toScene = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sun = uniform(new Vector3(...j2000ToScene(epoch.sunDirectionJ2000)));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(MERCURY_EXPOSURE / (r * r));

  const named = namedCraters(MERCURY_LANDMARKS, radiiKm[0], COMPLEX_KM);
  indexCraters(geometry, grid, named);
  const levels = craterLevels({
    radiusKm: radiiKm[0],
    largestKm: 90,
    finestCellKm: 1.6,
    complexKm: COMPLEX_KM,
  });
  const rays = raySystems(MERCURY_LANDMARKS, radiiKm[0], RAYS);
  const hapkeNodes = {
    w: float(MERCURY_HAPKE_PARAMS.w),
    b: float(MERCURY_HAPKE_PARAMS.b),
    c: float(MERCURY_HAPKE_PARAMS.c),
    bs0: float(MERCURY_HAPKE_PARAMS.bs0),
    hs: float(MERCURY_HAPKE_PARAMS.hs),
  };
  // Borealis and Caloris: young volcanic plains with far fewer craters.
  const plains = [dirFromLonLatDeg(32.6, 71), dirFromLonLatDeg(161.98, 31.65)] as const;

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('mercDir');
    const shapeNormal = normalize(normalLocal).toVar('mercShapeNormal');
    const sunHeight = dot(normalize(positionWorld), sun).toVar('mercSunHeight');
    const value = float(0).toVar('mercValue');

    // Without air, the night side is black: it needs no relief and no scattering law.
    const sunlit =
      options.shading === 'hapke' ? sunHeight.greaterThan(-0.05) : float(1).greaterThan(0);
    If(sunlit, () => {
      const view = normalize(cameraPosition.sub(positionWorld)).toVar();
      const measured = attribute<'vec3'>('surface', 'vec3').x;
      const smoothPlains = max(
        smoothstep(0.86, 0.93, dot(d, vec3(...plains[0]))),
        smoothstep(0.945, 0.965, dot(d, vec3(...plains[1]))),
      ).toVar();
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
        craterDensity: mix(0.8, 0.22, smoothPlains).toVar(),
        roughness: [21, 53, 123, 290, 680],
        roughSlope: mix(0.085, 0.035, smoothPlains).toVar(),
      });
      const normal = towardsViewer(
        toScene.mul(normalize(shapeNormal.sub(detail.slope))),
        view,
      ).toVar();
      const albedo = max(
        measured
          .mul(detail.mottle.mul(0.16).add(1))
          .add(rayBrightness(d, footprint, rays).mul(0.024))
          .add(detail.fresh.mul(0.024)),
        0.03,
      );
      const ratio = albedo.div(MERCURY_HAPKE_STANDARD).toVar();

      const mu0 = dot(normal, sun).toVar();
      const mu = max(dot(normal, view), LEAST_FACING).toVar();
      if (options.shading !== 'hapke') {
        const flat = hapkeNode(float(1), float(1), float(1), hapkeNodes, MERCURY_THETA_DEG);
        const shade = options.shading === 'albedo' ? float(1) : max(mu0, 0);
        value.assign(ratio.mul(flat).mul(shade));
      } else {
        If(mu0.greaterThan(1e-6), () => {
          value.assign(
            ratio
              .mul(hapkeNode(mu0, mu, dot(sun, view), hapkeNodes, MERCURY_THETA_DEG))
              .mul(smoothstep(-0.04, 0.03, sunHeight)),
          );
        });
      }
    });
    return vec4(vec3(...MERCURY_TINT).mul(value.mul(scale)), 1);
  })();

  const mesh = new Mesh(geometry, material);
  mesh.name = 'mercury';
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(bodyMatrix);
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, highestPointKm: Math.max(0, maxHeightKm) };
}
