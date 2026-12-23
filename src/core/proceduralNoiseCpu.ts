// Deterministic CPU 3D noise and planetary landform primitives for vertex displacement and
// analytical ground-altitude queries (PROC-3). Pure TypeScript: zero three.js imports.

/** Smoothstep [0, 1] -> [0, 1]. */
export function smoothstepCpu(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Sin-free 3D lattice hash returning [0, 1). */
export function hash3Cpu(ix: number, iy: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth quintic-interpolated 3D value noise in [0, 1]. */
export function valueNoise3Cpu(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const n000 = hash3Cpu(ix, iy, iz);
  const n100 = hash3Cpu(ix + 1, iy, iz);
  const n010 = hash3Cpu(ix, iy + 1, iz);
  const n110 = hash3Cpu(ix + 1, iy + 1, iz);
  const n001 = hash3Cpu(ix, iy, iz + 1);
  const n101 = hash3Cpu(ix + 1, iy, iz + 1);
  const n011 = hash3Cpu(ix, iy + 1, iz + 1);
  const n111 = hash3Cpu(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

/** Multi-octave 3D FBM in [-1, 1] with per-octave domain shift to avoid axis alignment. */
export function fbm3Cpu(x: number, y: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    sum += (valueNoise3Cpu(px, py, pz) * 2 - 1) * amp;
    norm += amp;
    // Slight orthogonal rotation + lacunarity 2.03
    const nx = (px * 0.8 + py * 0.6) * 2.03 + 17.3;
    const ny = (-px * 0.6 + py * 0.8) * 2.03 - 11.7;
    const nz = pz * 2.03 + 5.9;
    px = nx;
    py = ny;
    pz = nz;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Ridged multifractal 3D FBM in [0, 1], ideal for mountain chains and scarps. */
export function ridgedFbm3Cpu(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    const signed = valueNoise3Cpu(px, py, pz) * 2 - 1;
    const smoothAbs = Math.sqrt(signed * signed + 0.06);
    const v = Math.max(0, Math.min(1, (1.025 - smoothAbs) / 0.78));
    sum += v * v * amp;
    norm += amp;
    // Orthonormal 3D rotation + lacunarity 2.07 to avoid axis-aligned lattice ridges
    const nx = (py * 0.8 + pz * 0.6) * 2.07 + 13.1;
    const ny = (-px * 0.8 + py * 0.36 - pz * 0.48) * 2.07 - 7.4;
    const nz = (-px * 0.6 - py * 0.48 + pz * 0.64) * 2.07 + 21.8;
    px = nx;
    py = ny;
    pz = nz;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * Impact crater height profile at normalized radial distance `r` (0 = centre, 1 = rim crest).
 * Returns bowl depression (< 0 inside), raised rim (> 0 near r = 1), and optional central peak.
 */
export function craterProfileCpu(r: number, hasCentralPeak = false): number {
  if (r >= 1.45) return 0;
  // Bowl: parabolic floor rising to rim crest at r = 1
  const bowl = r < 1 ? (r * r - 1) * 0.85 : 0;
  // Raised ejecta rim peaking at r = 1.0, decaying smoothly to r = 1.45
  const rimDist = Math.abs(r - 1.0);
  const rim = rimDist < 0.45 ? Math.pow(1 - rimDist / 0.45, 2) * 0.24 : 0;
  // Optional central rebound peak for large complex craters
  const peak = hasCentralPeak && r < 0.25 ? Math.pow(1 - r / 0.25, 2) * 0.28 : 0;
  return bowl + rim + peak;
}

/** Unit vector from east-positive longitude and planetocentric latitude (degrees). */
export function dirFromLonLatDeg(
  lonDeg: number,
  latDeg: number,
): readonly [number, number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const c = Math.cos(lat);
  return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)];
}

/** Great-circle angular distance (radians) between two unit vectors. */
export function angularDistanceRad(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const d = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  return Math.acos(d);
}
