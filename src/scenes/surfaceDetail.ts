// Relief finer than a world's measured map, by camera height (core/detail.ts): named craters at
// their IAU places and sizes, then random craters and rough ground, each scale drawn only while it
// covers several pixels. Slopes add up; one normal comes out.
import {
  BufferAttribute,
  InterpolationSamplingMode,
  InterpolationSamplingType,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  dot,
  float,
  If,
  int,
  length,
  max,
  normalize,
  positionWorld,
  screenSize,
  smoothstep,
  sqrt,
  uniformArray,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import { craterDepth, DETAIL_FADE, type CraterLevel } from '../core/detail';
import type { LandmarkRecord } from '../core/landmarks';
import { NEARBY_SLOTS, nearbyCraters } from '../core/nearbyCraters';
import { dirFromLonLatDeg } from '../core/lonLat';
import {
  CRATER_REACH,
  craterAt,
  craters,
  gradientNoise,
  type FloatNode,
  type Vec3Node,
} from './proceduralNoise';

/**
 * The ground one pixel covers, in world radii. Seen at a slant a pixel covers more along the view than
 * across it; the geometric mean of the two keeps detail towards the limb without shimmer.
 */
export function pixelFootprint(radiusKm: number, normal: Vec3Node, view: Vec3Node): FloatNode {
  const perRadian = cameraProjectionMatrix
    .mul(vec4(0, 1, 0, 0))
    .y.mul(screenSize.y)
    .mul(0.5);
  const slant = sqrt(max(dot(normal, view), 0.06));
  return length(cameraPosition.sub(positionWorld)).div(perRadian.mul(slant).mul(radiusKm));
}

/**
 * core/detail.ts detailWeight: 1 while features of this many cells per radius cover several pixels,
 * falling to 0 before they alias.
 */
export function weight(frequency: number | FloatNode, footprint: FloatNode): FloatNode {
  return smoothstep(DETAIL_FADE[0], DETAIL_FADE[1], footprint.mul(frequency)).oneMinus();
}

/**
 * Real ground is steeper over short distances than long ones: slopes grow as a power of frequency.
 * `roughSlope` is the slope at the reference frequency, cells per radius.
 */
const ROUGH_REFERENCE = 300;
const ROUGH_GROWTH = 0.45;

/** A crater's rim and wall take up about half its radius: the scale at which it starts to alias. */
const RIM_CELLS = 0.6;

/** How far noise pushes crater outlines out of round, as a share of the noise's own scale. */
const OUT_OF_ROUND = 0.075;

/**
 * The least cosine a visible facet may present to the viewer. Relief here tilts normals without moving
 * the surface, so some visible points get normals that face away; a real slope like that would be hidden
 * behind its own crest, whose near side is what shows.
 */
export const LEAST_FACING = 0.04;

/** `normal`, a unit vector, bent just far enough towards the viewer to face them by `LEAST_FACING`. */
export function towardsViewer(normal: Vec3Node, view: Vec3Node): Vec3Node {
  return normalize(normal.add(view.mul(max(float(LEAST_FACING).sub(dot(normal, view)), 0))));
}

export interface NamedCrater {
  readonly centre: Vector4;
  readonly shape: Vector3;
}

/** The catalogue's craters the measured shape is too coarse to show in full. */
export function namedCraters(
  landmarks: readonly LandmarkRecord[],
  radiusKm: number,
  complexKm: number,
): readonly NamedCrater[] {
  return landmarks
    .filter((l) => l.kind === 'crater' && l.diameterKm > 15 && l.diameterKm < 330)
    .map((l) => {
      // Above about 100 km the measured shape carries more and more of the crater itself.
      const measured = Math.min(1, Math.max(0, (l.diameterKm - 90) / 240));
      const depth = craterDepth(l.diameterKm, complexKm) * (1 - 0.75 * measured);
      return {
        centre: new Vector4(...dirFromLonLatDeg(l.lonDeg, l.latDeg), l.diameterKm / 2 / radiusKm),
        shape: new Vector3(depth, l.diameterKm > complexKm ? 1 : 0, 0),
      };
    });
}

/** Tell every triangle which named craters touch it. `relief` needs this where there are any. */
export function indexCraters(
  geometry: BufferGeometry,
  grid: { readonly columns: number; readonly rows: number },
  named: readonly NamedCrater[],
): void {
  const placed = named.map(({ centre }) => ({
    centre: [centre.x, centre.y, centre.z] as const,
    // Noise pushes outlines out of round by a little more.
    reach: centre.w * CRATER_REACH * 1.05 + 0.002,
  }));
  const nearby = nearbyCraters(grid.columns, grid.rows, placed);
  geometry.setAttribute('nearby', new BufferAttribute(nearby, NEARBY_SLOTS));
}

export interface ReliefOptions {
  /** Unit body-fixed direction. */
  readonly d: Vec3Node;
  readonly footprint: FloatNode;
  readonly named: readonly NamedCrater[];
  readonly craters: readonly CraterLevel[];
  /** Share of cells that hold a crater, 0 to 1. */
  readonly craterDensity: FloatNode;
  /** Rough ground between craters: noise frequencies, coarsest first. */
  readonly roughness: readonly number[];
  /** RMS-like slope of each roughness level. */
  readonly roughSlope: FloatNode;
}

export interface Relief {
  /** Sum of slopes, body-fixed: subtract from the unit normal and normalise. */
  readonly slope: Vec3Node;
  /** Fresh, bright ground around young craters, 0 upwards. */
  readonly fresh: FloatNode;
  /** Mottling from the roughness levels, about −1 to 1. */
  readonly mottle: FloatNode;
}

/** Call inside a material's `Fn`: it adds branches and variables to the current function. */
export function relief(options: ReliefOptions): Relief {
  const { d, footprint } = options;
  const slope = vec3(0).toVar();
  const fresh = float(0).toVar();
  const mottle = float(0).toVar();
  // Random craters do not cut through the named ones.
  const undisturbed = float(1).toVar();

  // Roughness first: its slope also nudges crater outlines out of round, at no extra cost.
  const nudges: Vec3Node[] = [];
  options.roughness.forEach((frequency, i) => {
    const shown = weight(frequency * 0.6, footprint).toVar();
    const nudge = vec3(0).toVar();
    nudges.push(nudge);
    If(shown.greaterThan(0.002), () => {
      const n = gradientNoise(d.mul(frequency).add(vec3(3.1 * i, -7.7, 5.3 + i)))
        .mul(shown)
        .toVar();
      slope.addAssign(
        n.xyz.mul(options.roughSlope.mul((frequency / ROUGH_REFERENCE) ** ROUGH_GROWTH)),
      );
      mottle.addAssign(n.w);
      nudge.assign(n.xyz.mul(OUT_OF_ROUND / frequency));
    });
  });
  const nudged = (scale: number): Vec3Node => {
    const at = options.roughness.findIndex((frequency) => frequency >= scale);
    return d.add(nudges[at < 0 ? nudges.length - 1 : at] ?? vec3(0));
  };

  if (options.named.length > 0) {
    const centres = uniformArray<'vec4'>(options.named.map((c) => c.centre));
    const shapes = uniformArray<'vec3'>(options.named.map((c) => c.shape));
    const place = nudged(40).toVar();
    // The same for all of a triangle: its craters, largest first (core/nearbyCraters.ts).
    const nearby = varying(attribute<'vec4'>('nearby', 'vec4'))
      .setInterpolation(InterpolationSamplingType.FLAT, InterpolationSamplingMode.EITHER)
      .toVar();
    const draw = (slot: FloatNode, next: () => void): void => {
      If(slot.greaterThan(-0.5), () => {
        const index = int(slot.add(0.5)).toVar();
        const centre = centres.element(index).toVar();
        const shape = shapes.element(index);
        const crater = craterAt(place, centre.xyz, centre.w, shape.x, shape.y)
          .mul(weight(float(RIM_CELLS).div(centre.w), footprint))
          .toVar();
        slope.addAssign(crater.xyz);
        undisturbed.mulAssign(crater.w.mul(0.8).oneMinus());
        next();
      });
    };
    draw(nearby.x, () =>
      draw(nearby.y, () => draw(nearby.z, () => draw(nearby.w, () => undefined))),
    );
  }

  for (const level of options.craters) {
    const shown = weight(level.frequency, footprint).toVar();
    If(shown.greaterThan(0.002), () => {
      const c = craters(
        nudged(level.frequency * 1.5),
        level.frequency,
        level.depth,
        level.flat,
        options.craterDensity,
      )
        .mul(shown)
        .toVar();
      // Craters smaller than the named ones' floors still pepper them.
      slope.addAssign(c.xyz.mul(undisturbed.mul(0.7).add(0.3)));
      fresh.addAssign(c.w);
    });
  }
  // Only the part along the ground tilts it.
  return { slope: slope.sub(d.mul(dot(slope, d))).toVar(), fresh, mottle };
}
