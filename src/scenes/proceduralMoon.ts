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
import { bodyToSceneMatrix4 } from './proceduralBody';
import { createMoonTerrainGeometry } from './moonTerrainGeometry';
import {
  craterField3D,
  fbm3D,
  perturbBodyNormalTSL,
  ridgedFbm3D,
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
  [-56.7, 20.7, 0.54, 2.8], // Oceanus Procellarum
  [-14.9, 34.7, 0.34, 3.6], // Mare Imbrium
  [-31.5, 44.1, 0.09, 3.0], // Sinus Iridum
  [18.4, 27.3, 0.22, 3.2], // Mare Serenitatis
  [30.8, 8.3, 0.25, 2.9], // Mare Tranquillitatis
  [59.1, 16.2, 0.15, 3.4], // Mare Crisium
  [53.7, -7.8, 0.21, 2.5], // Mare Fecunditatis
  [34.6, -15.2, 0.14, 2.7], // Mare Nectaris
  [3.6, 13.3, 0.085, 2.2], // Mare Vaporum
  [-17.3, -20.6, 0.22, 2.4], // Mare Nubium
  [-38.6, -24.5, 0.14, 2.6], // Mare Humorum
  [0.0, 57.6, 0.18, 2.0], // Mare Frigoris
  [-68.3, -5.2, 0.06, 2.8], // Grimaldi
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

/** TSL organic mare mask in [0, 1] with jagged fractured coastlines & basalt bays. */
function tslMareMask(d: Vec3Node, warpCoarse: FloatNode, warpFine: FloatNode): FloatNode {
  let mask: FloatNode = float(0);
  const edgeNoise = warpCoarse.mul(0.14).add(warpFine.mul(0.065));
  for (const m of MARIA_VECS) {
    const centre = vec3(m.dir[0], m.dir[1], m.dir[2]);
    const cosAng = dot(d, centre);
    const cosInner = Math.cos(m.rad * 0.72);
    const cosOuter = Math.cos(m.rad * 1.18);
    const w = smoothstep(cosOuter, cosInner, cosAng.add(edgeNoise));
    mask = max(mask, w);
  }
  // Break up uniform mare interiors with faint highland islands & lava-flow shorelines
  const islandBreak = smoothstep(0.68, 0.86, warpFine.add(0.5));
  return clamp(mask.mul(float(1).sub(islandBreak.mul(0.45))), 0, 1);
}

/** TSL realistic dusty feathered ejecta plumes (organic wispy streaks, never geometric spokes). */
function tslEjectaRays(d: Vec3Node, detailNoise: FloatNode, warpVec: Vec3Node): FloatNode {
  const fineDust = smoothstep(0.32, 0.72, fbm3D(d.mul(14.0), 3));
  let rays: FloatNode = float(0);
  for (const c of RAY_CRATERS) {
    const centre = vec3(c.dir[0], c.dir[1], c.dir[2]);
    const cosAng = clamp(dot(d, centre), -1, 1);
    const rayReach = Math.cos(c.rad * 7.2);
    const radial = smoothstep(
      rayReach,
      Math.cos(c.rad * 0.65),
      cosAng.add(detailNoise.sub(0.5).mul(0.06)),
    );
    const tangent = normalize(d.sub(centre.mul(cosAng)).add(vec3(1e-5, 1e-5, 1e-5)));
    const warpedTan = normalize(tangent.add(warpVec.mul(0.32)));
    const broadPlume = fbm3D(warpedTan.mul(5.5).add(centre.mul(7.0)), 3);
    const plume = smoothstep(0.48, 0.76, broadPlume).mul(fineDust).mul(radial);
    const blanket = smoothstep(
      Math.cos(c.rad * 2.1),
      Math.cos(c.rad * 0.75),
      cosAng.add(detailNoise.sub(0.5).mul(0.025)),
    ).mul(0.52);
    rays = max(rays, max(plume.mul(0.42), blanket));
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
  // The initial camera looks from Earth; centre the highest geometric detail on that sub-viewer
  // point and grade ring spacing outward. Heights are cached once, never sampled in the frame loop.
  const m = epoch.j2000ToBodyFixed;
  const [earthX, earthY, earthZ] = epoch.earthDirectionJ2000;
  const earthFacingBodyFixed: [number, number, number] = [
    m[0][0] * earthX + m[0][1] * earthY + m[0][2] * earthZ,
    m[1][0] * earthX + m[1][1] * earthY + m[1][2] * earthZ,
    m[2][0] * earthX + m[2][1] * earthY + m[2][2] * earthZ,
  ];
  const { geometry, maxHeightKm } = createMoonTerrainGeometry(
    radiusKm,
    earthFacingBodyFixed,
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

    // Multi-scale organic warp, regolith mottling, and ridged highlands
    const macroFbm = fbm3D(d.mul(3.4).add(vec3(1.7, -2.3, 0.9)), 4);
    const midFbm = fbm3D(d.mul(9.5).add(vec3(-3.1, 2.4, -1.8)), 4);
    const fineNoise = fbm3D(d.mul(24.0), 3);
    const ridges = ridgedFbm3D(d.mul(7.5), 3);
    const warpVec = vec3(macroFbm.sub(0.5), midFbm.sub(0.5), fineNoise.sub(0.5));
    const mare = tslMareMask(d, macroFbm.sub(0.5), midFbm.sub(0.5));

    // Three orthogonally-rotated, domain-warped geological crater scales (large ancient + medium + fine)
    // Domain warp makes crater rims subtly polygonal/slumped; orthogonal rotations prevent grid alignment
    const dWarp = d.add(warpVec.mul(0.018));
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
    const bigCraters = craterField3D(dWarp.add(vec3(-1.9, 3.2, 0.7)), 4.6);
    const medCraters = craterField3D(dRot1.add(vec3(2.3, -1.7, 4.1)), 10.7);
    const smallCraters = craterField3D(dRot2.add(vec3(4.1, -2.7, 1.3)), 23.5);
    // Highlands are saturated with overlapping craters; maria have sparser post-flooding craters
    const craterWeight = mix(float(1.0), float(0.28), mare);
    const craterRelief = bigCraters
      .mul(0.45)
      .add(medCraters.mul(0.35))
      .add(smallCraters.mul(0.2))
      .mul(craterWeight);

    // Balanced geological normal perturbation: interlocking highland ridges + rocky regolith + overlapping craters
    const bumpBlend = mix(float(1.0), float(0.28), mare);
    const perturbedBodyNormal = perturbBodyNormalTSL(
      d,
      baseNormal,
      (p) => {
        const pw = p.add(warpVec.mul(0.014));
        const pr = vec3(pw.x.mul(0.8).sub(pw.y.mul(0.6)), pw.x.mul(0.6).add(pw.y.mul(0.8)), pw.z);
        return craterField3D(pw.add(vec3(-1.9, 3.2, 0.7)), 5.2)
          .mul(0.28)
          .add(craterField3D(pr.add(vec3(2.3, -1.7, 4.1)), 11.3).mul(0.26))
          .add(ridgedFbm3D(p.mul(8.0), 3).mul(0.26))
          .add(fbm3D(p.mul(22.0), 3).mul(0.2));
      },
      0.0032,
      0.0068,
    );
    const finalBodyNormal = normalize(mix(baseNormal, perturbedBodyNormal, bumpBlend));
    const normal = normalize(bodyToSceneMat3.mul(finalBodyNormal));

    // Rich photographic lunar regolith albedo: mottled bright highlands, layered dark basalt flows
    const highlandAlbedo = float(0.047)
      .add(macroFbm.sub(0.5).mul(0.019))
      .add(midFbm.sub(0.5).mul(0.014))
      .add(fineNoise.sub(0.5).mul(0.01))
      .add(ridges.sub(0.5).mul(0.011));
    const mareAlbedo = float(0.018)
      .add(macroFbm.sub(0.5).mul(0.009))
      .add(midFbm.sub(0.5).mul(0.007))
      .add(fineNoise.sub(0.5).mul(0.005));
    const rays = tslEjectaRays(d, midFbm, warpVec);
    // Subtle excavated bright rims/ejecta without painting dark artificial rings onto craters
    const craterAlbedoMod = float(1.0)
      .add(max(craterRelief, 0).mul(0.55))
      .add(craterRelief.mul(0.14));
    const albedo = clamp(
      mix(highlandAlbedo, mareAlbedo, mare).mul(craterAlbedoMod).add(rays.mul(0.02)),
      0.011,
      0.098,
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
