// Deterministic procedural starfield generator (PROC-2).
// Combines ~45 real bright anchor stars (Orion, Sirius, Vega, Polaris, Southern Cross, etc.)
// with ~8,450 procedurally distributed Milky Way + isotropic stars, realistic visual magnitude
// counts, and physically-based blackbody B–V colours via a pre-computed 64-bin LUT (< 3 ms on mobile).
// Pure TypeScript: zero three.js imports.
import { icrfToScene } from './frames';
import { bvToLinearSrgb } from './starColour';
import { fluxOfMagnitude, type StarField } from './stars';
import { requireCount, requireFinite } from './validate';

const DEG = Math.PI / 180;
const TOTAL_PROCEDURAL_STARS = 8455;
const STAR_SEED = 0x501a_2026;

/**
 * Galactic-to-ICRF (J2000) rotation matrix (Hipparcos / IAU 1958 rotated to J2000).
 * Columns are galactic +X (centre), +Y (l=90°), +Z (north galactic pole) in J2000 equatorial.
 */
const GAL_TO_ICRF = [
  [-0.0548755604, 0.4941094279, -0.867666149],
  [-0.8734370902, -0.44482963, -0.1980763734],
  [-0.4838350155, 0.7469822445, 0.4559837762],
] as const;

/**
 * Curated real bright anchor stars: [raDeg, decDeg, vmag, bv, hr].
 * Keeps iconic constellations (Orion, Big Dipper, Crux, Summer Triangle, Winter Hexagon)
 * recognizable alongside the procedural Milky Way.
 */
const ANCHOR_STARS: readonly (readonly [number, number, number, number, number])[] = [
  // Sirius, Canopus, Rigil Kent, Arcturus, Vega, Capella
  [101.287, -16.716, -1.46, 0.0, 2491],
  [95.988, -52.696, -0.74, 0.15, 2326],
  [219.902, -60.834, -0.27, 0.71, 5459],
  [213.915, 19.182, -0.05, 1.23, 5340],
  [279.235, 38.784, 0.03, 0.0, 7001],
  [79.172, 45.998, 0.08, 0.8, 1708],
  // Orion (Rigel, Betelgeuse, Bellatrix, Alnilam, Alnitak, Mintaka, Saiph)
  [78.634, -8.202, 0.13, -0.03, 1713],
  [88.793, 7.407, 0.42, 1.85, 2061],
  [81.283, 6.35, 1.64, -0.22, 1790],
  [84.053, -1.202, 1.69, -0.18, 1903],
  [85.19, -1.943, 1.77, -0.21, 1948],
  [83.002, -0.299, 2.23, -0.22, 1852],
  [86.939, -9.67, 2.09, -0.17, 2004],
  // Procyon, Achernar, Hadar, Altair, Acrux, Aldebaran, Antares, Spica
  [114.825, 5.225, 0.34, 0.42, 2943],
  [24.429, -57.237, 0.46, -0.16, 472],
  [210.956, -60.373, 0.61, -0.23, 5267],
  [297.696, 8.868, 0.76, 0.22, 7557],
  [186.65, -63.099, 0.76, -0.24, 4730],
  [68.98, 16.509, 0.86, 1.54, 1457],
  [247.352, -26.432, 0.96, 1.83, 6134],
  [201.298, -11.161, 0.97, -0.23, 5056],
  // Pollux, Fomalhaut, Deneb, Mimosa, Regulus, Adhara, Castor, Shaula
  [116.329, 28.026, 1.14, 1.0, 2990],
  [344.413, -29.622, 1.16, 0.09, 8728],
  [310.358, 45.28, 1.25, 0.09, 7924],
  [191.93, -59.689, 1.25, -0.23, 4853],
  [152.093, 11.967, 1.35, -0.11, 3982],
  [104.656, -28.972, 1.5, -0.21, 2618],
  [113.65, 31.888, 1.58, 0.03, 2891],
  [263.402, -37.104, 1.62, -0.22, 6527],
  // Gacrux, Elnath, Miaplacidus, Alnair, Alkaid, Dubhe, Merak, Alioth, Mizar, Polaris
  [187.791, -57.113, 1.64, 1.59, 4763],
  [81.573, 28.607, 1.65, -0.13, 1791],
  [138.3, -69.717, 1.67, 0.0, 3685],
  [332.058, -46.961, 1.74, -0.13, 8425],
  [206.885, 49.313, 1.86, -0.19, 5191],
  [165.932, 61.751, 1.79, 1.07, 4301],
  [165.46, 56.382, 2.37, -0.02, 4295],
  [193.507, 55.96, 1.77, -0.02, 4905],
  [200.981, 54.925, 2.23, 0.02, 5054],
  [37.954, 89.264, 1.98, 0.6, 424],
  // Mirfak, Wezen, Kaus Australis, Sargas, Avior, Menkalinan, Alhena
  [51.081, 49.861, 1.79, 0.48, 1017],
  [107.098, -26.393, 1.83, 0.67, 2693],
  [276.043, -34.385, 1.85, -0.03, 6879],
  [264.33, -42.998, 1.86, 0.4, 6553],
  [125.629, -59.51, 1.86, 1.28, 3307],
  [89.882, 44.948, 1.9, 0.03, 2088],
  [99.428, 16.399, 1.93, 0.0, 2421],
];

/** Mulberry32 deterministic PRNG: fast, zero allocations. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pre-computed 64-bin B–V to linear sRGB lookup table to avoid per-star Planck integration. */
const BV_MIN = -0.35;
const BV_MAX = 2.0;
const BV_BINS = 64;
let bvLut: Float32Array | null = null;

function getBvLut(): Float32Array {
  if (bvLut !== null) return bvLut;
  const lut = new Float32Array(BV_BINS * 3);
  for (let i = 0; i < BV_BINS; i++) {
    const bv = BV_MIN + ((BV_MAX - BV_MIN) * i) / (BV_BINS - 1);
    const [r, g, b] = bvToLinearSrgb(bv);
    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }
  bvLut = lut;
  return lut;
}

function lookupBvColour(bv: number, out: Float32Array, offset: number): void {
  const lut = getBvLut();
  const t = Math.max(0, Math.min(1, (bv - BV_MIN) / (BV_MAX - BV_MIN)));
  const idx = Math.min(BV_BINS - 1, Math.round(t * (BV_BINS - 1))) * 3;
  out[offset] = lut[idx] ?? 1;
  out[offset + 1] = lut[idx + 1] ?? 1;
  out[offset + 2] = lut[idx + 2] ?? 1;
}

/** Generate a deterministic procedural `StarField` in scene coordinates. */
export function generateStarField(
  proceduralCount = TOTAL_PROCEDURAL_STARS,
  seed = STAR_SEED,
): StarField {
  requireCount('proceduralCount', proceduralCount);
  requireFinite('seed', seed);
  const count = ANCHOR_STARS.length + proceduralCount;
  const directions = new Float32Array(count * 3);
  const flux = new Float32Array(count);
  const colours = new Float32Array(count * 3);
  const vmag = new Float32Array(count);
  const hr = new Float32Array(count);

  // 1. Real bright anchor stars
  ANCHOR_STARS.forEach(([raDeg, decDeg, v, bv, hrNum], i) => {
    const ra = raDeg * DEG;
    const dec = decDeg * DEG;
    const x = Math.cos(dec) * Math.cos(ra);
    const y = Math.cos(dec) * Math.sin(ra);
    const z = Math.sin(dec);
    icrfToScene(x, y, z, directions, i * 3);
    vmag[i] = v;
    flux[i] = fluxOfMagnitude(v);
    lookupBvColour(bv, colours, i * 3);
    hr[i] = hrNum;
  });

  // 2. Procedural Milky Way + isotropic sky
  const rand = mulberry32(seed);
  const galCount = Math.floor(proceduralCount * 0.48);

  for (let j = 0; j < proceduralCount; j++) {
    const i = ANCHOR_STARS.length + j;
    const inMilkyWay = j < galCount;

    let gx: number;
    let gy: number;
    let gz: number;
    if (inMilkyWay) {
      // Galactic plane concentration: Gaussian latitude (σ ≈ 13°), denser toward galactic centre
      const u1 = Math.max(1e-7, rand());
      const u2 = rand();
      const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const bRad = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, gauss * 13 * DEG));
      // Slight longitude concentration toward galactic centre (l = 0)
      const lBase = rand() * 2 * Math.PI;
      const lRad = lBase - 0.25 * Math.sin(lBase);
      const cosB = Math.cos(bRad);
      gx = cosB * Math.cos(lRad);
      gy = cosB * Math.sin(lRad);
      gz = Math.sin(bRad);
    } else {
      // Uniform isotropic sphere
      const z = rand() * 2 - 1;
      const phi = rand() * 2 * Math.PI;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      gx = r * Math.cos(phi);
      gy = r * Math.sin(phi);
      gz = z;
    }

    // Rotate galactic → ICRF J2000
    const x = GAL_TO_ICRF[0][0] * gx + GAL_TO_ICRF[0][1] * gy + GAL_TO_ICRF[0][2] * gz;
    const y = GAL_TO_ICRF[1][0] * gx + GAL_TO_ICRF[1][1] * gy + GAL_TO_ICRF[1][2] * gz;
    const z = GAL_TO_ICRF[2][0] * gx + GAL_TO_ICRF[2][1] * gy + GAL_TO_ICRF[2][2] * gz;
    icrfToScene(x, y, z, directions, i * 3);

    // Realistic visual magnitude distribution: N(<m) ∝ 10^(0.48 m), spanning 2.3 to 6.8
    const uMag = rand();
    const minMag = inMilkyWay ? 3.2 : 2.4;
    const maxMag = 6.8;
    const k = 0.48 * Math.LN10;
    const v = minMag + Math.log(1 + uMag * (Math.exp(k * (maxMag - minMag)) - 1)) / k;
    vmag[i] = v;
    flux[i] = fluxOfMagnitude(v);

    // Realistic B–V colour distribution (younger blue-white stars richer in the Milky Way)
    const uCol = rand();
    const bv = inMilkyWay
      ? uCol < 0.42
        ? -0.2 + rand() * 0.45
        : uCol < 0.78
          ? 0.25 + rand() * 0.65
          : 0.9 + rand() * 0.85
      : uCol < 0.22
        ? -0.15 + rand() * 0.4
        : uCol < 0.68
          ? 0.25 + rand() * 0.65
          : 0.9 + rand() * 0.9;
    lookupBvColour(bv, colours, i * 3);
    hr[i] = 0;
  }

  return { count, directions, flux, colours, vmag, hr };
}
