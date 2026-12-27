// Procedural Moon (PROC-4): 3D displaced lunar terrain with real-coordinate maria basins,
// multi-scale procedural Voronoi craters, bright fresh ray systems, micro-regolith normal
// perturbation, Sato et al. Hapke photometry, and physical/boosted earthshine.
// Single draw call, branch-free TSL, smooth 60–120 fps on Apple Silicon iPhones/iPads.
import { Matrix3, Mesh, MeshBasicNodeMaterial, Vector3, type UniformNode } from 'three/webgpu';
import {
  If,
  clamp,
  dot,
  length,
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
import type { MoonEpoch } from '../core/api/bodies';
import { j2000ToScene, type Vec3 } from '../core/api/geometry';
import {
  MOON_NAMED_CRATERS,
  MOON_RAY_CRATERS,
  moonNamedCraterHeightKm,
} from '../core/api/moonCraters';
import {
  angularDistanceRad,
  dirFromLonLatDeg,
  fbm3Cpu,
  ridgedFbm3Cpu,
  smoothstepCpu,
} from '../core/api/noise';
import { AU_KM, EXPOSURE, HAPKE_ROUGHNESS_DEG, SUNLIT_FADE } from '../core/api/photometry';
import { hapkeNode } from './hapkeNode';
import { lunarRelief } from './lunarRelief';
import { bodyToSceneMatrix4 } from './proceduralBody';
import { createMoonTerrainGeometry } from './moonTerrainGeometry';
import { fbm3D, hash33, ridgedFbm3D, type FloatNode, type Vec3Node } from './proceduralNoise';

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

/** CPU lunar elevation in km above the 1737.4 km reference sphere (for 3D vertex displacement). */
export function moonHeightKm(dx: number, dy: number, dz: number): number {
  // Organic domain warp for basin boundaries
  const warp = fbm3Cpu(dx * 2.4 + 3.1, dy * 2.4 - 1.7, dz * 2.4 + 4.3, 4);

  // Nearside maria basins (smooth, lower basalt plains)
  let mareMask = 0;
  let basinDepth = 0;
  let mountainArc = 0;
  for (const m of MARIA_VECS) {
    const ang = angularDistanceRad(dx, dy, dz, m.dir[0], m.dir[1], m.dir[2]);
    const warpedAng = ang + warp * 0.075;
    const w = 1 - smoothstepCpu(m.rad * 0.65, m.rad * 1.15, warpedAng);
    if (w > mareMask) mareMask = w;
    basinDepth = Math.max(basinDepth, w * m.depth);
    const rimDistance = Math.abs(warpedAng - m.rad * 1.06);
    mountainArc = Math.max(mountainArc, 1 - smoothstepCpu(0, 0.038, rimDistance));
  }

  // Far-side South Pole–Aitken basin
  const spaAng = angularDistanceRad(dx, dy, dz, SPA_DIR[0], SPA_DIR[1], SPA_DIR[2]);
  const spaMask = 1 - smoothstepCpu(0.32, 0.68, spaAng + warp * 0.08);

  // Highland crust topography + Apennine/basin-rim mountain ridges
  const highland = fbm3Cpu(dx * 3.5, dy * 3.5, dz * 3.5, 5) * 3.2;
  const ridges = (ridgedFbm3Cpu(dx * 6.5, dy * 6.5, dz * 6.5, 4) - 0.45) * 2.4;
  // Maria are much smoother than rugged highlands
  const terrain = (highland + ridges) * (1 - mareMask * 0.78);

  const craterH = moonNamedCraterHeightKm(dx, dy, dz);

  const mountains =
    mountainArc * (1 - mareMask) * ridgedFbm3Cpu(dx * 38, dy * 38, dz * 38, 3) * 3.8;
  return 1.2 + terrain + mountains - basinDepth - spaMask * 5.2 + craterH;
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

/** Per-crater visual tuning so Tycho, Copernicus, Kepler, and Aristarchus each match LRO/Earth imagery. */
interface RayCraterStyle {
  readonly floorBright: number;
  readonly blanketScale: number;
  readonly blanketStrength: number;
  readonly reachMin: number;
  readonly reachMax: number;
  readonly plumeStrength: number;
  readonly fiberWeight: number;
}

const DEFAULT_RAY_STYLE: RayCraterStyle = {
  floorBright: 0.72,
  blanketScale: 3.8,
  blanketStrength: 0.76,
  reachMin: 5.0,
  reachMax: 15.0,
  plumeStrength: 0.85,
  fiberWeight: 0.55,
};

const RAY_CRATER_STYLES: Readonly<Record<string, RayCraterStyle>> = {
  Tycho: {
    floorBright: 0.78,
    blanketScale: 4.8,
    blanketStrength: 0.84,
    reachMin: 9.0,
    reachMax: 26.0,
    plumeStrength: 0.96,
    fiberWeight: 0.62,
  },
  Copernicus: {
    floorBright: 0.78,
    blanketScale: 5.2,
    blanketStrength: 0.82,
    reachMin: 5.5,
    reachMax: 15.5,
    plumeStrength: 0.88,
    fiberWeight: 0.65,
  },
  Kepler: {
    floorBright: 0.74,
    blanketScale: 5.5,
    blanketStrength: 0.74,
    reachMin: 4.2,
    reachMax: 10.5,
    plumeStrength: 0.68,
    fiberWeight: 0.45,
  },
  Aristarchus: {
    floorBright: 0.96,
    blanketScale: 3.4,
    blanketStrength: 0.9,
    reachMin: 2.8,
    reachMax: 6.2,
    plumeStrength: 0.56,
    fiberWeight: 0.45,
  },
};

/**
 * Single-cell branch-free 3D bright fresh micro-crater field (zero loop, 1 hash33/band).
 * Projects each cell's jittered centre onto the unit sphere so impacts sit cleanly on the
 * lunar surface, producing the scattered pinpoint bright specks visible across both
 * highlands and maria on the real full Moon.
 */
function tslFreshMicroCraters(d: Vec3Node): FloatNode {
  const band = (scale: number, seed: Vec3Node, densityThreshold: number): FloatNode => {
    const p = d.mul(scale).add(seed);
    const cell = p.floor();
    const jitter = hash33(cell);
    const props = hash33(cell.add(vec3(19.3, 7.1, 31.7)));
    const present = step(densityThreshold, props.x);
    const spotDir = normalize(cell.add(jitter.mul(0.56).add(0.22)).sub(seed));
    const rad = mix(float(0.055), float(0.17), props.y.mul(props.y));
    const dist = length(d.sub(spotDir)).mul(scale);
    const core = float(1).sub(smoothstep(rad.mul(0.22), rad, dist));
    const halo = float(1)
      .sub(smoothstep(rad.mul(0.45), rad.mul(2.1), dist))
      .mul(0.32);
    return present.mul(max(core, halo)).mul(props.z.mul(0.65).add(0.35));
  };

  const medium = band(58, vec3(3.1, -5.7, 2.4), 0.8);
  const fine = band(145, vec3(-7.4, 4.2, -9.1), 0.74);
  return clamp(medium.mul(0.85).add(fine.mul(0.75)), 0, 1);
}

/** TSL organic mare mask in [0, 1] with jagged fractured coastlines & basalt bays. */
function tslMareMask(d: Vec3Node, warpCoarse: FloatNode, warpFine: FloatNode): FloatNode {
  let mask: FloatNode = float(0);
  const edgeNoise = warpCoarse
    .mul(0.28)
    .add(warpFine.mul(0.17))
    .add(fbm3D(d.mul(37), 3).sub(0.5).mul(0.115));
  for (const m of MARIA_VECS) {
    const centre = vec3(m.dir[0], m.dir[1], m.dir[2]);
    const cosAng = dot(d, centre);
    const cosInner = Math.cos(m.rad * 0.76);
    const cosOuter = Math.cos(m.rad * 1.12);
    // Scale angular coast displacement into cosine space at each shoreline.
    const w = smoothstep(cosOuter, cosInner, cosAng.add(edgeNoise.mul(Math.sin(m.rad))));
    mask = max(mask, w);
  }
  // Break up uniform mare interiors with highland islands, shelves & lava-flow shorelines
  const islandBreak = smoothstep(0.62, 0.84, warpFine.add(0.5));
  const shelfBreak = smoothstep(0.58, 0.82, warpCoarse.add(0.5));
  return clamp(mask.mul(float(1).sub(islandBreak.mul(0.45)).sub(shelfBreak.mul(0.16))), 0, 1);
}

/**
 * TSL ballistic lunar ejecta blankets and straight, fibrous, chalky ray systems.
 * Rays follow great-circle trajectories (unwarped azimuth) with three layered angular
 * scales (misty halo, dense fine brush-stroke filaments, and long sweeping primary rays),
 * modulated by multi-scale 3D regolith dust and secondary-crater speckle.
 */
function tslEjectaRays(d: Vec3Node, midFbm: FloatNode, fineNoise: FloatNode): FloatNode {
  const fineSpeckle = fbm3D(d.mul(52.0).add(vec3(2.3, -4.1, 1.7)), 2);
  const dustBreakup = smoothstep(
    0.34,
    0.66,
    midFbm.mul(0.32).add(fineNoise.mul(0.38)).add(fineSpeckle.mul(0.3)),
  );
  // Variables, because the branches below share them.
  const broadMottle = mix(float(0.34), float(1.0), dustBreakup).toVar();
  const fiberMottle = mix(float(0.18), float(1.0), dustBreakup).toVar();
  const blanketWarp = midFbm.sub(0.5).mul(0.65).add(fineNoise.sub(0.5).mul(0.5)).add(1.0);
  const surfaceGrain = fineSpeckle.mul(0.36).add(0.8);

  let rays: FloatNode = float(0);
  for (const c of MOON_RAY_CRATERS) {
    const style = RAY_CRATER_STYLES[c.name] ?? DEFAULT_RAY_STYLE;
    const centre = vec3(c.dir[0], c.dir[1], c.dir[2]);
    const cosAng = dot(d, centre);
    const chord = length(d.sub(centre)).toVar();
    const r = c.angularRadiusRad;

    // Bright textured excavated interior for fresh ray craters (subtle rim highlight
    // without a dark bullseye hole).
    const floorBright = float(1)
      .sub(smoothstep(r * 0.78, r * 1.12, chord))
      .mul(style.floorBright)
      .mul(surfaceGrain);

    // Wide, misty, irregular proximal ejecta apron around the rim.
    const blanketDist = chord.mul(blanketWarp);
    const blanket = float(1)
      .sub(smoothstep(r * 0.8, r * style.blanketScale, blanketDist))
      .mul(smoothstep(r * 0.4, r * 1.0, chord))
      .mul(style.blanketStrength)
      .mul(surfaceGrain);
    const proximal = max(floorBright, blanket);

    // Rays end at their longest reach and start outside the rim. Most of the Moon lies beyond
    // every ray system, and each one costs six octaves of noise, so skip those that add nothing.
    // Nothing in here takes a derivative.
    const plume = float(0).toVar();
    const farthest = c.rayAngularRadiusRad * Math.max(style.reachMin, style.reachMax);
    If(chord.greaterThan(r * 0.92).and(chord.lessThan(farthest)), () => {
      // Pure great-circle azimuth: ballistic ejecta travels straight, never snaking.
      const tangent = normalize(d.sub(centre.mul(cosAng)).add(vec3(1e-5, 1e-5, 1e-5)));
      const seed = centre.mul(7.3);

      // Broad asymmetrical fan envelope + long sweeping primary rays.
      const fanNoise = fbm3D(tangent.mul(2.3).add(seed), 2);
      const fanEnvelope = smoothstep(0.38, 0.62, fanNoise);
      const majorRayNoise = fbm3D(tangent.mul(4.6).add(centre.mul(-9.7)), 2);
      const majorRays = smoothstep(0.48, 0.66, majorRayNoise);
      const reachFactor = max(fanEnvelope, majorRays);
      const maxReach = float(c.rayAngularRadiusRad).mul(
        mix(float(style.reachMin), float(style.reachMax), reachFactor),
      );

      // Keep radial streaks outside the rim (no preferred azimuth on the floor),
      // ramping seamlessly out of the continuous blanket with ballistic decay.
      const outsideRim = smoothstep(r * 0.92, r * 1.7, chord);
      const t = clamp(chord.sub(r).div(max(maxReach.sub(r), 1e-4)), 0, 1);
      const radialDecay = float(1).sub(t);
      const radial = outsideRim.mul(radialDecay).mul(radialDecay.sqrt());

      // Dense high-frequency fibrous brush-stroke filaments (dozens of fine overlapping
      // chalky threads like real Copernicus and Tycho, not a few wide beams).
      const fibers = smoothstep(0.42, 0.67, fbm3D(tangent.mul(14.5).add(centre.mul(13.1)), 2))
        .mul(fanEnvelope.mul(0.65).add(0.35))
        .mul(fiberMottle);
      const broadPlume = max(smoothstep(0.4, 0.66, fanNoise).mul(0.55), majorRays.mul(0.85)).mul(
        broadMottle,
      );

      plume.assign(
        broadPlume
          .mul(1 - style.fiberWeight)
          .add(fibers.mul(style.fiberWeight))
          .mul(radial)
          .mul(style.plumeStrength),
      );
    });

    // Soft screen-blend so rays emerge seamlessly from the continuous blanket
    // and overlapping systems (e.g. Kepler & Copernicus) blend like real dust.
    const craterEjecta = proximal.add(plume).sub(proximal.mul(plume));
    rays = rays.add(craterEjecta).sub(rays.mul(craterEjecta));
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
  const { geometry, maxHeightKm } = createMoonTerrainGeometry(radiusKm, moonHeightKm);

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
    let mare = tslMareMask(d, macroFbm.sub(0.5), midFbm.sub(0.5));
    // Suppress unrelated large impacts inside the catalogued structures.
    // Preserve the finest bands so crater floors still carry small impacts.
    let interior: FloatNode = float(0);
    let floor: FloatNode = float(0);
    for (const c of MOON_NAMED_CRATERS) {
      const cosAngle = dot(d, vec3(...c.dir));
      const radius = c.angularRadiusRad;
      const floorWeight = smoothstep(Math.cos(radius * 0.98), Math.cos(radius * 0.68), cosAngle);
      floor = max(floor, floorWeight);
      interior = max(
        interior,
        smoothstep(Math.cos(radius * 1.45), Math.cos(radius * 0.95), cosAngle),
      );
      if (c.name === 'Plato' || c.name === 'Archimedes' || c.name === 'Tsiolkovskiy') {
        mare = max(mare, floorWeight);
      }
    }

    const {
      normal: local,
      relief: craterRelief,
      dust,
    } = lunarRelief(d, baseNormal, mare, radiusKm, interior);
    const view = normalize(cameraPosition.sub(positionWorld));
    const slope = normalize(bodyToSceneMat3.mul(local));
    // At grazing angles a bump can turn its normal away from the viewer.
    // The displaced mesh already handles visibility; keep its visible side lit.
    const normal = normalize(slope.add(view.mul(max(float(0.045).sub(dot(slope, view)), 0))));

    // Rich photographic lunar regolith albedo: mottled bright highlands, layered dark basalt flows
    const regolithGrain = fbm3D(d.mul(82.0), 2).sub(0.5);
    const highlandAlbedo = float(0.047)
      .add(macroFbm.sub(0.5).mul(0.02))
      .add(midFbm.sub(0.5).mul(0.016))
      .add(fineNoise.sub(0.5).mul(0.014))
      .add(regolithGrain.mul(0.014))
      .add(ridges.sub(0.5).mul(0.012));
    const mareAlbedo = float(0.0175)
      .add(macroFbm.sub(0.5).mul(0.011))
      .add(midFbm.sub(0.5).mul(0.009))
      .add(fineNoise.sub(0.5).mul(0.007))
      .add(regolithGrain.mul(0.007));
    const rays = tslEjectaRays(d, midFbm, fineNoise);
    const microCraters = tslFreshMicroCraters(d);
    const microBright = microCraters.mul(mix(float(0.026), float(0.016), mare));
    // Excavated wall material remains visible at opposition when shadows vanish.
    // Break up the apron with the same small-scale rock field as the surface.
    const wall = interior.sub(floor).mul(clamp(dust.mul(2.2).add(0.6), 0.1, 1));
    // Subtle excavated bright rims/ejecta without painting chalk O-rings onto craters
    const craterAlbedoMod = float(1.0)
      .add(max(craterRelief, 0).mul(0.45))
      .add(craterRelief.mul(0.24))
      .add(wall.mul(0.26))
      .sub(floor.mul(0.06))
      .add(dust.mul(0.32));
    const albedo = clamp(
      mix(highlandAlbedo, mareAlbedo, mare)
        .mul(craterAlbedoMod)
        .add(rays.mul(0.036))
        .add(microBright),
      0.011,
      0.105,
    );

    // Realistic yet visually crisp lunar mineral hues (LRO WAC 643/566/415 nm character)
    const highlandTint = vec3(1.03, 1.0, 0.94);
    const mareBlueTi = vec3(0.86, 0.9, 0.98);
    const mareWarmFe = vec3(0.98, 0.93, 0.87);
    const mareTint = mix(mareBlueTi, mareWarmFe, smoothstep(0.35, 0.68, macroFbm));
    const tint = mix(mix(highlandTint, mareTint, mare), vec3(1.05, 1.04, 1.02), rays.mul(0.7));

    // Hapke scattering (Sato et al. 2014 median law)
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
      // Approximate the angle subtended by the sunward rim of a bowl.
      // A wall facing the Sun sees a lower horizon than the opposite wall.
      const depression = clamp(craterRelief.negate(), 0, 0.48);
      const elevation = dot(sphereNormal, sun);
      const rim = depression.mul(0.56).add(elevation.sub(mu0).mul(0.4));
      const shadow = smoothstep(0, 0.09, depression).mul(
        smoothstep(-0.035, 0.035, rim.sub(elevation)),
      );
      const sunlit = lit(mu0, dot(sun, view)).mul(horizonFade).mul(float(1).sub(shadow));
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
