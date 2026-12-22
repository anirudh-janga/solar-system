// Procedural Mercury (PROC-6): 3D displaced heavily cratered ellipsoid featuring Caloris Basin
// & antipodal chaotic terrain, Rembrandt & Beethoven basins, Borealis Planitia smooth volcanic
// plains, lobate scarps, dark Low-Reflectance Material (LRM) patches, bright-rayed young craters
// (Debussy, Kuiper, Hokusai, Degas), and harvested MESSENGER Hapke photometry.
// Single draw call, branch-free TSL, smooth 60–120 fps on Apple Silicon iPhones/iPads.
import { Matrix3, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
  cameraPosition,
  clamp,
  dot,
  float,
  Fn,
  max,
  mix,
  normalize,
  normalLocal,
  positionLocal,
  positionWorld,
  smoothstep,
  step,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { hapke } from '../core/hapke';
import type { MercuryEpoch } from '../core/mercury';
import { j2000ToScene, type Vec3 } from '../core/moon';
import { AU_KM, MERCURY_EXPOSURE } from '../core/photometry';
import {
  angularDistanceRad,
  craterProfileCpu,
  dirFromLonLatDeg,
  fbm3Cpu,
  ridgedFbm3Cpu,
  smoothstepCpu,
} from '../core/proceduralNoiseCpu';
import { hapkeNode } from './hapkeNode';
import { bodyToSceneMatrix4, createDisplacedBodyGeometry } from './proceduralBody';
import {
  craterField3D,
  fbm3D,
  perturbBodyNormalTSL,
  ridgedFbm3D,
  type FloatNode,
  type Vec3Node,
} from './proceduralNoise';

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

/** Major smooth volcanic plains / giant impact basins: [lonDeg, latDeg, angularRadiusRad, depthKm]. */
const SMOOTH_BASINS = (
  [
    [161.98, 31.65, 0.32, 3.2], // Caloris Planitia
    [32.6, 67.3, 0.52, 2.4], // Borealis Planitia
    [87.87, -32.89, 0.15, 3.4], // Rembrandt
    [-124.21, -20.86, 0.13, 3.0], // Beethoven
    [-164.64, -16.23, 0.08, 2.6], // Tolstoj
    [57.37, 27.66, 0.075, 2.8], // Rachmaninoff
  ] as const
).map(([lon, lat, rad, depth]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  depth,
}));

/** Caloris antipode (chaotic hilly terrain formed by focused seismic waves). */
const CALORIS_ANTIPODE = dirFromLonLatDeg(-18.02, -31.65);

/** Prominent bright-rayed young craters: [lonDeg, latDeg, angularRadiusRad]. */
const RAY_CRATERS = (
  [
    [12.54, -33.95, 0.022], // Debussy
    [-31.32, -11.34, 0.018], // Kuiper
    [16.65, 57.84, 0.026], // Hokusai
    [-127.34, 37.08, 0.016], // Degas
  ] as const
).map(([lon, lat, rad]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
}));

/** CPU Mercury elevation in km above the base ellipsoid (for 3D vertex displacement). */
export function mercuryHeightKm(dx: number, dy: number, dz: number): number {
  const warp = fbm3Cpu(dx * 2.8 - 1.4, dy * 2.8 + 2.7, dz * 2.8 - 0.9, 4);

  let smoothMask = 0;
  let basinH = 0;
  for (const b of SMOOTH_BASINS) {
    const ang = angularDistanceRad(dx, dy, dz, b.dir[0], b.dir[1], b.dir[2]);
    const warpedAng = ang + warp * 0.05;
    const inside = 1 - smoothstepCpu(b.rad * 0.65, b.rad * 1.05, warpedAng);
    if (inside > smoothMask) smoothMask = inside;
    // Caloris Montes / basin mountain rings
    const rimDist = Math.abs(warpedAng / b.rad - 1.04);
    const rim = rimDist < 0.28 ? Math.pow(1 - rimDist / 0.28, 2) * (b.depth * 0.65) : 0;
    basinH += -inside * b.depth + rim;
  }

  // Chaotic antipodal terrain opposite Caloris
  const antiAng = angularDistanceRad(
    dx,
    dy,
    dz,
    CALORIS_ANTIPODE[0],
    CALORIS_ANTIPODE[1],
    CALORIS_ANTIPODE[2],
  );
  const antipode =
    (1 - smoothstepCpu(0.12, 0.34, antiAng)) *
    (ridgedFbm3Cpu(dx * 12.0, dy * 12.0, dz * 12.0, 4) - 0.3) *
    3.6;

  // Saturated ancient cratered crust + tectonic lobate scarps
  const crust = fbm3Cpu(dx * 4.5, dy * 4.5, dz * 4.5, 4) * 2.2;
  const scarps = (ridgedFbm3Cpu(dx * 8.5, dy * 8.5, dz * 8.5, 4) - 0.5) * 2.5;

  // Young rayed craters
  let youngH = 0;
  for (const c of RAY_CRATERS) {
    const ang = angularDistanceRad(dx, dy, dz, c.dir[0], c.dir[1], c.dir[2]);
    const r = ang / c.rad;
    if (r < 1.45) youngH += craterProfileCpu(r, true) * 2.4;
  }

  return (crust + scarps) * (1 - smoothMask * 0.68) + basinH + antipode + youngH;
}

export interface ProceduralMercuryOptions {
  readonly epoch: MercuryEpoch;
  readonly radiiKm: Vec3;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
}

function tslSmoothPlainsMask(d: Vec3Node, warp: FloatNode): FloatNode {
  let mask: FloatNode = float(0);
  for (const b of SMOOTH_BASINS) {
    const centre = vec3(b.dir[0], b.dir[1], b.dir[2]);
    const cosAng = dot(d, centre);
    const w = smoothstep(
      Math.cos(b.rad * 1.12),
      Math.cos(b.rad * 0.62),
      cosAng.add(warp.mul(0.05)),
    );
    mask = max(mask, w);
  }
  return mask;
}

function tslMercuryRays(d: Vec3Node, detailNoise: FloatNode, warpVec: Vec3Node): FloatNode {
  const fineDust = smoothstep(0.32, 0.72, fbm3D(d.mul(15.0), 3));
  let rays: FloatNode = float(0);
  for (const c of RAY_CRATERS) {
    const centre = vec3(c.dir[0], c.dir[1], c.dir[2]);
    const cosAng = clamp(dot(d, centre), -1, 1);
    const radial = smoothstep(
      Math.cos(c.rad * 8.5),
      Math.cos(c.rad * 0.65),
      cosAng.add(detailNoise.sub(0.5).mul(0.05)),
    );
    const tangent = normalize(d.sub(centre.mul(cosAng)).add(vec3(1e-5, 1e-5, 1e-5)));
    const warpedTan = normalize(tangent.add(warpVec.mul(0.32)));
    const broadPlume = fbm3D(warpedTan.mul(5.5).add(centre.mul(9.0)), 3);
    const pattern = smoothstep(0.47, 0.75, broadPlume).mul(fineDust).mul(radial);
    const halo = smoothstep(
      Math.cos(c.rad * 2.1),
      Math.cos(c.rad * 0.78),
      cosAng.add(detailNoise.sub(0.5).mul(0.02)),
    ).mul(0.55);
    rays = max(rays, max(pattern.mul(0.5), halo));
  }
  return clamp(rays, 0, 1);
}

/**
 * Create procedural Mercury (1 draw call): 3D displaced ellipsoid + saturated Voronoi cratering,
 * LRM dark patches, bright crater rays, and harvested MESSENGER Hapke photometry.
 */
export function createProceduralMercury(options: ProceduralMercuryOptions): {
  readonly mesh: Mesh;
  readonly highestPointKm: number;
} {
  const { epoch, radiiKm } = options;
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry(radiiKm, 192, 96, mercuryHeightKm);

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const bodyToSceneMat3 = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sunScene = j2000ToScene(epoch.sunDirectionJ2000);
  const sun = uniform(new Vector3(...sunScene));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(MERCURY_EXPOSURE / (r * r));

  const hapkeNodes = {
    w: float(MERCURY_HAPKE_PARAMS.w),
    b: float(MERCURY_HAPKE_PARAMS.b),
    c: float(MERCURY_HAPKE_PARAMS.c),
    bs0: float(MERCURY_HAPKE_PARAMS.bs0),
    hs: float(MERCURY_HAPKE_PARAMS.hs),
  };

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('mercDir');
    const baseNormal = normalize(normalLocal).toVar('mercGeomNormal');

    const macroFbm = fbm3D(d.mul(3.6).add(vec3(-2.4, 1.8, 3.1)), 4);
    const midFbm = fbm3D(d.mul(10.0).add(vec3(2.9, -3.7, 1.4)), 4);
    const fineNoise = fbm3D(d.mul(24.0), 3);
    const warpVec = vec3(macroFbm.sub(0.5), midFbm.sub(0.5), fineNoise.sub(0.5));
    const plains = tslSmoothPlainsMask(d, macroFbm.sub(0.5).add(midFbm.sub(0.5).mul(0.45)));

    // Heavy multi-scale overlapping geological cratering + tectonic lobate scarps
    const dWarp = d.add(warpVec.mul(0.016));
    const dRot1 = vec3(
      dWarp.x.mul(0.8).sub(dWarp.y.mul(0.6)),
      dWarp.x.mul(0.6).add(dWarp.y.mul(0.8)),
      dWarp.z,
    );
    const dRot2 = vec3(
      dWarp.x,
      dWarp.y.mul(0.76).sub(dWarp.z.mul(0.65)),
      dWarp.y.mul(0.65).add(dWarp.z.mul(0.76)),
    );
    const bigCraters = craterField3D(dWarp.add(vec3(2.1, -1.4, 3.3)), 5.0);
    const medCraters = craterField3D(dRot1.add(vec3(-1.3, 2.7, -2.1)), 11.2);
    const smallCraters = craterField3D(dRot2.add(vec3(-3.3, 5.1, -1.9)), 24.5);
    const craterWeight = mix(float(1.0), float(0.35), plains);
    const craterRelief = bigCraters
      .mul(0.42)
      .add(medCraters.mul(0.36))
      .add(smallCraters.mul(0.22))
      .mul(craterWeight);

    const perturbedBodyNormal = perturbBodyNormalTSL(
      d,
      baseNormal,
      (p) => {
        const pw = p.add(warpVec.mul(0.014));
        const pr = vec3(pw.x.mul(0.8).sub(pw.y.mul(0.6)), pw.x.mul(0.6).add(pw.y.mul(0.8)), pw.z);
        return craterField3D(pw.add(vec3(2.1, -1.4, 3.3)), 5.4)
          .mul(0.28)
          .add(craterField3D(pr.add(vec3(-1.3, 2.7, -2.1)), 11.5).mul(0.28))
          .add(ridgedFbm3D(p.mul(14.0), 2).mul(0.26))
          .add(fbm3D(p.mul(24.0), 2).mul(0.18));
      },
      0.0032,
      0.0068,
    );
    const normal = normalize(bodyToSceneMat3.mul(perturbedBodyNormal));

    // Calibrated Mercury reflectance & colour: darker slate-taupe crust, dark blue-grey LRM
    // patches, warmer volcanic plains (Caloris / Borealis), and bright young crater rays
    const lrmPatch = smoothstep(0.55, 0.77, fbm3D(d.mul(5.2).add(vec3(6.1, -4.2, 2.3)), 3));
    const rays = tslMercuryRays(d, midFbm, warpVec);

    const baseAlbedo = float(0.072)
      .add(macroFbm.sub(0.5).mul(0.02))
      .add(midFbm.sub(0.5).mul(0.014))
      .add(fineNoise.sub(0.5).mul(0.01))
      .mul(mix(float(1.0), float(1.16), plains))
      .mul(mix(float(1.0), float(0.66), lrmPatch))
      .mul(float(1.0).add(max(craterRelief, 0).mul(0.5)).add(craterRelief.mul(0.14)))
      .add(rays.mul(0.048));
    const albedo = clamp(baseAlbedo, 0.032, 0.17);

    const crustTint = vec3(1.04, 0.99, 0.92); // warm slate-taupe
    const plainsTint = vec3(1.1, 1.0, 0.88); // slightly redder volcanic plains
    const lrmTint = vec3(0.86, 0.9, 0.96); // darker bluish carbon-rich LRM
    let tint: Vec3Node = mix(crustTint, plainsTint, plains);
    tint = mix(tint, lrmTint, lrmPatch.mul(0.75));
    tint = mix(tint, vec3(1.06, 1.05, 1.03), rays.mul(0.75));

    // MESSENGER Hapke scattering
    const view = normalize(cameraPosition.sub(positionWorld));
    const mu0 = dot(normal, sun);
    const mu = dot(normal, view);
    const sphereNormal = normalize(positionWorld);
    const horizonFade = smoothstep(-0.04, 0.03, dot(sphereNormal, sun));

    const ratio = albedo.div(MERCURY_HAPKE_STANDARD);
    const hapkeFactor = ratio
      .mul(hapkeNode(mu0, mu, dot(sun, view), hapkeNodes, MERCURY_THETA_DEG))
      .mul(step(1e-6, mu0))
      .mul(step(1e-6, mu))
      .mul(horizonFade);

    let radianceFactor;
    if (options.shading === 'albedo') {
      radianceFactor = ratio.mul(
        hapkeNode(float(1), float(1), float(1), hapkeNodes, MERCURY_THETA_DEG),
      );
    } else if (options.shading === 'lambert') {
      radianceFactor = ratio
        .mul(hapkeNode(float(1), float(1), float(1), hapkeNodes, MERCURY_THETA_DEG))
        .mul(max(mu0, 0));
    } else {
      radianceFactor = hapkeFactor;
    }

    return vec4(tint.mul(radianceFactor.mul(scale)), 1);
  })();

  const mesh = new Mesh(geometry, material);
  mesh.name = 'mercury';
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(bodyMatrix);
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, highestPointKm: Math.max(0, maxHeightKm) };
}
