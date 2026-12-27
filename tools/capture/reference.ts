// How far a capture is from a reference of the real body. Every number is a distance: 0 is a
// perfect match and larger is worse, so that one rule ("never further away") fits them all.
// Works on linear light, and only where the reference is lit.
import type { PNG } from 'pngjs';

export const DISTANCES = ['brightness', 'colour', 'geography', 'features', 'texture'] as const;
export type Distance = (typeof DISTANCES)[number];
export type Distances = Readonly<Record<Distance, number>>;

/** What each distance means, for the report. */
export const MEANING: Readonly<Record<Distance, string>> = {
  brightness: 'difference of mean brightness, in stops',
  colour: 'largest difference of the red/green or blue/green ratio, in stops',
  geography: '1 - correlation of 16-pixel blocks: are dark and bright regions in place?',
  features: '1 - correlation of 4-pixel detail: are craters and mountains in place?',
  texture: 'difference in the amount of 4-pixel detail, in stops',
};

const COARSE = 16;
const FINE = 4;
/** Linear display value under which a block of the reference counts as unlit. */
const LIT = 0.004;
const MIN_BLOCKS = 20;

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

interface Blocks {
  readonly columns: number;
  readonly rows: number;
  /** Mean linear red, green and blue of each block. */
  readonly rgb: Float64Array;
}

function blocks(png: PNG, size: number): Blocks {
  const columns = Math.floor(png.width / size);
  const rows = Math.floor(png.height / size);
  const rgb = new Float64Array(columns * rows * 3);
  for (let y = 0; y < rows * size; y++) {
    for (let x = 0; x < columns * size; x++) {
      const from = (y * png.width + x) * 4;
      const to = (Math.floor(y / size) * columns + Math.floor(x / size)) * 3;
      for (let c = 0; c < 3; c++) {
        rgb[to + c] = (rgb[to + c] ?? 0) + (LINEAR[png.data[from + c] ?? 0] ?? 0) / (size * size);
      }
    }
  }
  return { columns, rows, rgb };
}

const luminance = (b: Blocks, i: number): number =>
  0.2126 * (b.rgb[i * 3] ?? 0) +
  0.7152 * (b.rgb[i * 3 + 1] ?? 0) +
  0.0722 * (b.rgb[i * 3 + 2] ?? 0);

const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

function deviation(values: readonly number[]): number {
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}

/** Pearson's correlation. 0 when either side is flat: nothing there matches. */
function correlation(a: readonly number[], b: readonly number[]): number {
  const [ma, mb, sa, sb] = [mean(a), mean(b), deviation(a), deviation(b)];
  if (sa === 0 || sb === 0) return 0;
  return mean(a.map((v, i) => (v - ma) * ((b[i] ?? 0) - mb))) / (sa * sb);
}

const stops = (a: number, b: number): number => {
  const floor = 1e-6;
  return Math.abs(Math.log2(Math.max(a, floor) / Math.max(b, floor)));
};

/**
 * Compares a capture with the reference taken from the same camera at the same instant.
 * Throws if the sizes differ or if too little of the reference is lit to measure.
 */
export function measureDistances(reference: PNG, capture: PNG): Distances {
  if (reference.width !== capture.width || reference.height !== capture.height) {
    throw new Error(
      `the capture must be ${reference.width}x${reference.height} like its reference, got ${capture.width}x${capture.height}`,
    );
  }
  const coarseRef = blocks(reference, COARSE);
  const coarseCap = blocks(capture, COARSE);
  const lit: number[] = [];
  for (let i = 0; i < coarseRef.columns * coarseRef.rows; i++) {
    if (luminance(coarseRef, i) > LIT) lit.push(i);
  }
  if (lit.length < MIN_BLOCKS) {
    throw new Error(`the reference must have ${MIN_BLOCKS} lit blocks or more, got ${lit.length}`);
  }

  const total = (b: Blocks, channel: number): number =>
    lit.reduce((sum, i) => sum + (b.rgb[i * 3 + channel] ?? 0), 0);
  const ratio = (b: Blocks, channel: number): number =>
    total(b, channel) / Math.max(total(b, 1), 1e-6);

  // Detail is a fine block relative to the coarse block around it, so that a brightness error
  // does not count again. Blocks at the limb are left out: there the edge is the detail.
  const fineRef = blocks(reference, FINE);
  const fineCap = blocks(capture, FINE);
  const isLit = new Set(lit);
  const inside = lit.filter((i) =>
    [-1, 1, -coarseRef.columns, coarseRef.columns].every((step) => isLit.has(i + step)),
  );
  const step = COARSE / FINE;
  const detailRef: number[] = [];
  const detailCap: number[] = [];
  for (const i of inside) {
    const x = (i % coarseRef.columns) * step;
    const y = Math.floor(i / coarseRef.columns) * step;
    for (let dy = 0; dy < step; dy++) {
      for (let dx = 0; dx < step; dx++) {
        const j = (y + dy) * fineRef.columns + x + dx;
        detailRef.push(luminance(fineRef, j) / luminance(coarseRef, i) - 1);
        detailCap.push(luminance(fineCap, j) / Math.max(luminance(coarseCap, i), 1e-6) - 1);
      }
    }
  }

  const lumRef = lit.map((i) => luminance(coarseRef, i));
  const lumCap = lit.map((i) => luminance(coarseCap, i));
  return {
    brightness: stops(mean(lumCap), mean(lumRef)),
    colour: Math.max(
      stops(ratio(coarseCap, 0), ratio(coarseRef, 0)),
      stops(ratio(coarseCap, 2), ratio(coarseRef, 2)),
    ),
    geography: 1 - correlation(lumCap, lumRef),
    features: detailRef.length === 0 ? 1 : 1 - correlation(detailCap, detailRef),
    texture: detailRef.length === 0 ? 0 : stops(deviation(detailCap), deviation(detailRef)),
  };
}

/** Room for differences between machines. A real change moves a distance by more. */
export const SLACK = 0.01;

/** The distances that are further from the real body than the recorded limits allow. */
export function regressions(now: Distances, limits: Distances): readonly Distance[] {
  // Written so that NaN counts as a regression.
  return DISTANCES.filter((name) => !(now[name] <= limits[name] + SLACK));
}
