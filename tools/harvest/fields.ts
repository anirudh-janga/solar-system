// node tools/harvest/fields.ts <input directory>
// Fits the spherical-harmonic fields in src/core/fields/ from each world's real maps. Run by hand
// when a source or a degree changes; the app and CI only ever read the fitted coefficients.
//
// The input directory holds the maps this repo shipped before PROC-7, taken from git history
// (`git show e4ba70f~1:public/data/...`) and decoded to PNG at the sizes below, plus:
//   t-mars/, t-mercury/   level 2 quantized-mesh tiles, "<x>-<y>.bin", from the archived
//                         solar-system-mars-data (MOLA + HRSC) and solar-system-mercury-data
//                         (USGS MESSENGER DEM + MLA) sites
//   land.json             Natural Earth 1:110m land polygons (public domain)
//   earth3.png            2048 x 1024 cloud-free Earth (three.js r184 earth_atmos_2048, from
//                         NASA's Blue Marble), for how bright the land is
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PNG } from 'pngjs';
import { cosineIndex, HarmonicField, legendre, sineIndex } from '../../src/core/harmonics.ts';

const input = process.argv[2];
if (input === undefined) throw new Error('usage: node tools/harvest/fields.ts <input directory>');
const outDir = join(import.meta.dirname, '..', '..', 'src', 'core', 'fields');

/** An equirectangular grid of cell averages: row 0 at the north, column 0 at −180°. */
interface Grid {
  readonly width: number;
  readonly height: number;
  readonly values: Float64Array;
}
const WIDTH = 512;
const HEIGHT = 256;

function build(value: (lonDeg: number, latDeg: number) => number, w = WIDTH, h = HEIGHT): Grid {
  const values = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      values[y * w + x] = value(((x + 0.5) / w) * 360 - 180, 90 - ((y + 0.5) / h) * 180);
    }
  }
  return { width: w, height: h, values };
}

/** Area-averages a PNG onto the working grid, through `decode` for each source pixel. */
function fromPng(file: string, decode: (r: number, g: number, b: number) => number): Grid {
  const png = PNG.sync.read(readFileSync(join(input ?? '', file)));
  const k = png.width / WIDTH;
  if (!Number.isInteger(k) || png.height !== HEIGHT * k) throw new Error(`${file}: bad size`);
  const values = new Float64Array(WIDTH * HEIGHT);
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      const v = decode(png.data[i] ?? 0, png.data[i + 1] ?? 0, png.data[i + 2] ?? 0);
      const at = Math.floor(y / k) * WIDTH + Math.floor(x / k);
      values[at] = (values[at] ?? 0) + v / (k * k);
    }
  }
  return { width: WIDTH, height: HEIGHT, values };
}

/**
 * Heights in km above the world's ellipsoid from level 2 quantized-mesh tiles (8 x 4 tiles of
 * 65 x 65 vertices), whose own heights are above a sphere of `sphereKm`.
 */
function fromTiles(directory: string, sphereKm: number, radiiKm: readonly number[]): Grid {
  const [equatorial = 0, , polar = 0] = radiiKm;
  const span = 64 * 8;
  const heights = new Float64Array((span + 1) * (64 * 4 + 1));
  for (let tx = 0; tx < 8; tx++) {
    for (let ty = 0; ty < 4; ty++) {
      const raw = readFileSync(join(input ?? '', directory, `${tx}-${ty}.bin`));
      const bytes = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
      const min = bytes.readFloatLE(24);
      const max = bytes.readFloatLE(28);
      const count = bytes.readUInt32LE(88);
      const at = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const code = bytes.readUInt16LE(92 + (axis * count + i) * 2);
          at[axis] = (at[axis] ?? 0) + ((code >> 1) ^ -(code & 1));
        }
        const column = tx * 64 + Math.round(((at[0] ?? 0) / 32767) * 64);
        const row = ty * 64 + Math.round(((at[1] ?? 0) / 32767) * 64);
        heights[row * (span + 1) + column] = (min + ((at[2] ?? 0) / 32767) * (max - min)) / 1000;
      }
    }
  }
  // Vertices sit on cell corners: a cell's value is the mean of its four.
  return build((lon, lat) => {
    const x = Math.floor(((lon + 180) / 360) * WIDTH);
    const y = Math.floor(((lat + 90) / 180) * HEIGHT);
    const h = (dx: number, dy: number): number => heights[(y + dy) * (span + 1) + x + dx] ?? 0;
    const across = Math.cos((lat * Math.PI) / 180) / equatorial;
    const up = Math.sin((lat * Math.PI) / 180) / polar;
    return (h(0, 0) + h(1, 0) + h(0, 1) + h(1, 1)) / 4 + sphereKm - 1 / Math.hypot(across, up);
  });
}

/** Least-squares fit by quadrature, each degree damped a little so sharp edges do not ring. */
function fit(grid: Grid, degree: number): Float64Array {
  const { width, height, values } = grid;
  const out = new Float64Array((degree + 1) ** 2);
  const table = new Float64Array(((degree + 1) * (degree + 2)) / 2);
  let area = 0;
  for (let y = 0; y < height; y++) area += Math.cos((0.5 - (y + 0.5) / height) * Math.PI) * width;
  for (let y = 0; y < height; y++) {
    const lat = (0.5 - (y + 0.5) / height) * Math.PI;
    legendre(degree, Math.sin(lat), table);
    for (let m = 0; m <= degree; m++) {
      let c = 0;
      let s = 0;
      for (let x = 0; x < width; x++) {
        const lon = ((x + 0.5) / width) * 2 * Math.PI - Math.PI;
        c += (values[y * width + x] ?? 0) * Math.cos(m * lon);
        s += (values[y * width + x] ?? 0) * Math.sin(m * lon);
      }
      const w = Math.cos(lat) / area;
      for (let l = m; l <= degree; l++) {
        const p = (table[(l * (l + 1)) / 2 + m] ?? 0) * w;
        out[cosineIndex(l, m)] = (out[cosineIndex(l, m)] ?? 0) + p * c;
        if (m > 0) out[sineIndex(l, m)] = (out[sineIndex(l, m)] ?? 0) + p * s;
      }
    }
  }
  for (let l = 1; l <= degree; l++) {
    const x = (Math.PI * l) / (degree + 1);
    const damping = (Math.sin(x) / x) ** 0.25;
    for (let i = l * l; i < (l + 1) ** 2; i++) out[i] = (out[i] ?? 0) * damping;
  }
  return out;
}

const written: Record<string, string[]> = {};
function emit(module: string, name: string, note: string, grid: Grid, degree: number): void {
  const exact = fit(grid, degree);
  const scales: number[] = [];
  const bytes = Buffer.alloc(exact.length);
  for (let l = 0; l <= degree; l++) {
    let largest = 0;
    for (let i = l * l; i < (l + 1) ** 2; i++) largest = Math.max(largest, Math.abs(exact[i] ?? 0));
    const scale = Number((largest * 1.0001).toPrecision(4));
    scales.push(scale);
    for (let i = l * l; i < (l + 1) ** 2; i++) {
      const q = scale === 0 ? 0 : Math.round(((exact[i] ?? 0) / scale) * 127);
      bytes.writeInt8(Math.max(-127, Math.min(127, q)), i);
    }
  }
  const encoded = { degree, scales, coefficients: bytes.toString('base64') };

  // How well the quantised field reproduces the map, area-weighted.
  const field = HarmonicField.decode(encoded);
  const vertices = field.sampleGrid(WIDTH * 2, HEIGHT * 2);
  let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
  for (let y = 0; y < HEIGHT; y++) {
    const w = Math.cos((0.5 - (y + 0.5) / HEIGHT) * Math.PI);
    for (let x = 0; x < WIDTH; x++) {
      const u = grid.values[y * WIDTH + x] ?? 0;
      const v = vertices[(2 * y + 1) * (WIDTH * 2 + 1) + 2 * x + 1] ?? 0;
      n += w;
      a += w * u;
      b += w * v;
      aa += w * u * u;
      bb += w * v * v;
      ab += w * u * v;
    }
  }
  const r =
    (ab / n - (a / n) * (b / n)) / Math.sqrt((aa / n - (a / n) ** 2) * (bb / n - (b / n) ** 2));
  const rms = Math.sqrt((aa - 2 * ab + bb) / n);
  console.log(
    `${module}.${name}: r = ${r.toFixed(4)}, rms ${rms.toPrecision(3)}, mean ${(a / n).toPrecision(4)}`,
  );
  (written[module] ??= []).push(
    `/** ${note} Correlation with the source at 0.7°: ${r.toFixed(3)}. */\n` +
      `export const ${name}: EncodedField = {\n  degree: ${degree},\n  scales: [${scales.join(', ')}],\n` +
      `  coefficients:\n    '${encoded.coefficients}',\n};\n`,
  );
}

const sqrtCurve =
  (max: number) =>
  (r: number): number =>
    (r / 255) ** 2 * max;

emit(
  'moon',
  'MOON_ALBEDO',
  'LRO WAC 566 nm I/F at i = g = 60°, e = 0 (LOLA near the poles).',
  fromPng('moon_albedo.png', sqrtCurve(0.25)),
  80,
);
emit(
  'moon',
  'MOON_HEIGHT_KM',
  'LOLA height above the 1737.4 km sphere, km.',
  fromPng('moon_height.png', (r, g) => (r * 256 + g - 32768) / 1000),
  80,
);

const mars = fromPng('mars_albedo.png', sqrtCurve(1.2));
emit('mars', 'MARS_REFLECTANCE_530', 'OMEGA/HRSC reflectance at 530 nm.', mars, 72);
emit(
  'mars',
  'MARS_RATIO_750_530',
  'HRSC reflectance ratio 750/530 nm: how red the ground is.',
  fromPng('mars_albedo-colour.png', (r) => 0.75 + (r / 255) * 1.93),
  48,
);
emit(
  'mars',
  'MARS_HEIGHT_KM',
  'MOLA/HRSC height above the reference ellipsoid, km.',
  fromTiles('t-mars', 3396, [3396.19, 3396.19, 3376.2]),
  88,
);

const mercuryRaw = fromPng('mercury_albedo.png', sqrtCurve(0.37));
emit(
  'mercury',
  'MERCURY_REFLECTANCE_750',
  'MESSENGER MDIS 750 nm reflectance at i = g = 30°, e = 0.',
  mercuryRaw,
  80,
);
emit(
  'mercury',
  'MERCURY_HEIGHT_KM',
  'USGS MESSENGER DEM and MLA height above the reference ellipsoid, km.',
  fromTiles('t-mercury', 2439.4, [2440.53, 2440.53, 2438.26]),
  80,
);

// Earth: land polygons by even–odd ray casting along the meridian.
type Ring = readonly (readonly [number, number])[];
const land = JSON.parse(readFileSync(join(input, 'land.json'), 'utf8')) as {
  features: { geometry: { type: string; coordinates: Ring[] | Ring[][] } }[];
};
const rings = land.features.flatMap(({ geometry }) =>
  geometry.type === 'Polygon'
    ? (geometry.coordinates as Ring[])
    : (geometry.coordinates as Ring[][]).flat(),
);
const isLand = (lon: number, lat: number): boolean => {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x0, y0] = ring[i] ?? [0, 0];
      const [x1, y1] = ring[j] ?? [0, 0];
      if (x0 > lon !== x1 > lon && lat < ((y1 - y0) * (lon - x0)) / (x1 - x0) + y0)
        inside = !inside;
    }
  }
  return inside;
};
const landGrid = build((lon, lat) => (isLand(lon, lat) ? 1 : 0));
emit(
  'earth',
  'EARTH_LAND',
  'Natural Earth 1:110m land: 1 on land, 0 at sea; the coast is at 0.5.',
  landGrid,
  80,
);
const luma = fromPng(
  'earth3.png',
  (r, g, b) => 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2,
);
// Land brightness spread over the sea, so the coast does not darken it.
let tone = luma.values.map((v, i) => ((landGrid.values[i] ?? 0) > 0.5 ? v : NaN));
for (let pass = 0; pass < 400 && tone.some(Number.isNaN); pass++) {
  tone = tone.map((v, i) => {
    if (!Number.isNaN(v)) return v;
    const y = Math.floor(i / WIDTH);
    const x = i % WIDTH;
    const near = [
      tone[y * WIDTH + ((x + 1) % WIDTH)],
      tone[y * WIDTH + ((x + WIDTH - 1) % WIDTH)],
      tone[Math.max(0, y - 1) * WIDTH + x],
      tone[Math.min(HEIGHT - 1, y + 1) * WIDTH + x],
    ].filter((u): u is number => u !== undefined && !Number.isNaN(u));
    return near.length === 0 ? NaN : near.reduce((s, u) => s + u, 0) / near.length;
  });
}
emit(
  'earth',
  'EARTH_LAND_BRIGHTNESS',
  'Blue Marble land luminance: forest is dark, desert and ice bright.',
  { ...landGrid, values: tone },
  40,
);

// Mars's moons: radius in each direction, from the shape models' vertices.
function shape(file: string): Grid {
  const bytes = gunzipSync(readFileSync(join(input ?? '', file)));
  const count = bytes.readUInt32LE(0);
  const triangles = bytes.readUInt32LE(4);
  const p = new Float64Array(count * 3);
  const xyz = [0, 0, 0];
  for (let i = 0; i < count * 3; i++) {
    xyz[i % 3] = (xyz[i % 3] ?? 0) + bytes.readInt16LE(8 + i * 2);
    p[i] = (xyz[i % 3] ?? 0) / 1000;
  }
  // Points spread over every triangle, finer than the grid's cells, averaged per cell.
  const sum = new Float64Array(WIDTH * HEIGHT);
  const hits = new Float64Array(WIDTH * HEIGHT);
  const steps = Math.max(2, Math.ceil(Math.sqrt((WIDTH * HEIGHT * 14) / triangles)));
  let index = 0;
  for (let t = 0; t < triangles; t++) {
    const v: number[] = [];
    for (let k = 0; k < 3; k++) {
      index += bytes.readInt32LE(8 + count * 6 + (t * 3 + k) * 4);
      v.push(index * 3);
    }
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const w = [i / steps, j / steps, (steps - i - j) / steps];
        const q = [0, 1, 2].map((c) =>
          v.reduce((s, at, k) => s + (w[k] ?? 0) * (p[at + c] ?? 0), 0),
        );
        const [x, y, z] = [q[0] ?? 0, q[1] ?? 0, q[2] ?? 0];
        const r = Math.hypot(x, y, z);
        const column = Math.min(
          WIDTH - 1,
          Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * WIDTH),
        );
        const row = Math.min(HEIGHT - 1, Math.floor((0.5 - Math.asin(z / r) / Math.PI) * HEIGHT));
        sum[row * WIDTH + column] = (sum[row * WIDTH + column] ?? 0) + r;
        hits[row * WIDTH + column] = (hits[row * WIDTH + column] ?? 0) + 1;
      }
    }
  }
  const values = sum.map((s, i) => {
    if ((hits[i] ?? 0) > 0) return s / (hits[i] ?? 1);
    for (let d = 1; d < WIDTH; d++) {
      for (const j of [i - d, i + d]) if ((hits[j] ?? 0) > 0) return (sum[j] ?? 0) / (hits[j] ?? 1);
    }
    throw new Error(`${file}: empty row`);
  });
  return { width: WIDTH, height: HEIGHT, values };
}
emit(
  'marsMoons',
  'PHOBOS_RADIUS_KM',
  'Phobos: Willner, Shi & Oberst (2014) shape, distance from the centre, km.',
  shape('mars_moons_phobos.bin.gz'),
  48,
);
emit(
  'marsMoons',
  'DEIMOS_RADIUS_KM',
  'Deimos: Thomas (1993) Viking shape, distance from the centre, km.',
  shape('mars_moons_deimos.bin.gz'),
  24,
);

/** The HRSC colour mosaic and terrain ask for this credit, and for the same licence on what is made from them. */
const HRSC_CREDIT = `// Adapted from Mars Express HRSC data. Credit for HRSC data: ESA/DLR/FU Berlin (CC BY-SA 3.0 IGO).\n// This file is shared under that licence (docs/stories/PROC-8.md).\n`;

for (const [module, fields] of Object.entries(written)) {
  writeFileSync(
    join(outDir, `${module}.ts`),
    `// Generated by tools/harvest/fields.ts. Do not edit by hand.\n${module === 'mars' ? HRSC_CREDIT : ''}import type { EncodedField } from '../harmonics';\n\n${fields.join('\n')}`,
  );
}
