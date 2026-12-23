// Mobile-optimized, branch-free 3D GPU procedural noise & crater primitives in Three.js TSL
// (PROC-3, Safari WebGPU WGSL fix). Every reusable primitive is wrapped in TSL `Fn(...)` so it
// compiles to a real WGSL function instead of inlining hundreds of private variables — keeping
// WGSL private address space well under Safari WebKit's 8,192-byte limit and reducing shader
// compile time & register pressure on Apple Silicon iPhones/iPads.
import {
  abs,
  clamp,
  cross,
  dot,
  float,
  floor,
  Fn,
  fract,
  length,
  mix,
  normalize,
  pow,
  smoothstep,
  sqrt,
  step,
  vec3,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';

export type FloatNode = Node<'float'>;
export type Vec3Node = Node<'vec3'>;

/**
 * Dave Hoskins' sin-free 3D hash -> scalar in [0, 1).
 * Compiled as a single WGSL function (zero duplicated private variables).
 */
const hash31Fn = Fn(([pIn]: [Vec3Node]) => {
  const p = fract(pIn.mul(0.1031));
  const d = dot(p, vec3(p.y, p.z, p.x).add(33.33));
  const q = p.add(d);
  return fract(q.x.add(q.y).mul(q.z));
}).setLayout({
  name: 'hash31',
  type: 'float',
  inputs: [{ name: 'pIn', type: 'vec3' }],
});

export function hash31(pIn: Vec3Node): FloatNode {
  return hash31Fn(pIn);
}

/** Sin-free 3D hash -> vec3 in [0, 1)^3. Compiled as a single WGSL function. */
const hash33Fn = Fn(([pIn]: [Vec3Node]) => {
  const p = fract(pIn.mul(vec3(0.1031, 0.103, 0.0973)));
  const d = dot(p, vec3(p.y, p.x, p.z).add(33.33));
  const q = p.add(d);
  return fract(vec3(q.x.add(q.y), q.x.add(q.z), q.y.add(q.z)).mul(vec3(q.z, q.y, q.x)));
}).setLayout({
  name: 'hash33',
  type: 'vec3',
  inputs: [{ name: 'pIn', type: 'vec3' }],
});

export function hash33(pIn: Vec3Node): Vec3Node {
  return hash33Fn(pIn);
}

/** Smooth quintic-interpolated 3D value noise in [0, 1], compiled as a single WGSL function. */
const valueNoise3DFn = Fn(([p]: [Vec3Node]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f
    .mul(f)
    .mul(f)
    .mul(f.mul(f.mul(6).sub(15)).add(10));

  const n000 = hash31Fn(i);
  const n100 = hash31Fn(i.add(vec3(1, 0, 0)));
  const n010 = hash31Fn(i.add(vec3(0, 1, 0)));
  const n110 = hash31Fn(i.add(vec3(1, 1, 0)));
  const n001 = hash31Fn(i.add(vec3(0, 0, 1)));
  const n101 = hash31Fn(i.add(vec3(1, 0, 1)));
  const n011 = hash31Fn(i.add(vec3(0, 1, 1)));
  const n111 = hash31Fn(i.add(vec3(1, 1, 1)));

  const nx00 = mix(n000, n100, u.x);
  const nx10 = mix(n010, n110, u.x);
  const nx01 = mix(n001, n101, u.x);
  const nx11 = mix(n011, n111, u.x);

  const nxy0 = mix(nx00, nx10, u.y);
  const nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}).setLayout({
  name: 'valueNoise3D',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

export function valueNoise3D(p: Vec3Node): FloatNode {
  return valueNoise3DFn(p);
}

/**
 * Smooth quintic-interpolated 3D gradient (Perlin) noise in [0, 1], compiled as a single WGSL
 * function. Unlike value noise, extrema are not pinned to cubic lattice corners, eliminating
 * axis-aligned square/grid contours across planetary terrain and normal maps.
 */
const gradNoise3DFn = Fn(([p]: [Vec3Node]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f
    .mul(f)
    .mul(f)
    .mul(f.mul(f.mul(6).sub(15)).add(10));

  const g000 = hash33Fn(i).mul(2).sub(1);
  const g100 = hash33Fn(i.add(vec3(1, 0, 0)))
    .mul(2)
    .sub(1);
  const g010 = hash33Fn(i.add(vec3(0, 1, 0)))
    .mul(2)
    .sub(1);
  const g110 = hash33Fn(i.add(vec3(1, 1, 0)))
    .mul(2)
    .sub(1);
  const g001 = hash33Fn(i.add(vec3(0, 0, 1)))
    .mul(2)
    .sub(1);
  const g101 = hash33Fn(i.add(vec3(1, 0, 1)))
    .mul(2)
    .sub(1);
  const g011 = hash33Fn(i.add(vec3(0, 1, 1)))
    .mul(2)
    .sub(1);
  const g111 = hash33Fn(i.add(vec3(1, 1, 1)))
    .mul(2)
    .sub(1);

  const n000 = dot(g000, f);
  const n100 = dot(g100, f.sub(vec3(1, 0, 0)));
  const n010 = dot(g010, f.sub(vec3(0, 1, 0)));
  const n110 = dot(g110, f.sub(vec3(1, 1, 0)));
  const n001 = dot(g001, f.sub(vec3(0, 0, 1)));
  const n101 = dot(g101, f.sub(vec3(1, 0, 1)));
  const n011 = dot(g011, f.sub(vec3(0, 1, 1)));
  const n111 = dot(g111, f.sub(vec3(1, 1, 1)));

  const nx00 = mix(n000, n100, u.x);
  const nx10 = mix(n010, n110, u.x);
  const nx01 = mix(n001, n101, u.x);
  const nx11 = mix(n011, n111, u.x);

  const nxy0 = mix(nx00, nx10, u.y);
  const nxy1 = mix(nx01, nx11, u.y);
  return clamp(mix(nxy0, nxy1, u.z).mul(0.62).add(0.5), 0, 1);
}).setLayout({
  name: 'gradNoise3D',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

/** Orthonormal 3D rotation between FBM octaves to break any residual lattice axis alignment. */
function rotateOctave(p: Vec3Node, lacunarity: number, shift: Vec3Node): Vec3Node {
  return vec3(
    p.y.mul(0.8).add(p.z.mul(0.6)),
    p.x.mul(-0.8).add(p.y.mul(0.36)).sub(p.z.mul(0.48)),
    p.x.mul(-0.6).sub(p.y.mul(0.48)).add(p.z.mul(0.64)),
  )
    .mul(lacunarity)
    .add(shift);
}

/** Shared WGSL FBM helpers by octave count so each octave count compiles to one tiny WGSL fn. */
function makeFbmFn(octaves: number) {
  return Fn(([pIn]: [Vec3Node]) => {
    let sum: FloatNode = float(0);
    let amp = 0.5;
    let norm = 0;
    let p: Vec3Node = pIn;
    for (let i = 0; i < octaves; i++) {
      sum = sum.add(gradNoise3DFn(p).mul(amp));
      norm += amp;
      p = rotateOctave(p, 2.03, vec3(17.3, -11.7, 5.9));
      amp *= 0.5;
    }
    return sum.div(norm);
  }).setLayout({
    name: `fbm3D_${octaves}`,
    type: 'float',
    inputs: [{ name: 'pIn', type: 'vec3' }],
  });
}

const fbmCache = new Map<number, ReturnType<typeof makeFbmFn>>();

/** Bounded 3D FBM in [0, 1] compiled as a reusable WGSL function per octave count. */
export function fbm3D(pIn: Vec3Node, octaves = 5): FloatNode {
  let fn = fbmCache.get(octaves);
  if (fn === undefined) {
    fn = makeFbmFn(octaves);
    fbmCache.set(octaves, fn);
  }
  return fn(pIn);
}

function makeRidgedFbmFn(octaves: number) {
  return Fn(([pIn]: [Vec3Node]) => {
    let sum: FloatNode = float(0);
    let amp = 0.5;
    let norm = 0;
    let p: Vec3Node = pIn;
    for (let i = 0; i < octaves; i++) {
      const signed = gradNoise3DFn(p).mul(2).sub(1);
      // C1-smooth ridge crest (no knife-edge derivative discontinuity at signed = 0)
      const smoothAbs = sqrt(signed.mul(signed).add(0.06));
      const ridge = clamp(float(1.025).sub(smoothAbs).div(0.78), 0, 1);
      sum = sum.add(ridge.mul(ridge).mul(amp));
      norm += amp;
      p = rotateOctave(p, 2.07, vec3(13.1, -7.4, 21.8));
      amp *= 0.5;
    }
    return sum.div(norm);
  }).setLayout({
    name: `ridgedFbm3D_${octaves}`,
    type: 'float',
    inputs: [{ name: 'pIn', type: 'vec3' }],
  });
}

const ridgedCache = new Map<number, ReturnType<typeof makeRidgedFbmFn>>();

/** Ridged multifractal 3D FBM in [0, 1], compiled as a reusable WGSL function. */
export function ridgedFbm3D(pIn: Vec3Node, octaves = 4): FloatNode {
  let fn = ridgedCache.get(octaves);
  if (fn === undefined) {
    fn = makeRidgedFbmFn(octaves);
    ridgedCache.set(octaves, fn);
  }
  return fn(pIn);
}

/**
 * Natural, overlapping 8-cell (2×2×2) 3D geological crater field compiled as a single WGSL function.
 * Each cell independently randomises occupancy (~62%), power-law radius (4.4× range), and crater
 * age/degradation (fresh deep bowl & crisp rim vs ancient worn depression), and accumulates
 * overlapping bowls rather than clipping at Voronoi bisectors — eliminating robotic polka-dot grids.
 */
const craterField3DFn = Fn(([p]: [Vec3Node]) => {
  const base = floor(p.sub(0.5));
  let total: FloatNode = float(0);

  for (let dz = 0; dz <= 1; dz++) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const cell = base.add(vec3(dx, dy, dz));
        const jitter = hash33Fn(cell);
        const props = hash33Fn(cell.add(vec3(17.1, 31.7, 11.3)));
        // Sparse occupancy breaks regular lattice spacing
        const presence = smoothstep(0.32, 0.42, props.x);
        // Power-law radius variation: many small craters, fewer medium/large craters
        const radius = mix(float(0.1), float(0.44), props.y.mul(props.y));
        // Random age/degradation: 0 = fresh sharp crater, 1 = ancient eroded depression
        const age = props.z;
        const centre = cell.add(jitter.mul(0.64).add(0.18));
        const r = clamp(length(p.sub(centre)).div(radius), 0, 1.5);

        // Parabolic lunar crater bowl + smooth outward ejecta rim apron
        const t = clamp(r, 0, 1);
        const bowl = t
          .mul(t)
          .sub(1)
          .mul(mix(float(0.38), float(0.1), age));
        const rimBand = clamp(float(1).sub(abs(r.sub(1.0)).div(0.42)), 0, 1);
        const rim = rimBand
          .mul(rimBand)
          .mul(float(3).sub(rimBand.mul(2)))
          .mul(mix(float(0.12), float(0.015), age));
        const scaleWeight = radius.div(0.28);
        total = total.add(bowl.add(rim).mul(presence).mul(scaleWeight));
      }
    }
  }

  return clamp(total, -0.75, 0.45);
}).setLayout({
  name: 'craterField3D',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

export function craterField3D(pIn: Vec3Node, scale: number): FloatNode {
  return craterField3DFn(pIn.mul(scale));
}

/**
 * Object-space tangent-plane finite-difference normal perturbation (branch-free, zero dFdx/dFdy).
 * Clamps bump slopes to realistic planetary grades so normals never invert on sunlit terrain.
 */
export function perturbBodyNormalTSL(
  d: Vec3Node,
  baseNormal: Vec3Node,
  heightFn: (dir: Vec3Node) => FloatNode,
  eps = 0.003,
  strength = 0.012,
): Vec3Node {
  const useY = step(0.9, abs(baseNormal.z));
  const refAxis = mix(vec3(0, 0, 1), vec3(0, 1, 0), useY);
  const t1 = normalize(cross(refAxis, baseNormal));
  const t2 = normalize(cross(baseNormal, t1));

  const h0 = heightFn(d);
  const h1 = heightFn(normalize(d.add(t1.mul(eps))));
  const h2 = heightFn(normalize(d.add(t2.mul(eps))));

  const grad1 = clamp(h1.sub(h0).div(eps).mul(strength), -0.85, 0.85);
  const grad2 = clamp(h2.sub(h0).div(eps).mul(strength), -0.85, 0.85);
  return normalize(baseNormal.sub(t1.mul(grad1)).sub(t2.mul(grad2)));
}

/** Smooth Fresnel rim factor in [0, 1], peaking at grazing angles. */
export function fresnelRim(normal: Vec3Node, view: Vec3Node, power: number): FloatNode {
  const ndv = clamp(dot(normal, view), 0, 1);
  return pow(float(1).sub(ndv), power);
}
