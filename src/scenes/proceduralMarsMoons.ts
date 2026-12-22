// Procedural Phobos & Deimos + analytical Earth & Moon sky points in Mars's sky (PROC-5).
// Replaces static .bin.gz moon shapes and monthly binary tables with 3D displaced triaxial
// ellipsoids (Stickney crater + grooves on Phobos, smooth cratered regolith on Deimos),
// harvested Hapke scattering, Mars eclipse shadows, and distant point-source fallbacks.
import {
  AdditiveBlending,
  Group,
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
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  screenDPR,
  screenSize,
  sin,
  step,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import { computeMarsMoonsAt, DEIMOS_RADII_KM, PHOBOS_RADII_KM } from '../core/ephemeris';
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
import {
  angularDistanceRad,
  craterProfileCpu,
  dirFromLonLatDeg,
  fbm3Cpu,
} from '../core/proceduralNoiseCpu';
import { fluxOfMagnitude, type StarField } from '../core/stars';
import { hapkeNode } from './hapkeNode';
import { createDisplacedBodyGeometry } from './proceduralBody';
import { craterField3D, fbm3D } from './proceduralNoise';

const PSF_SIGMA_CSS = 0.7;
const QUAD_RADIUS_SIGMAS = 3;
const POINT_FROM_PX = 3;
const POINT_FULL_PX = 1;
const PHYSICAL_STAR_EXPOSURE_SR = physicalStarExposure(1);

/** Stickney crater on Phobos (~49°W, 1°N, ~9 km diameter on an 11 km body). */
const STICKNEY_DIR = dirFromLonLatDeg(-49, 1);

function phobosHeightKm(dx: number, dy: number, dz: number): number {
  const lumpy = fbm3Cpu(dx * 2.2 + 1.1, dy * 2.2 - 2.3, dz * 2.2 + 0.7, 4) * 1.15;
  // Stickney mega-crater
  const stickneyAng = angularDistanceRad(
    dx,
    dy,
    dz,
    STICKNEY_DIR[0],
    STICKNEY_DIR[1],
    STICKNEY_DIR[2],
  );
  const stickney = craterProfileCpu(stickneyAng / 0.52, false) * 2.1;
  // Subtle linear surface grooves radiating from Stickney
  const grooves = Math.sin(dy * 24 + dz * 14) * 0.14;
  return lumpy + stickney + grooves;
}

function deimosHeightKm(dx: number, dy: number, dz: number): number {
  const lumpy = fbm3Cpu(dx * 2.0 - 3.1, dy * 2.0 + 1.7, dz * 2.0 - 0.9, 4) * 0.75;
  // Smooth dust-mantled craters (Voltaire & Swift)
  const c1 = angularDistanceRad(dx, dy, dz, 0.85, 0.35, 0.38);
  const c2 = angularDistanceRad(dx, dy, dz, -0.7, -0.5, 0.5);
  return (
    lumpy + craterProfileCpu(c1 / 0.36, false) * 0.45 + craterProfileCpu(c2 / 0.28, false) * 0.35
  );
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

function moonMaterial(
  law: MoonLaw,
  epoch: MarsEpoch,
  mars: MarsShape,
  sunScene: Vec3,
  tintRgb: Vec3,
): MeshBasicNodeMaterial {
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
    const d = normalize(positionLocal);
    const regolith = fbm3D(d.mul(10.0), 3);
    const microCrater = craterField3D(d, 7.5);
    const albedoMod = clamp(
      float(0.88).add(regolith.mul(0.24)).add(microCrater.mul(0.18)),
      0.55,
      1.3,
    );

    const normal = normalize(normalWorld);
    const view = normalize(cameraPosition.sub(positionWorld));
    const mu0 = dot(normal, sun);
    const mu = dot(normal, view);
    const iOverF = hapkeNode(mu0, mu, dot(sun, view), params, law.thetaBarDeg, law.porosityK)
      .mul(step(1e-6, mu0))
      .mul(step(1e-6, mu))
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
      radii: PHOBOS_RADII_KM,
      meanR: 11.1,
      albedo: 0.071,
      segs: [64, 32] as const,
      heightFn: phobosHeightKm,
      law: PHOBOS_LAW,
      posJ2000: at.phobosJ2000Km,
      rot: at.j2000ToPhobos,
      tint: [1.05, 0.96, 0.9] as Vec3,
    },
    {
      name: 'Deimos',
      radii: DEIMOS_RADII_KM,
      meanR: 6.2,
      albedo: 0.068,
      segs: [48, 24] as const,
      heightFn: deimosHeightKm,
      law: DEIMOS_LAW,
      posJ2000: at.deimosJ2000Km,
      rot: at.j2000ToDeimos,
      tint: [1.06, 0.97, 0.91] as Vec3,
    },
  ];

  for (const spec of specs) {
    const positionScene = j2000ToScene(spec.posJ2000);
    const matrix = bodyToScene(spec.rot, positionScene);
    const { geometry } = createDisplacedBodyGeometry(
      spec.radii,
      spec.segs[0],
      spec.segs[1],
      spec.heightFn,
    );
    const mesh = new Mesh(geometry, moonMaterial(spec.law, epoch, mars, sunScene, spec.tint));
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
