// Procedural Phobos & Deimos + analytical Earth & Moon sky points in Mars's sky (PROC-5).
// Their measured shapes (Willner et al., Thomas) are harmonic radius fields, so Stickney and every
// other large feature is the real one; craters and grooves below that are generated, with
// harvested Hapke scattering, Mars eclipse shadows, and distant point-source fallbacks.
import {
  AdditiveBlending,
  type BufferGeometry,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
  type UniformNode,
} from 'three/webgpu';
import {
  acos,
  asin,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  dot,
  exp,
  float,
  Fn,
  length,
  max,
  min,
  mix,
  normalize,
  normalLocal,
  positionGeometry,
  positionLocal,
  positionWorld,
  screenDPR,
  screenSize,
  sin,
  smoothstep,
  step,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import { craterLevels, type CraterLevel } from '../core/detail';
import { computeMarsMoonsAt } from '../core/ephemeris';
import { DEIMOS_RADIUS_KM, PHOBOS_RADIUS_KM } from '../core/fields/marsMoons';
import { HarmonicField, type EncodedField } from '../core/harmonics';
import type { MarsEpoch } from '../core/mars';
import {
  DEIMOS_LAW,
  earthMagnitudeV,
  PHOBOS_LAW,
  SUN_RADIUS_KM,
  sunlitFraction,
  type MoonLaw,
} from '../core/marsMoons';
import { j2000ToScene, type Mat3Rows, type Vec3 } from '../core/moon';
import { AU_KM, EXPOSURE, physicalStarExposure } from '../core/photometry';
import { fluxOfMagnitude, type StarField } from '../core/stars';
import { hapkeNode } from './hapkeNode';
import { createDisplacedBodyGeometry, packSurface } from './proceduralBody';
import { LEAST_FACING, pixelFootprint, relief, towardsViewer, weight } from './surfaceDetail';

const PSF_SIGMA_CSS = 0.7;
const QUAD_RADIUS_SIGMAS = 3;
const POINT_FROM_PX = 3;
const POINT_FULL_PX = 1;
const PHYSICAL_STAR_EXPOSURE_SR = physicalStarExposure(1);

/** The meshes: columns by rows. Phobos's measured shape is the finer. */
const PHOBOS_MESH = [160, 80] as const;
const DEIMOS_MESH = [96, 48] as const;

/** Measured radii (core/fields/marsMoons.ts) as a displaced sphere. */
function shapeGeometry(
  field: EncodedField,
  [columns, rows]: readonly [number, number],
  meanRadiusKm: number,
): BufferGeometry {
  const heightKm = HarmonicField.decode(field)
    .sampleGrid(columns, rows)
    .map((radius) => radius - meanRadiusKm);
  return createDisplacedBodyGeometry([meanRadiusKm, meanRadiusKm, meanRadiusKm], {
    columns,
    rows,
    heightKm,
    surface: packSurface(heightKm, heightKm, heightKm),
  }).geometry;
}

function bodyToScene(j2000ToBody: Mat3Rows, positionScene: Vec3): Matrix4 {
  const col = (k: 0 | 1 | 2): Vec3 =>
    j2000ToScene([j2000ToBody[k][0], j2000ToBody[k][1], j2000ToBody[k][2]]);
  const x = col(0);
  const y = col(1);
  const z = col(2);
  return new Matrix4().set(
    x[0], y[0], z[0], positionScene[0],
    x[1], y[1], z[1], positionScene[1],
    x[2], y[2], z[2], positionScene[2],
    0, 0, 0, 1,
  ); // prettier-ignore
}

export interface MarsShape {
  readonly radiiKm: Vec3;
  readonly poleScene: Vec3;
}

/** What sets one moon's surface apart from the other's. */
interface MoonLook {
  readonly meanRadiusKm: number;
  readonly craters: readonly CraterLevel[];
  readonly craterDensity: number;
  readonly roughSlope: number;
  readonly grooves: boolean;
}

function moonMaterial(
  law: MoonLaw,
  epoch: MarsEpoch,
  mars: MarsShape,
  sunScene: Vec3,
  tintRgb: Vec3,
  matrix: Matrix4,
  look: MoonLook,
): MeshBasicNodeMaterial {
  const toScene = uniform(new Matrix3().setFromMatrix4(matrix));
  const sun = uniform(new Vector3(...sunScene));
  const pole = uniform(new Vector3(...mars.poleScene));
  const tint = uniform(new Vector3(...tintRgb));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = EXPOSURE / (r * r);
  const [a, , c] = mars.radiiKm;
  const stretch = a / c - 1;
  const sunRadius = Math.asin(SUN_RADIUS_KM / epoch.sunDistanceKm);
  const p = law.parameters;
  const params = {
    w: float(p.w),
    b: float(p.b),
    c: float(p.c),
    bs0: float(p.bs0),
    hs: float(p.hs),
  };

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const view = normalize(cameraPosition.sub(positionWorld)).toVar();
    const shapeNormal = normalize(normalLocal).toVar();
    const footprint = pixelFootprint(
      look.meanRadiusKm,
      normalize(toScene.mul(shapeNormal)),
      view,
    ).toVar();
    const detail = relief({
      d,
      footprint,
      named: [],
      craters: look.craters,
      craterDensity: float(look.craterDensity),
      roughness: [9, 23, 57],
      roughSlope: float(look.roughSlope),
    });
    const slope = detail.slope.toVar();
    if (look.grooves) {
      // Phobos's grooves: near-parallel chains a few hundred metres wide, fading out towards the
      // trailing side, which has none.
      const across = vec3(0.34, 0.2, 0.92);
      // 64 radians a radius is 10 grooves, 20 slopes.
      const phase = dot(d, across).mul(64).add(detail.mottle.mul(1.6));
      const present = smoothstep(-0.5, 0.3, d.y)
        .oneMinus()
        .mul(smoothstep(0, 0.35, detail.mottle.add(0.2)));
      slope.addAssign(across.mul(sin(phase)).mul(present).mul(weight(20, footprint)).mul(0.14));
    }
    const normal = towardsViewer(toScene.mul(normalize(shapeNormal.sub(slope))), view).toVar();
    const albedoMod = detail.mottle.mul(0.12).add(1).add(detail.fresh.mul(0.12));
    const mu0 = dot(normal, sun);
    const mu = max(dot(normal, view), LEAST_FACING);
    const iOverF = hapkeNode(mu0, mu, dot(sun, view), params, law.thetaBarDeg, law.porosityK)
      .mul(step(1e-6, mu0))
      .mul(albedoMod);

    // Mars's eclipse shadow (branch-free disc-overlap lens)
    const q = positionWorld.add(pole.mul(dot(positionWorld, pole).mul(stretch)));
    const s = normalize(sun.add(pole.mul(dot(sun, pole).mul(stretch))));
    const qLength = length(q);
    const marsRadius = asin(min(float(a).div(qLength), 1));
    const separation = acos(clamp(dot(q, s).div(qLength).negate(), -1, 1));
    const sa = float(sunRadius);
    const distSep = max(separation, 1e-9);
    const alpha = acos(
      clamp(
        distSep
          .mul(distSep)
          .add(sa.mul(sa))
          .sub(marsRadius.mul(marsRadius))
          .div(distSep.mul(sa).mul(2)),
        -1,
        1,
      ),
    );
    const beta = acos(
      clamp(
        distSep
          .mul(distSep)
          .add(marsRadius.mul(marsRadius))
          .sub(sa.mul(sa))
          .div(distSep.mul(marsRadius).mul(2)),
        -1,
        1,
      ),
    );
    const lens = sa
      .mul(sa)
      .mul(alpha.sub(sin(alpha.mul(2)).div(2)))
      .add(marsRadius.mul(marsRadius).mul(beta.sub(sin(beta.mul(2)).div(2))))
      .div(sa.mul(sa).mul(Math.PI));
    const apart = step(sa.add(marsRadius), separation);
    const inside = step(separation, marsRadius.sub(sa));
    const hidden = mix(mix(clamp(lens, 0, 1), float(1), inside), float(0), apart);
    const value = iOverF.mul(scale).mul(float(1).sub(hidden));
    return vec4(tint.mul(value), 1);
  })();
  return material;
}

/** Distant point-source sprite for Phobos/Deimos when their drawn mesh shrinks below 3 px. */
function distantPointMesh(
  positionScene: Vec3,
  meanRadiusKm: number,
  geometricAlbedo: number,
  scale: number,
  starExposure: UniformNode<'float', number>,
): Mesh {
  const centre = uniform(new Vector3(...positionScene));
  const corner = varying(positionGeometry.xy, 'vMarsMoonPt');
  const integrated = varying(float(0), 'vMarsMoonFlux');
  const material = new MeshBasicNodeMaterial();
  const sigma = float(PSF_SIGMA_CSS).mul(screenDPR);
  const discSum = Math.PI * meanRadiusKm * meanRadiusKm * geometricAlbedo;

  material.vertexNode = Fn(() => {
    const toCamera = cameraPosition.sub(centre);
    const dist = length(toCamera);
    const heightCss = screenSize.y.div(screenDPR);
    const cotHalf = cameraProjectionMatrix.mul(vec4(0, 1, -1, 0)).y;
    const perPx = float(2).div(cotHalf.mul(heightCss));
    const acrossPx = float(2 * meanRadiusKm)
      .div(dist)
      .div(perPx);
    const weight = clamp(
      float(POINT_FROM_PX)
        .sub(acrossPx)
        .div(POINT_FROM_PX - POINT_FULL_PX),
      0,
      1,
    );
    const boost = starExposure.mul(perPx.mul(perPx)).div(PHYSICAL_STAR_EXPOSURE_SR);
    integrated.assign(
      weight.mul(scale).mul(boost).mul(discSum).div(dist.mul(dist)).div(perPx.mul(perPx)),
    );
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(centre, 1));
    const offset = positionGeometry.xy
      .mul(sigma.mul(QUAD_RADIUS_SIGMAS * 2))
      .div(screenSize)
      .mul(clip.w);
    return vec4(clip.xy.add(offset), clip.z, clip.w);
  })();

  const r2 = dot(corner, corner).mul(QUAD_RADIUS_SIGMAS * QUAD_RADIUS_SIGMAS);
  const peak = integrated.mul(1 / (2 * Math.PI * PSF_SIGMA_CSS * PSF_SIGMA_CSS));
  material.colorNode = vec4(vec3(peak.mul(exp(r2.mul(-0.5)))), 1);
  material.transparent = true;
  material.blending = AdditiveBlending;
  material.depthWrite = false;
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

export interface ProceduralMarsMoonsResult {
  readonly group: Group;
  readonly sky: StarField;
  readonly labelled: readonly { readonly name: string; readonly position: Vec3 }[];
  readonly at: ReturnType<typeof computeMarsMoonsAt>;
}

/** Create procedural Phobos, Deimos, and analytical Earth & Moon sky points for Mars. */
export function createProceduralMarsMoons(
  epoch: MarsEpoch,
  mars: MarsShape,
  starExposure: UniformNode<'float', number>,
): ProceduralMarsMoonsResult {
  const at = computeMarsMoonsAt(epoch.tdbSecondsPastJ2000);
  const group = new Group();
  group.name = 'neighbours';
  const sunJ2000 = epoch.sunDirectionJ2000;
  const sunScene = j2000ToScene(sunJ2000);
  const [a, , c] = mars.radiiKm;
  const r = epoch.sunDistanceKm / AU_KM;

  const specs = [
    {
      name: 'Phobos',
      meanR: 11.1,
      albedo: 0.071,
      field: PHOBOS_RADIUS_KM,
      mesh: PHOBOS_MESH,
      craterDensity: 0.75,
      roughSlope: 0.07,
      grooves: true,
      law: PHOBOS_LAW,
      posJ2000: at.phobosJ2000Km,
      rot: at.j2000ToPhobos,
      tint: [1.05, 0.96, 0.9] as Vec3,
    },
    {
      name: 'Deimos',
      meanR: 6.2,
      albedo: 0.068,
      field: DEIMOS_RADIUS_KM,
      mesh: DEIMOS_MESH,
      // Deimos's craters are half buried in regolith, so it looks far smoother.
      craterDensity: 0.25,
      roughSlope: 0.03,
      grooves: false,
      law: DEIMOS_LAW,
      posJ2000: at.deimosJ2000Km,
      rot: at.j2000ToDeimos,
      tint: [1.06, 0.97, 0.91] as Vec3,
    },
  ];

  for (const spec of specs) {
    const positionScene = j2000ToScene(spec.posJ2000);
    const matrix = bodyToScene(spec.rot, positionScene);
    const material = moonMaterial(spec.law, epoch, mars, sunScene, spec.tint, matrix, {
      meanRadiusKm: spec.meanR,
      // Bowls at every size: gravity is far too weak to flatten a floor.
      craters: craterLevels({
        radiusKm: spec.meanR,
        largestKm: 2.6,
        finestCellKm: 0.12,
        complexKm: 1000,
      }),
      craterDensity: spec.craterDensity,
      roughSlope: spec.roughSlope,
      grooves: spec.grooves,
    });
    const mesh = new Mesh(shapeGeometry(spec.field, spec.mesh, spec.meanR), material);
    mesh.name = spec.name;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(matrix);
    mesh.matrixWorldNeedsUpdate = true;
    group.add(mesh);

    const lit = sunlitFraction(
      positionScene,
      mars.poleScene,
      c / a,
      a,
      sunScene,
      epoch.sunDistanceKm,
    );
    group.add(
      distantPointMesh(
        positionScene,
        spec.meanR,
        spec.albedo,
        (EXPOSURE / (r * r)) * lit,
        starExposure,
      ),
    );
  }

  // Analytical Earth and Moon in Mars's sky
  const sunKm: Vec3 = [
    sunJ2000[0] * epoch.sunDistanceKm,
    sunJ2000[1] * epoch.sunDistanceKm,
    sunJ2000[2] * epoch.sunDistanceKm,
  ];
  const e = epoch.earthDirectionJ2000;
  const earthKm: Vec3 = [
    e[0] * epoch.earthDistanceKm,
    e[1] * epoch.earthDistanceKm,
    e[2] * epoch.earthDistanceKm,
  ];
  const o = at.moonOffsetJ2000Km;
  const moonKm: Vec3 = [earthKm[0] + o[0], earthKm[1] + o[1], earthKm[2] + o[2]];
  const len3 = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
  const minus = (u: Vec3, v: Vec3): Vec3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const angleDeg = (u: Vec3, v: Vec3): number =>
    (Math.acos(
      Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len3(u) * len3(v)))),
    ) *
      180) /
    Math.PI;

  const earthToSun = minus(sunKm, earthKm);
  const earthPhase = angleDeg(earthToSun, [-earthKm[0], -earthKm[1], -earthKm[2]]);
  const earthV = earthMagnitudeV(
    len3(earthToSun) / AU_KM,
    epoch.earthDistanceKm / AU_KM,
    earthPhase,
  );
  const moonToSun = minus(sunKm, moonKm);
  const moonPhase = angleDeg(moonToSun, [-moonKm[0], -moonKm[1], -moonKm[2]]);
  const moonV =
    5 * Math.log10((len3(moonToSun) / AU_KM) * (len3(moonKm) / AU_KM)) +
    0.28 +
    0.026 * moonPhase +
    0.00004 * moonPhase * moonPhase;

  const earthScene = j2000ToScene([
    earthKm[0] / epoch.earthDistanceKm,
    earthKm[1] / epoch.earthDistanceKm,
    earthKm[2] / epoch.earthDistanceKm,
  ]);
  const dMoon = len3(moonKm);
  const moonScene = j2000ToScene([moonKm[0] / dMoon, moonKm[1] / dMoon, moonKm[2] / dMoon]);

  const sky: StarField = {
    count: 2,
    directions: new Float32Array([...earthScene, ...moonScene]),
    flux: new Float32Array([fluxOfMagnitude(earthV), fluxOfMagnitude(moonV)]),
    colours: new Float32Array([0.85, 0.95, 1.15, 1, 1, 1]),
    vmag: new Float32Array([earthV, moonV]),
    hr: new Float32Array([0, 0]),
  };

  const FAR_LABEL_KM = 5e6;
  const labelled = [
    { name: 'Phobos', position: j2000ToScene(at.phobosJ2000Km) },
    { name: 'Deimos', position: j2000ToScene(at.deimosJ2000Km) },
    {
      name: 'Earth',
      position: [
        earthScene[0] * FAR_LABEL_KM,
        earthScene[1] * FAR_LABEL_KM,
        earthScene[2] * FAR_LABEL_KM,
      ] as Vec3,
    },
    {
      name: 'Moon',
      position: [
        moonScene[0] * FAR_LABEL_KM,
        moonScene[1] * FAR_LABEL_KM,
        moonScene[2] * FAR_LABEL_KM,
      ] as Vec3,
    },
  ] as const;

  return { group, sky, labelled, at };
}
