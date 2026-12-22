// Mobile-optimized, branch-free 3D GPU procedural noise & crater primitives in Three.js TSL
// (PROC-3). Every function evaluates strictly on 3D unit-sphere coordinates — zero polar pinching,
// zero ±180° seams, zero texture fetches, and zero WGSL derivative-in-branch bugs.
import {
  abs,
  clamp,
  cross,
  dot,
  float,
  floor,
  fract,
  length,
  min,
  mix,
  normalize,
  pow,
  step,
  vec3,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';

export type FloatNode = Node<'float'>;
export type Vec3Node = Node<'vec3'>;

/**
 * Dave Hoskins' sin-free 3D hash -> scalar in [0, 1).
 * Fast and consistent across Apple Silicon (Safari WebGPU) and SwiftShader.
 */
export function hash31(pIn: Vec3Node): FloatNode {
  const p = fract(pIn.mul(0.1031)).toVar();
  const d = dot(p, vec3(p.y, p.z, p.x).add(33.33));
  const q = p.add(d).toVar();
  return fract(q.x.add(q.y).mul(q.z));
}

/** Sin-free 3D hash -> vec3 in [0, 1)^3. */
export function hash33(pIn: Vec3Node): Vec3Node {
  const p = fract(pIn.mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  const d = dot(p, vec3(p.y, p.x, p.z).add(33.33));
  const q = p.add(d).toVar();
  return fract(vec3(q.x.add(q.y), q.x.add(q.z), q.y.add(q.z)).mul(vec3(q.z, q.y, q.x)));
}

/** Smooth quintic-interpolated 3D value noise in [0, 1], completely branch-free. */
export function valueNoise3D(p: Vec3Node): FloatNode {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  // Quintic Hermite curve: C2 continuous, smooth derivatives for bump normals
  const u = f
    .mul(f)
    .mul(f)
    .mul(f.mul(f.mul(6).sub(15)).add(10))
    .toVar();

  const n000 = hash31(i);
  const n100 = hash31(i.add(vec3(1, 0, 0)));
  const n010 = hash31(i.add(vec3(0, 1, 0)));
  const n110 = hash31(i.add(vec3(1, 1, 0)));
  const n001 = hash31(i.add(vec3(0, 0, 1)));
  const n101 = hash31(i.add(vec3(1, 0, 1)));
  const n011 = hash31(i.add(vec3(0, 1, 1)));
  const n111 = hash31(i.add(vec3(1, 1, 1)));

  const nx00 = mix(n000, n100, u.x);
  const nx10 = mix(n010, n110, u.x);
  const nx01 = mix(n001, n101, u.x);
  const nx11 = mix(n011, n111, u.x);

  const nxy0 = mix(nx00, nx10, u.y);
  const nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

/**
 * Bounded 3D FBM in [0, 1] with slight per-octave domain shift.
 * Keep `octaves` to 4–6 for smooth mobile TBDR fragment throughput on iPhone/iPad.
 */
export function fbm3D(pIn: Vec3Node, octaves = 5): FloatNode {
  let sum: FloatNode = float(0);
  let amp = 0.5;
  let norm = 0;
  let p = pIn;
  for (let i = 0; i < octaves; i++) {
    sum = sum.add(valueNoise3D(p).mul(amp));
    norm += amp;
    p = p.mul(2.03).add(vec3(17.3, -11.7, 5.9));
    amp *= 0.5;
  }
  return sum.div(norm);
}

/** Ridged multifractal 3D FBM in [0, 1] for crater rims, mountain chains, and scarps. */
export function ridgedFbm3D(pIn: Vec3Node, octaves = 4): FloatNode {
  let sum: FloatNode = float(0);
  let amp = 0.5;
  let norm = 0;
  let p = pIn;
  for (let i = 0; i < octaves; i++) {
    const ridge = float(1).sub(abs(valueNoise3D(p).mul(2).sub(1)));
    sum = sum.add(ridge.mul(ridge).mul(amp));
    norm += amp;
    p = p.mul(2.07).add(vec3(13.1, -7.4, 21.8));
    amp *= 0.5;
  }
  return sum.div(norm);
}

/**
 * Mobile-optimized 8-cell (2×2×2) 3D Voronoi crater field.
 * 3.4× fewer cell evaluations than 27-cell Voronoi, seamless across all 3D sphere directions.
 * Returns a signed crater relief height: negative in bowl, positive on raised rim, ~0 outside.
 */
export function craterField3D(pIn: Vec3Node, scale: number): FloatNode {
  const p = pIn.mul(scale).toVar();
  const base = floor(p.sub(0.5)).toVar();
  let minDist: FloatNode = float(2.0);

  for (let dz = 0; dz <= 1; dz++) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const cell = base.add(vec3(dx, dy, dz));
        const jitter = hash33(cell);
        // Keep centre inside [0.15, 0.85] of each cell so craters stay well-formed in 2×2×2 search
        const centre = cell.add(jitter.mul(0.7).add(0.15));
        const dist = length(p.sub(centre));
        minDist = min(minDist, dist);
      }
    }
  }

  // Normalize to crater radius ~0.36 of cell size; C1-smooth bowl & rim (zero step discontinuity)
  const r = clamp(minDist.div(0.36), 0, 1.5).toVar();
  const t = clamp(r, 0, 1).toVar();
  const bowl = t
    .mul(t)
    .mul(float(3).sub(t.mul(2)))
    .sub(1)
    .mul(0.55);
  const rimBand = clamp(float(1).sub(abs(r.sub(1.0)).div(0.45)), 0, 1).toVar();
  const rim = rimBand
    .mul(rimBand)
    .mul(float(3).sub(rimBand.mul(2)))
    .mul(0.18);
  return bowl.add(rim);
}

/**
 * Object-space tangent-plane finite-difference normal perturbation (branch-free, zero dFdx/dFdy).
 * `d` is the 3D unit-sphere body direction, `baseNormal` is the body-space geometric normal,
 * `heightFn` returns micro-relief height at a 3D body direction, `strength` scales bump slope.
 */
export function perturbBodyNormalTSL(
  d: Vec3Node,
  baseNormal: Vec3Node,
  heightFn: (dir: Vec3Node) => FloatNode,
  eps = 0.0025,
  strength = 1.0,
): Vec3Node {
  // Build stable orthonormal tangent frame (t1, t2) orthogonal to baseNormal without branching
  const useY = step(0.9, abs(baseNormal.z));
  const refAxis = mix(vec3(0, 0, 1), vec3(0, 1, 0), useY);
  const t1 = normalize(cross(refAxis, baseNormal)).toVar();
  const t2 = normalize(cross(baseNormal, t1)).toVar();

  const h0 = heightFn(d).toVar();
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
