// Procedural Mars + thin dusty Martian atmosphere (PROC-5): 3D displaced oblate ellipsoid with
// hemispheric dichotomy, Tharsis volcanoes (Olympus Mons), Valles Marineris rift canyon, Hellas &
// Argyre basins, polar ice caps, calibrated ochre/basalt mineral palette, harvested Hapke
// photometry, and a dusty butterscotch/twilight atmospheric limb halo.
// 2 draw calls total, branch-free TSL, smooth 60–120 fps on Apple Silicon iPhones/iPads.
import { Group, Matrix3, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
  abs,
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
import type { MarsEpoch } from '../core/mars';
import { j2000ToScene, type Vec3 } from '../core/moon';
import { AU_KM, EXPOSURE } from '../core/photometry';
import {
  angularDistanceRad,
  dirFromLonLatDeg,
  fbm3Cpu,
  ridgedFbm3Cpu,
  smoothstepCpu,
} from '../core/proceduralNoiseCpu';
import { hapkeNode } from './hapkeNode';
import {
  bodyToSceneMatrix4,
  createAtmosphereMesh,
  createDisplacedBodyGeometry,
} from './proceduralBody';
import {
  craterField3D,
  fbm3D,
  fresnelRim,
  perturbBodyNormalTSL,
  ridgedFbm3D,
  type FloatNode,
  type Vec3Node,
} from './proceduralNoise';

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

/** Major Martian shield volcanoes: [lonDeg, latDeg, angularRadiusRad, peakKm, hasCaldera]. */
const VOLCANOES = (
  [
    [-133.8, 18.65, 0.095, 19.5, true], // Olympus Mons
    [-104.08, 11.92, 0.062, 13.5, true], // Ascraeus Mons
    [-112.96, 1.48, 0.056, 10.5, true], // Pavonis Mons
    [-120.09, -8.26, 0.065, 12.5, true], // Arsia Mons
    [147.21, 25.02, 0.06, 11.0, true], // Elysium Mons
    [-110.71, 41.08, 0.085, 6.0, false], // Alba Mons
  ] as const
).map(([lon, lat, rad, peak, caldera]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  peak,
  caldera,
}));

/** Major Martian impact basins: [lonDeg, latDeg, angularRadiusRad, depthKm]. */
const BASINS = (
  [
    [70.5, -42.43, 0.34, 7.6], // Hellas Planitia
    [-43.31, -49.84, 0.16, 4.4], // Argyre Planitia
    [88.38, 13.94, 0.18, 3.2], // Isidis Planitia
  ] as const
).map(([lon, lat, rad, depth]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  depth,
}));

const THARSIS_DIR = dirFromLonLatDeg(-112, 2);

/** Dark basaltic albedo regions: [lonDeg, latDeg, angularRadiusRad, strength]. */
const DARK_REGIONS = (
  [
    [67.1, 9.2, 0.24, 0.85], // Syrtis Major Planum
    [-20.74, 49.76, 0.42, 0.72], // Acidalia Planitia
    [-3.14, -0.04, 0.22, 0.65], // Meridiani / Sinus Sabaeus
    [147.7, -32.7, 0.38, 0.55], // Terra Cimmeria dark band
    [-154.2, -39.5, 0.32, 0.5], // Terra Sirenum
  ] as const
).map(([lon, lat, rad, strength]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  strength,
}));

/** Valles Marineris rift factor in [0, 1] at a 3D unit-sphere direction (CPU). */
function vallesMarinerisMaskCpu(dx: number, dy: number, dz: number, warp: number): number {
  const lonDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const latDeg = (Math.asin(Math.max(-1, Math.min(1, dz))) * 180) / Math.PI;
  // Stretches from ~-98° to ~-35° longitude along a gently sloping equatorial-south track
  const lonMask = smoothstepCpu(-102, -88, lonDeg) * (1 - smoothstepCpu(-44, -30, lonDeg));
  if (lonMask <= 0) return 0;
  const targetLat = -10.5 - ((lonDeg + 68) / 34) * 3.5 + warp * 3.0;
  const dLat = Math.abs(latDeg - targetLat);
  const canyonWidth = 3.2 + Math.abs(warp) * 1.4;
  return lonMask * (1 - smoothstepCpu(canyonWidth * 0.35, canyonWidth, dLat));
}

/** CPU Martian elevation in km above the base oblate ellipsoid (for 3D vertex displacement). */
export function marsHeightKm(dx: number, dy: number, dz: number): number {
  const warp = fbm3Cpu(dx * 2.5 + 1.2, dy * 2.5 - 3.4, dz * 2.5 + 2.1, 4);

  // Hemispheric dichotomy: smooth northern lowlands vs rugged southern highlands
  const dichotomyLat = dz + warp * 0.14;
  const highlands = 1 - smoothstepCpu(-0.08, 0.32, dichotomyLat);
  const dichotomyH = highlands * 4.8 - 2.6;

  // Tharsis volcanic bulge
  const tharsisAng = angularDistanceRad(dx, dy, dz, THARSIS_DIR[0], THARSIS_DIR[1], THARSIS_DIR[2]);
  const tharsisBulge = (1 - smoothstepCpu(0.15, 0.72, tharsisAng + warp * 0.08)) * 5.2;

  // Shield volcanoes with summit calderas
  let volcanoH = 0;
  for (const v of VOLCANOES) {
    const ang = angularDistanceRad(dx, dy, dz, v.dir[0], v.dir[1], v.dir[2]);
    const r = ang / v.rad;
    if (r < 1.35) {
      const cone = Math.pow(Math.max(0, 1 - r / 1.35), 1.45) * v.peak;
      const caldera = v.caldera && r < 0.16 ? (1 - r / 0.16) * (v.peak * 0.18) : 0;
      volcanoH = Math.max(volcanoH, cone - caldera);
    }
  }

  // Hellas, Argyre, Isidis impact basins
  let basinH = 0;
  for (const b of BASINS) {
    const ang = angularDistanceRad(dx, dy, dz, b.dir[0], b.dir[1], b.dir[2]);
    const w = 1 - smoothstepCpu(b.rad * 0.45, b.rad * 1.05, ang + warp * 0.06);
    basinH = Math.min(basinH, -w * b.depth);
  }

  // Valles Marineris giant rift canyon
  const canyon = vallesMarinerisMaskCpu(dx, dy, dz, warp) * 7.5;

  // Eroded ridges & highland roughness
  const macro = fbm3Cpu(dx * 4.2, dy * 4.2, dz * 4.2, 4) * (1.2 + highlands * 1.8);
  const ridges = (ridgedFbm3Cpu(dx * 7.5, dy * 7.5, dz * 7.5, 4) - 0.45) * (0.9 + highlands * 1.4);

  return dichotomyH + tharsisBulge + volcanoH + basinH - canyon + macro + ridges;
}

export interface ProceduralMarsOptions {
  readonly epoch: MarsEpoch;
  readonly radiiKm: Vec3;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
}

/** TSL dark basaltic province mask (Syrtis Major, Acidalia, Meridiani, Terra Cimmeria). */
function tslDarkBasaltMask(d: Vec3Node, warp: FloatNode): FloatNode {
  let mask: FloatNode = float(0);
  for (const reg of DARK_REGIONS) {
    const centre = vec3(reg.dir[0], reg.dir[1], reg.dir[2]);
    const cosAng = dot(d, centre);
    const w = smoothstep(
      Math.cos(reg.rad * 1.15),
      Math.cos(reg.rad * 0.42),
      cosAng.add(warp.mul(0.085)),
    ).mul(reg.strength);
    mask = max(mask, w);
  }
  return clamp(mask, 0, 1);
}

/**
 * Create procedural Mars + thin dusty atmosphere (2 draw calls total).
 */
export function createProceduralMars(options: ProceduralMarsOptions): {
  readonly group: Group;
  readonly highestPointKm: number;
} {
  const { epoch, radiiKm } = options;
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry(radiiKm, 192, 96, marsHeightKm);

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const bodyToSceneMat3 = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sunScene = j2000ToScene(epoch.sunDirectionJ2000);
  const sun = uniform(new Vector3(...sunScene));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(EXPOSURE / (r * r));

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
    const baseNormal = normalize(normalLocal).toVar('marsGeomNormal');

    const macroFbm = fbm3D(d.mul(3.4).add(vec3(2.1, -1.5, 3.7)), 4);
    const midFbm = fbm3D(d.mul(8.8).add(vec3(-2.7, 3.1, -1.4)), 4);
    const fineNoise = fbm3D(d.mul(20.0), 3);
    const ridges = ridgedFbm3D(d.mul(10.5), 3);

    const warpVec = vec3(macroFbm.sub(0.5), midFbm.sub(0.5), fineNoise.sub(0.5));

    // Southern highlands vs smoother northern lowlands
    const highlands = float(1).sub(smoothstep(-0.08, 0.32, d.z.add(macroFbm.sub(0.5).mul(0.24))));

    // Lightweight tangent-plane micro-relief (dust-mantled craters + wind-carved ridges & regolith)
    const perturbedBodyNormal = perturbBodyNormalTSL(
      d,
      baseNormal,
      (p) => {
        const pw = p.add(warpVec.mul(0.016));
        return craterField3D(pw, 8.5)
          .mul(mix(float(0.18), float(0.5), highlands))
          .add(ridgedFbm3D(p.mul(11.0), 3).mul(0.22))
          .add(fbm3D(p.mul(24.0), 3).mul(0.22));
      },
      0.0035,
      0.0055,
    );
    const normal = normalize(bodyToSceneMat3.mul(perturbedBodyNormal));

    // Martian mineral palette: bright ochre dust, iron-oxide terracotta, dark basaltic provinces
    const darkBasalt = tslDarkBasaltMask(d, macroFbm.sub(0.5).add(midFbm.sub(0.5).mul(0.55)));
    const brightDust = vec3(0.45, 0.225, 0.11);
    const ochreRock = vec3(0.29, 0.135, 0.068);
    const basaltCol = vec3(0.1, 0.064, 0.048);

    const dustBlend = smoothstep(
      0.28,
      0.74,
      macroFbm.mul(0.5).add(midFbm.mul(0.32)).add(fineNoise.mul(0.18)),
    );
    let surfaceCol: Vec3Node = mix(ochreRock, brightDust, dustBlend);
    surfaceCol = mix(surfaceCol, basaltCol, darkBasalt.mul(mix(0.62, 1.0, ridges)));
    // Subtle dark volcanic/canyon streaks in ridged escarpments
    surfaceCol = surfaceCol.mul(mix(float(0.86), float(1.12), ridges));

    // Polar ice caps (Planum Boreum & Planum Australe) with organic spiral-chasma edge
    const latAbs = abs(d.z);
    const capEdge = float(0.968).add(macroFbm.sub(0.5).mul(0.025)).sub(ridges.mul(0.012));
    const iceMask = smoothstep(capEdge, capEdge.add(0.014), latAbs).toVar('marsIce');
    const iceCol = vec3(0.56, 0.54, 0.52);
    surfaceCol = mix(surfaceCol, iceCol, iceMask);

    // Hapke scattering
    const view = normalize(cameraPosition.sub(positionWorld));
    const mu0 = dot(normal, sun);
    const mu = dot(normal, view);
    const sphereNormal = normalize(positionWorld);
    const horizonFade = smoothstep(-0.04, 0.03, dot(sphereNormal, sun));

    const hapkeFactor = hapkeNode(mu0, mu, dot(sun, view), hapkeNodes, MARS_THETA_DEG)
      .div(MARS_HAPKE_STANDARD)
      .mul(step(1e-6, mu0))
      .mul(step(1e-6, mu))
      .mul(horizonFade);

    let shaded: Vec3Node;
    if (options.shading === 'albedo') {
      shaded = surfaceCol;
    } else if (options.shading === 'lambert') {
      shaded = surfaceCol.mul(max(mu0, 0));
    } else {
      shaded = surfaceCol.mul(hapkeFactor);
    }

    // Subtle surface dusty-atmosphere aerial haze near the sunlit limb & cool twilight terminator
    const rim = fresnelRim(sphereNormal, view, 3.2);
    const ndlSphere = dot(sphereNormal, sun);
    const dayHaze = vec3(0.34, 0.19, 0.11).mul(smoothstep(-0.05, 0.55, ndlSphere));
    const twilightHaze = vec3(0.11, 0.15, 0.24).mul(
      smoothstep(-0.18, 0.05, ndlSphere).mul(float(1).sub(smoothstep(0.05, 0.28, ndlSphere))),
    );
    const surfaceAtmo = dayHaze.add(twilightHaze).mul(rim).mul(0.36);

    const out = options.shading === 'hapke' ? shaded.add(surfaceAtmo) : shaded;
    return vec4(out.mul(scale), 1);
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
      scale: 1.022,
      sunScene,
      bodyMatrix,
      dayColour: [0.82, 0.45, 0.24],
      twilightColour: [0.36, 0.48, 0.72],
      intensity: (EXPOSURE / (r * r)) * 0.24,
      rimPower: 3.8,
      name: 'mars-atmosphere',
    });
    group.add(atmosphere);
  }

  return { group, highestPointKm: Math.max(0, maxHeightKm) };
}
