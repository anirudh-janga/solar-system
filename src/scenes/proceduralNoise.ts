// 3D noise and crater primitives in Three.js TSL, evaluated on the unit sphere (no poles, no seam,
// no textures). Each is a real WGSL function (`Fn` with a layout) rather than inlined code, which
// keeps Safari's 8,192-byte private address space limit far away and shader compiles short.
//
// The relief primitives return their analytic slope with their value, so a normal costs one
// evaluation instead of the three that finite differences need.
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  Fn,
  fract,
  If,
  length,
  max,
  mix,
  smoothstep,
  sqrt,
  step,
  vec3,
  vec4,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';

export type FloatNode = Node<'float'>;
export type Vec3Node = Node<'vec3'>;
export type Vec4Node = Node<'vec4'>;

/** Dave Hoskins's sin-free 3D hash: vec3 in [0, 1)³. */
const hash33 = Fn(([pIn]: [Vec3Node]) => {
  const p = fract(pIn.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p.add(dot(p, vec3(p.y, p.x, p.z).add(33.33)));
  return fract(vec3(q.x.add(q.y), q.x.add(q.z), q.y.add(q.z)).mul(vec3(q.z, q.y, q.x)));
}).setLayout({ name: 'hash33', type: 'vec3', inputs: [{ name: 'pIn', type: 'vec3' }] });

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, i >> 2] as const);

/**
 * Gradient (Perlin) noise with quintic interpolation and its analytic derivative:
 * xyz = d(value)/dp, w = value, about −0.6 to 0.6.
 */
const noiseSlope = Fn(([p]: [Vec3Node]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f
    .mul(f)
    .mul(f)
    .mul(f.mul(f.mul(6).sub(15)).add(10))
    .toVar();
  const du = f
    .mul(f)
    .mul(30)
    .mul(f.mul(f.sub(2)).add(1))
    .toVar();
  let sum: Vec4Node = vec4(0);
  for (const [x, y, z] of CORNERS) {
    const corner = vec3(x, y, z);
    const gradient = hash33(i.add(corner)).mul(2).sub(1).toVar();
    const value = dot(gradient, f.sub(corner));
    // Each axis's interpolation weight and its derivative.
    const w = vec3(
      x === 1 ? u.x : u.x.oneMinus(),
      y === 1 ? u.y : u.y.oneMinus(),
      z === 1 ? u.z : u.z.oneMinus(),
    ).toVar();
    const dw = du.mul(vec3(x * 2 - 1, y * 2 - 1, z * 2 - 1));
    const weight = w.x.mul(w.y).mul(w.z);
    const slope = vec3(dw.x.mul(w.y).mul(w.z), w.x.mul(dw.y).mul(w.z), w.x.mul(w.y).mul(dw.z)).mul(
      value,
    );
    sum = sum.add(vec4(gradient.mul(weight).add(slope), value.mul(weight)));
  }
  return sum;
}).setLayout({ name: 'noiseSlope', type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }] });

export function gradientNoise(p: Vec3Node): Vec4Node {
  return noiseSlope(p);
}

/** An orthonormal rotation between octaves, so no octave shares another's lattice axes. */
function rotateOctave(p: Vec3Node): Vec3Node {
  return vec3(
    p.y.mul(0.8).add(p.z.mul(0.6)),
    p.x.mul(-0.8).add(p.y.mul(0.36)).sub(p.z.mul(0.48)),
    p.x.mul(-0.6).sub(p.y.mul(0.48)).add(p.z.mul(0.64)),
  );
}

/** Fractal noise in about [0, 1], averaging 0.5. */
export function fbm3D(p: Vec3Node, octaves: number): FloatNode {
  let sum: FloatNode = float(0);
  let q = p;
  let amplitude = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum = sum.add(noiseSlope(q).w.mul(amplitude));
    norm += amplitude;
    amplitude *= 0.5;
    q = rotateOctave(q)
      .mul(2.03)
      .add(vec3(17.3, -11.7, 5.9));
  }
  return sum.mul(0.62 / norm).add(0.5);
}

/** Rim aprons end at this many crater radii. */
export const CRATER_REACH = 1.42;

/**
 * One crater's cross-section at `r` crater radii from its centre, as a slope dh/dr with h in crater
 * radii, so it is the true ground slope. `depth` is rim to floor, in crater radii; `flat` runs from
 * 0, a simple bowl, to 1, a wide-floored complex crater.
 */
const craterSlope = Fn(([r, depth, flat]: [FloatNode, FloatNode, FloatNode]) => {
  const q = clamp(r, 0, 1);
  // Walls ease off just inside the crest: real rims are rounded, not knife edges.
  const crest = smoothstep(0.88, 1, r).mul(0.75).oneMinus();
  const wall = mix(q.mul(2.2), q.mul(q).mul(q).mul(q).mul(q).mul(6.5), flat).mul(crest);
  const apron = clamp(
    float(CRATER_REACH)
      .sub(r)
      .div(CRATER_REACH - 1),
    0,
    1,
  );
  // The rim stands a fifth of the depth above the plain.
  const inside = wall.mul(depth);
  const outside = apron.mul(depth).mul((-0.2 * 2) / (CRATER_REACH - 1));
  return mix(outside, inside, step(r, 1));
}).setLayout({
  name: 'craterSlope',
  type: 'float',
  inputs: [
    { name: 'r', type: 'float' },
    { name: 'depth', type: 'float' },
    { name: 'flat', type: 'float' },
  ],
});

/**
 * A crater at a known place: `centre` a unit vector, `radius` in world radii.
 * xyz = slope vector, w = 1 on its floor falling to 0 past its rim.
 */
export function craterAt(
  d: Vec3Node,
  centre: Vec3Node,
  radius: FloatNode,
  depth: FloatNode,
  flat: FloatNode,
): Vec4Node {
  const offset = d.sub(centre).toVar();
  const distance = max(length(offset), 1e-7).toVar();
  const r = distance.div(radius).toVar();
  // A central peak a fifth of the radius wide, on complex craters.
  const peak = smoothstep(0.05, 0.14, r)
    .mul(smoothstep(0.14, 0.24, r).oneMinus())
    .mul(flat)
    .mul(depth)
    .mul(-2.2);
  const slope = craterSlope(r, depth, flat).add(peak);
  return vec4(offset.div(distance).mul(slope), smoothstep(0.95, CRATER_REACH, r).oneMinus());
}

/**
 * One scale of a random crater population on the unit sphere, `frequency` cells per world radius.
 * Each lattice cell the surface passes through holds at most one crater, centred on the surface so
 * every crater is round and full depth, 0.17 to 0.4 cells in radius with counts falling as the
 * square of size, and worn down by a random age. xyz = slope vector, w = brightness of
 * freshly dug ground, 0 to 1.
 */
const craterField = Fn(
  ([d, frequency, depth, flat, density]: [
    Vec3Node,
    FloatNode,
    FloatNode,
    FloatNode,
    FloatNode,
  ]) => {
    const p = d.mul(frequency).toVar();
    const base = floor(p.sub(0.5)).toVar();
    const sum = vec4(0).toVar();
    for (const [x, y, z] of CORNERS) {
      const cell = base.add(vec3(x, y, z)).toVar();
      const random = hash33(cell).toVar();
      const centre = cell.add(random.mul(0.64).add(0.18)).toVar();
      const height = length(centre).toVar();
      // Only cells whose centre lies near the surface: with a crater's reach (0.57 cells) this keeps
      // everything it touches inside the 2 x 2 x 2 neighbourhood, so there is no cut edge.
      If(abs(height.sub(frequency)).lessThan(0.37), () => {
        const offset = p.sub(centre.mul(frequency.div(height))).toVar();
        const distance2 = dot(offset, offset).toVar();
        If(distance2.lessThan(0.33), () => {
          // The digits the position did not use.
          const traits = fract(random.mul(vec3(157.31, 211.73, 93.17))).toVar();
          const present = smoothstep(-0.04, 0.04, density.sub(traits.x));
          const distance = sqrt(max(distance2, 1e-10)).toVar();
          const r = distance.mul(sqrt(mix(6.25, 34, traits.y))).toVar();
          const wear = mix(1, 0.1, traits.z.mul(traits.z.oneMinus().add(1)));
          const slope = craterSlope(r, depth.mul(wear), flat).mul(present);
          const fresh = smoothstep(0.86, 1, traits.z.oneMinus())
            .mul(smoothstep(0.3, CRATER_REACH, r).oneMinus())
            .mul(present);
          sum.addAssign(vec4(offset.div(distance).mul(slope), fresh));
        });
      });
    }
    return sum;
  },
).setLayout({
  name: 'craterField',
  type: 'vec4',
  inputs: [
    { name: 'd', type: 'vec3' },
    { name: 'frequency', type: 'float' },
    { name: 'depth', type: 'float' },
    { name: 'flat', type: 'float' },
    { name: 'density', type: 'float' },
  ],
});

export function craters(
  d: Vec3Node,
  frequency: number,
  depth: number,
  flat: number,
  density: FloatNode,
): Vec4Node {
  return craterField(d, float(frequency), float(depth), float(flat), density);
}

/** Smooth Fresnel rim factor in [0, 1], peaking at grazing angles. */
export function fresnelRim(normal: Vec3Node, view: Vec3Node, power: number): FloatNode {
  return clamp(dot(normal, view), 0, 1).oneMinus().pow(power);
}
