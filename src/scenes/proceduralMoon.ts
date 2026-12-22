// Procedural Moon (PROC-4): 3D displaced lunar terrain with real-coordinate maria basins,
// multi-scale procedural Voronoi craters, bright fresh ray systems, micro-regolith normal
// perturbation, Sato et al. Hapke photometry, and physical/boosted earthshine.
// Single draw call, branch-free TSL, smooth 60–120 fps on Apple Silicon iPhones/iPads.
import { Matrix3, Mesh, MeshBasicNodeMaterial, Vector3, type UniformNode } from 'three/webgpu';
import {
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
  cameraPosition,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';
import { HAPKE_ROUGHNESS_DEG } from '../core/hapke';
import { j2000ToScene, type MoonEpoch, type Vec3 } from '../core/moon';
import { AU_KM, EXPOSURE, SUNLIT_FADE } from '../core/photometry';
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
  type FloatNode,
  type Vec3Node,
} from './proceduralNoise';

/** Sato et al. (2014) median lunar Hapke parameters harvested from public/data/moon/hapke.json. */
const MOON_HAPKE = {
  w: 0.33778,
  b: 0.233157,
  c: 0.369601,
  bs0: 1.715581,
  hs: 0.059936,
  standard: 0.038891,
  discMeanIOverF: 0.031162,
} as const;

/** Major lunar maria basins: [lonDeg, latDeg, angularRadiusRad, depthKm]. */
const MARIA_BASINS: readonly (readonly [number, number, number, number])[] = [
  [-56.7, 20.7, 0.56, 2.8], // Oceanus Procellarum
  [-14.9, 34.7, 0.34, 3.6], // Mare Imbrium
  [18.4, 27.3, 0.22, 3.2], // Mare Serenitatis
  [30.8, 8.3, 0.26, 2.9], // Mare Tranquillitatis
  [59.1, 16.2, 0.16, 3.4], // Mare Crisium
  [53.7, -7.8, 0.22, 2.5], // Mare Fecunditatis
  [34.6, -15.2, 0.14, 2.7], // Mare Nectaris
  [-17.3, -20.6, 0.22, 2.4], // Mare Nubium
  [-38.6, -24.5, 0.14, 2.6], // Mare Humorum
  [0.0, 57.6, 0.19, 2.0], // Mare Frigoris
  [-94.7, -19.9, 0.15, 3.8], // Mare Orientale
];

/** Precomputed 3D unit vectors for CPU and GPU basin evaluation. */
const MARIA_VECS = MARIA_BASINS.map(([lon, lat, rad, depth]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  depth,
}));

/** South Pole–Aitken Basin (far side, deep ancient depression). */
const SPA_DIR = dirFromLonLatDeg(180, -53);

/** Iconic named craters: [lonDeg, latDeg, angularRadiusRad, depthKm, hasCentralPeak, hasRays]. */
const HERO_CRATERS: readonly (readonly [number, number, number, number, boolean, boolean])[] = [
  [-11.22, -43.3, 0.042, 4.6, true, true], // Tycho
  [-20.08, 9.62, 0.046, 3.8, true, true], // Copernicus
  [-38.01, 8.12, 0.024, 2.4, false, true], // Kepler
  [-47.49, 23.73, 0.026, 3.0, false, true], // Aristarchus
  [-14.73, -58.62, 0.082, 4.2, false, false], // Clavius
  [4.01, -11.24, 0.052, 3.9, true, false], // Albategnius
  [26.28, -11.45, 0.045, 4.1, true, false], // Theophilus
  [-9.38, 51.62, 0.044, 2.6, false, false], // Plato
  [-157.41, -4.19, 0.125, 4.8, false, false], // Korolev (far side)
  [-128.66, 1.37, 0.15, 5.0, false, false], // Hertzsprung (far side)
  [-151.48, -35.69, 0.14, 4.8, false, false], // Apollo (far side)
];

const HERO_CRATER_VECS = HERO_CRATERS.map(([lon, lat, rad, depth, peak, rays]) => ({
  dir: dirFromLonLatDeg(lon, lat),
  rad,
  depth,
  peak,
  rays,
}));

const RAY_CRATERS = HERO_CRATER_VECS.filter((c) => c.rays);

/** CPU lunar elevation in km above the 1737.4 km reference sphere (for 3D vertex displacement). */
export function moonHeightKm(dx: number, dy: number, dz: number): number {
  // Organic domain warp for basin boundaries
  const warp = fbm3Cpu(dx * 2.4 + 3.1, dy * 2.4 - 1.7, dz * 2.4 + 4.3, 4);

  // Nearside maria basins (smooth, lower basalt plains)
  let mareMask = 0;
  let basinDepth = 0;
  for (const m of MARIA_VECS) {
    const ang = angularDistanceRad(dx, dy, dz, m.dir[0], m.dir[1], m.dir[2]);
    const warpedAng = ang + warp * 0.075;
    const w = 1 - smoothstepCpu(m.rad * 0.65, m.rad * 1.15, warpedAng);
    if (w > mareMask) mareMask = w;
    basinDepth = Math.max(basinDepth, w * m.depth);
  }

  // Far-side South Pole–Aitken basin
  const spaAng = angularDistanceRad(dx, dy, dz, SPA_DIR[0], SPA_DIR[1], SPA_DIR[2]);
  const spaMask = 1 - smoothstepCpu(0.32, 0.68, spaAng + warp * 0.08);

  // Highland crust topography + Apennine/basin-rim mountain ridges
  const highland = fbm3Cpu(dx * 3.5, dy * 3.5, dz * 3.5, 5) * 3.2;
  const ridges = (ridgedFbm3Cpu(dx * 6.5, dy * 6.5, dz * 6.5, 4) - 0.45) * 2.4;
  // Maria are much smoother than rugged highlands
  const terrain = (highland + ridges) * (1 - mareMask * 0.78);

  // Hero named craters
  let craterH = 0;
  for (const c of HERO_CRATER_VECS) {
    const ang = angularDistanceRad(dx, dy, dz, c.dir[0], c.dir[1], c.dir[2]);
    const r = ang / c.rad;
    if (r < 1.45) {
      craterH += craterProfileCpu(r, c.peak) * c.depth;
    }
  }

  return 1.2 + terrain - basinDepth - spaMask * 5.2 + craterH;
}

export interface ProceduralMoonOptions {
  readonly epoch: MoonEpoch;
  readonly radiusKm: number;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
  readonly evenLight?: number | UniformNode<'float', number>;
  readonly earthshine?: {
    readonly direction: Vec3;
    readonly factor: Vec3;
  } | null;
  readonly earthshineBoost?: UniformNode<'float', number>;
}

/** TSL mare mask in [0, 1] from real nearside basin centres warped by 3D FBM. */
function tslMareMask(d: Vec3Node, warp: FloatNode): FloatNode {
  let mask: FloatNode = float(0);
  for (const m of MARIA_VECS) {
    const centre = vec3(m.dir[0], m.dir[1], m.dir[2]);
    // Approximate angular distance via chord length: 2 * asin(|d - c| / 2) ≈ |d - c| for small angles
    // Using acos-free dot-based proximity: cos(ang) = dot(d, c)
    const cosAng = dot(d, centre);
    const cosInner = Math.cos(m.rad * 0.68);
    const cosOuter = Math.cos(m.rad * 1.15);
    const w = smoothstep(cosOuter, cosInner, cosAng.add(warp.mul(0.055)));
    mask = max(mask, w);
  }
  return mask;
}

/** TSL bright ejecta rays radiating from young impact craters (Tycho, Copernicus, Kepler, Aristarchus). */
function tslEjectaRays(d: Vec3Node, detailNoise: FloatNode): FloatNode {
  let rays: FloatNode = float(0);
  for (const c of RAY_CRATERS) {
    const centre = vec3(c.dir[0], c.dir[1], c.dir[2]);
    const cosAng = clamp(dot(d, centre), -1, 1);
    // Radial falloff out to ~6–9 crater radii
    const rayReach = Math.cos(c.rad * 7.5);
    const radial = smoothstep(rayReach, Math.cos(c.rad * 0.7), cosAng);
    // Azimuthal streaks around the crater centre using tangential direction noise
    const tangent = normalize(d.sub(centre.mul(cosAng)).add(vec3(1e-5, 1e-5, 1e-5)));
    const streak = fbm3D(tangent.mul(14.0).add(centre.mul(9.0)), 3);
    const rayPattern = smoothstep(0.46, 0.72, streak).mul(radial);
    // Bright rim halo right around the crater
    const rimHalo = smoothstep(Math.cos(c.rad * 1.8), Math.cos(c.rad * 0.8), cosAng).mul(0.65);
    rays = max(rays, max(rayPattern.mul(0.55), rimHalo).mul(mix(0.75, 1.15, detailNoise)));
  }
  return clamp(rays, 0, 1);
}

/**
 * Create the procedural Moon mesh (1 draw call): 3D displaced sphere + branch-free TSL
 * micro-crater relief, lunar mineral palette, Sato Hapke scattering, and earthshine.
 */
export function createProceduralMoon(options: ProceduralMoonOptions): {
  readonly mesh: Mesh;
  readonly highestPointKm: number;
} {
  const { epoch, radiusKm } = options;
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry(
    [radiusKm, radiusKm, radiusKm],
    192,
    96,
    moonHeightKm,
  );

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const bodyToSceneMat3 = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sunScene = j2000ToScene(epoch.sunDirectionJ2000);
  const sun = uniform(new Vector3(...sunScene));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(EXPOSURE / (r * r));
  const earthshine = options.earthshine ?? null;
  const earthDir = earthshine === null ? null : uniform(new Vector3(...earthshine.direction));
  const earthFactor = earthshine === null ? null : uniform(new Vector3(...earthshine.factor));
  const earthshineBoost = options.earthshineBoost ?? uniform(1);

  const hapkeNodes = {
    w: float(MOON_HAPKE.w),
    b: float(MOON_HAPKE.b),
    c: float(MOON_HAPKE.c),
    bs0: float(MOON_HAPKE.bs0),
    hs: float(MOON_HAPKE.hs),
  };

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('moonDir');
    const baseNormal = normalize(normalLocal).toVar('moonGeomNormal');

    // Low-frequency organic warp and mineral variation (mobile-friendly 4 octaves)
    const macroFbm = fbm3D(d.mul(3.2).add(vec3(1.7, -2.3, 0.9)), 4).toVar('moonMacro');
    const fineNoise = fbm3D(d.mul(22.0), 3).toVar('moonFine');
    const mare = tslMareMask(d, macroFbm.sub(0.5)).toVar('moonMare');

    // Multi-scale procedural Voronoi craters (2×2×2 mobile-fast)
    const medCraters = craterField3D(d, 10.5).toVar('moonMedCraters');
    const smallCraters = craterField3D(d.add(vec3(4.1, -2.7, 1.3)), 28.0).toVar('moonSmallCraters');
    // Highlands are more heavily cratered than younger mare basalt plains
    const craterWeight = mix(float(1.0), float(0.42), mare);
    const craterRelief = medCraters.mul(0.65).add(smallCraters.mul(0.35)).mul(craterWeight);

    // Lightweight tangent-plane normal perturbation for crisp terminator micro-relief
    const bumpStrength = mix(float(0.055), float(0.025), mare);
    const perturbedBodyNormal = perturbBodyNormalTSL(
      d,
      baseNormal,
      (p) =>
        craterField3D(p, 10.5)
          .mul(0.55)
          .add(craterField3D(p.add(vec3(4.1, -2.7, 1.3)), 28.0).mul(0.3))
          .add(fbm3D(p.mul(36.0), 2).mul(0.15)),
      0.0022,
      1.0,
    );
    const finalBodyNormal = normalize(mix(baseNormal, perturbedBodyNormal, bumpStrength.mul(8.0)));
    const normal = normalize(bodyToSceneMat3.mul(finalBodyNormal)).toVar('moonNormal');

    // Lunar albedo & subtle mineral tint (highland anorthosite vs titanium/iron basalt maria)
    const highlandAlbedo = float(0.044)
      .add(macroFbm.sub(0.5).mul(0.014))
      .add(fineNoise.sub(0.5).mul(0.008));
    const mareAlbedo = float(0.019)
      .add(macroFbm.sub(0.5).mul(0.007))
      .add(fineNoise.sub(0.5).mul(0.004));
    const rays = tslEjectaRays(d, fineNoise).toVar('moonRays');
    // Fresh crater rims brighten slightly; bowls darken slightly
    const craterAlbedoMod = float(1.0).add(craterRelief.mul(0.24));
    const albedo = clamp(
      mix(highlandAlbedo, mareAlbedo, mare).mul(craterAlbedoMod).add(rays.mul(0.022)),
      0.012,
      0.095,
    );

    // Realistic yet visually crisp lunar mineral hues (LRO WAC 643/566/415 nm character)
    const highlandTint = vec3(1.03, 1.0, 0.94);
    const mareBlueTi = vec3(0.86, 0.9, 0.98);
    const mareWarmFe = vec3(0.98, 0.93, 0.87);
    const mareTint = mix(mareBlueTi, mareWarmFe, smoothstep(0.35, 0.68, macroFbm));
    const tint = mix(mix(highlandTint, mareTint, mare), vec3(1.05, 1.04, 1.02), rays.mul(0.7));

    // Hapke scattering (Sato et al. 2014 median law)
    const view = normalize(cameraPosition.sub(positionWorld));
    const mu0 = dot(normal, sun);
    const mu = dot(normal, view);
    const ratio = albedo.div(MOON_HAPKE.standard);

    const lit = (cosLight: FloatNode, cosG: FloatNode): FloatNode =>
      ratio
        .mul(hapkeNode(cosLight, mu, cosG, hapkeNodes, HAPKE_ROUGHNESS_DEG))
        .mul(step(1e-6, cosLight))
        .mul(step(1e-6, mu));

    // Smooth horizon fade along the geometric sphere terminator so mountains past terminator
    // catch grazing light cleanly without hard faceting
    const sphereNormal = normalize(positionWorld);
    const horizonFade = smoothstep(-0.04, 0.03, dot(sphereNormal, sun));

    let radianceFactor: Node<'float'>;
    if (options.shading === 'albedo') {
      radianceFactor = ratio.mul(
        hapkeNode(float(1), float(1), float(1), hapkeNodes, HAPKE_ROUGHNESS_DEG),
      );
    } else if (options.shading === 'lambert') {
      radianceFactor = ratio
        .mul(hapkeNode(float(1), float(1), float(1), hapkeNodes, HAPKE_ROUGHNESS_DEG))
        .mul(max(mu0, 0));
    } else {
      const sunlit = lit(mu0, dot(sun, view)).mul(horizonFade);
      const even = options.evenLight ?? 0;
      radianceFactor =
        typeof even === 'number' && even === 0 ? sunlit : mix(sunlit, lit(mu, float(1)), even);
    }

    const sunDisplay = radianceFactor.mul(scale);
    let value: Vec3Node = vec3(sunDisplay);
    if (options.shading === 'hapke' && earthDir !== null && earthFactor !== null) {
      const fromEarth = lit(dot(normal, earthDir), dot(earthDir, view));
      const boost = mix(
        float(1),
        earthshineBoost,
        float(1).sub(smoothstep(0, SUNLIT_FADE, sunDisplay)),
      );
      value = value.add(earthFactor.mul(fromEarth).mul(scale).mul(boost));
    }

    return vec4(value.mul(tint), 1);
  })();

  const mesh = new Mesh(geometry, material);
  mesh.name = 'moon';
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(bodyMatrix);
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, highestPointKm: Math.max(0, maxHeightKm) };
}
