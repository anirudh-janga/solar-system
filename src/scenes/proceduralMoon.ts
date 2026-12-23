// The Moon: LOLA's shape and LRO WAC's albedo as harmonic fields evaluated per vertex
// (core/moonSurface.ts), named IAU craters and generated relief by camera height
// (surfaceDetail.ts), Sato et al. Hapke photometry, and earthshine. One draw call, no textures.
import { Matrix3, Mesh, MeshBasicNodeMaterial, Vector3, type UniformNode } from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  clamp,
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
  step,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { craterLevels } from '../core/detail';
import { HAPKE_ROUGHNESS_DEG } from '../core/hapke';
import { MOON_LANDMARKS } from '../core/landmarks';
import { j2000ToScene, type MoonEpoch, type Vec3 } from '../core/moon';
import { MARE_ALBEDO, MOON_TINT, moonGrid } from '../core/moonSurface';
import { AU_KM, EXPOSURE, SUNLIT_FADE } from '../core/photometry';
import { hapkeNode } from './hapkeNode';
import { bodyToSceneMatrix4, createDisplacedBodyGeometry, packSurface } from './proceduralBody';
import type { FloatNode } from './proceduralNoise';
import { rayBrightness, raySystems } from './rays';
import {
  indexCraters,
  LEAST_FACING,
  namedCraters,
  pixelFootprint,
  relief,
  towardsViewer,
} from './surfaceDetail';

/** Lunar craters turn from bowls into flat-floored ones at about 18 km (Pike 1977). */
const COMPLEX_KM = 18;

/** The most I/F earthlit ground returns per unit of earthlight: bright highland at full phase. */
const EARTHSHINE_PEAK = 0.35;
/** Half the first step of an 8-bit sRGB display, linear: anything dimmer rounds to black. */
const LEAST_VISIBLE = 0.5 / 255 / 12.92;

/** The albedo range over which mare gives way to highland. */
const SHORE = [0.022, 0.042] as const;

/** Young craters whose rays cross the disc: name, reach in crater radii, strength. */
const RAYS = [
  ['Tycho', 38, 1.5],
  ['Copernicus', 9, 0.75],
  ['Kepler', 17, 0.7],
  ['Aristarchus', 13, 0.8],
  ['Langrenus', 6, 0.4],
] as const;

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

export interface ProceduralMoonOptions {
  readonly epoch: MoonEpoch;
  readonly radiusKm: number;
  readonly shading: 'hapke' | 'lambert' | 'albedo';
  /** 1 for the labelled even lighting. */
  readonly evenLight: UniformNode<'float', number>;
  readonly earthshine: {
    readonly direction: Vec3;
    readonly factor: Vec3;
    readonly boost: UniformNode<'float', number>;
  };
}

/** Create the Moon's mesh (one draw call). */
export function createProceduralMoon(options: ProceduralMoonOptions): {
  readonly mesh: Mesh;
  readonly highestPointKm: number;
} {
  const { epoch, radiusKm, earthshine, evenLight } = options;
  const grid = moonGrid(256, 128);
  const { geometry, maxHeightKm } = createDisplacedBodyGeometry([radiusKm, radiusKm, radiusKm], {
    ...grid,
    surface: packSurface(grid.albedo, grid.heightKm, grid.heightKm),
  });

  const bodyMatrix = bodyToSceneMatrix4(epoch);
  const toScene = uniform(new Matrix3().setFromMatrix4(bodyMatrix));
  const sun = uniform(new Vector3(...j2000ToScene(epoch.sunDirectionJ2000)));
  const r = epoch.sunDistanceKm / AU_KM;
  const scale = uniform(EXPOSURE / (r * r));
  const earthDirection = uniform(new Vector3(...earthshine.direction));
  const earthFactor = uniform(new Vector3(...earthshine.factor));

  const named = namedCraters(MOON_LANDMARKS, radiusKm, COMPLEX_KM);
  indexCraters(geometry, grid, named);
  const levels = craterLevels({
    radiusKm,
    largestKm: 72,
    finestCellKm: 1.2,
    complexKm: COMPLEX_KM,
  });
  const rays = raySystems(MOON_LANDMARKS, radiusKm, RAYS);
  const hapkeNodes = {
    w: float(MOON_HAPKE.w),
    b: float(MOON_HAPKE.b),
    c: float(MOON_HAPKE.c),
    bs0: float(MOON_HAPKE.bs0),
    hs: float(MOON_HAPKE.hs),
  };

  // No surface reflects more than its whole share: albedo over the standard, times a full-phase surge.
  const brightestEarthshine = earthshine.boost
    .mul(scale)
    .mul(Math.max(...earthshine.factor) * EARTHSHINE_PEAK);

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('moonDir');
    const shapeNormal = normalize(normalLocal).toVar('moonShapeNormal');
    const view = normalize(cameraPosition.sub(positionWorld)).toVar('moonView');
    const measured = attribute<'vec3'>('surface', 'vec3').x.toVar('moonMeasured');
    const mare = smoothstep(MARE_ALBEDO[0], MARE_ALBEDO[1], measured).oneMinus().toVar('moonMare');

    // The sphere itself hides the Sun from slopes past the terminator.
    const risen = smoothstep(-0.04, 0.03, dot(normalize(positionWorld), sun)).toVar('moonRisen');
    const colour = vec3(0).toVar('moonColour');

    // The night side needs no relief while its earthshine is too dim to change a pixel.
    const seen =
      options.shading === 'hapke'
        ? risen
            .greaterThan(0)
            .or(evenLight.greaterThan(0))
            .or(brightestEarthshine.greaterThan(LEAST_VISIBLE))
        : float(1).greaterThan(0);
    If(seen, () => {
      const footprint = pixelFootprint(radiusKm, normalize(toScene.mul(shapeNormal)), view).toVar();
      const detail = relief({
        d,
        footprint,
        named,
        craters: levels,
        // Highlands are saturated with craters; the maria have been resurfaced.
        craterDensity: mix(0.85, 0.2, mare).toVar(),
        roughness: [19, 47, 109, 260, 610],
        roughSlope: mix(0.1, 0.03, mare).toVar(),
      });
      const normal = towardsViewer(
        toScene.mul(normalize(shapeNormal.sub(detail.slope))),
        view,
      ).toVar();

      // The measured map blurs mare shores over a few degrees. Steepen it there, along a ragged line.
      const across = clamp(
        measured
          .add(detail.mottle.mul(0.0035))
          .sub(SHORE[0])
          .div(SHORE[1] - SHORE[0]),
        0,
        1,
      ).toVar();
      const shore = smoothstep(0, 1, across)
        .sub(across)
        .mul((SHORE[1] - SHORE[0]) * 1.6);

      const albedo = max(
        measured
          .add(shore)
          .mul(detail.mottle.mul(0.2).add(1))
          .add(rayBrightness(d, footprint, rays).mul(0.015))
          .add(detail.fresh.mul(0.012)),
        0.012,
      );
      const ratio = albedo.div(MOON_HAPKE.standard).toVar('moonRatio');

      const mu = max(dot(normal, view), LEAST_FACING).toVar('moonMu');
      const lit = (cosLight: FloatNode, cosG: FloatNode): FloatNode =>
        ratio
          .mul(hapkeNode(cosLight, mu, cosG, hapkeNodes, HAPKE_ROUGHNESS_DEG))
          .mul(step(1e-6, cosLight));

      const tint = vec3(...MOON_TINT);
      if (options.shading !== 'hapke') {
        const flat = ratio.mul(
          hapkeNode(float(1), float(1), float(1), hapkeNodes, HAPKE_ROUGHNESS_DEG),
        );
        const shade = options.shading === 'albedo' ? float(1) : max(dot(normal, sun), 0);
        colour.assign(tint.mul(flat.mul(shade).mul(scale)));
        return;
      }

      // Each light costs one Hapke evaluation, so each runs only where it can show: even lighting
      // when switched on, sunlight where the Sun is up, earthshine where sunlight does not drown it.
      const radiance = float(0).toVar('moonRadiance');
      If(evenLight.greaterThan(0), () => {
        radiance.assign(lit(mu, float(1)));
      }).Else(() => {
        const mu0 = dot(normal, sun).toVar();
        If(mu0.greaterThan(0).and(risen.greaterThan(0)), () => {
          radiance.assign(lit(mu0, dot(sun, view)).mul(risen));
        });
      });
      const sunlight = radiance.mul(scale).toVar('moonSunlight');
      const value = vec3(sunlight).toVar('moonValue');
      If(sunlight.lessThan(SUNLIT_FADE), () => {
        const fromEarth = lit(dot(normal, earthDirection), dot(earthDirection, view));
        const boost = mix(earthshine.boost, 1, smoothstep(0, SUNLIT_FADE, sunlight));
        value.addAssign(earthFactor.mul(fromEarth).mul(scale).mul(boost));
      });
      colour.assign(clamp(value, 0, 64).mul(tint));
    });
    return vec4(colour, 1);
  })();

  const mesh = new Mesh(geometry, material);
  mesh.name = 'moon';
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(bodyMatrix);
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, highestPointKm: Math.max(0, maxHeightKm) };
}
