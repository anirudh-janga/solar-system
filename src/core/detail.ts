// How much procedural detail a view needs. The measured maps (core/fields) stop at a few degrees;
// below that, relief is generated in levels, each about 2.3 times finer than the last. A level is
// drawn only while its cells cover several pixels, so a distant world costs little, and coming
// closer reveals ever smaller craters. Pure TypeScript.

/** Cells per pixel at which a level starts to fade, and at which it is gone. */
export const DETAIL_FADE = [0.18, 0.42] as const;

export interface CraterLevel {
  /** Lattice cells per world radius. */
  readonly frequency: number;
  /** Rim-to-floor depth in crater radii, for a fresh crater. */
  readonly depth: number;
  /** 0 for bowls, 1 for flat-floored complex craters. */
  readonly flat: number;
}

export interface CraterLevelOptions {
  readonly radiusKm: number;
  /** The largest crater to generate: what the measured shape does not already show, km across. */
  readonly largestKm: number;
  /** The smallest cell worth generating, km. */
  readonly finestCellKm: number;
  /** Diameter at which this world's craters turn from bowls into flat-floored ones, km. */
  readonly complexKm: number;
}

const STEP = 2.3;
/** The largest crater in a cell is this many cells across (proceduralNoise.ts craterField). */
const LARGEST_PER_CELL = 0.8;

/** The crater levels for a world, coarsest first. */
export function craterLevels(options: CraterLevelOptions): readonly CraterLevel[] {
  const { radiusKm, largestKm, finestCellKm, complexKm } = options;
  if (!(radiusKm > 0 && largestKm > 0 && finestCellKm > 0 && complexKm > 0)) {
    throw new Error('crater levels need positive sizes');
  }
  const levels: CraterLevel[] = [];
  for (let cellKm = largestKm / LARGEST_PER_CELL; cellKm >= finestCellKm; cellKm /= STEP) {
    const typicalKm = cellKm * 0.45;
    const flat = Math.min(1, Math.max(0, Math.log2(typicalKm / complexKm) / 2 + 0.5));
    levels.push({ frequency: radiusKm / cellKm, depth: craterDepth(typicalKm, complexKm), flat });
  }
  return levels;
}

/**
 * Fresh crater depth in crater radii. Bowls are about a fifth as deep as wide (0.4 radii); past the
 * transition depth grows only as D^0.3 (Pike 1977, lunar craters).
 */
export function craterDepth(diameterKm: number, complexKm: number): number {
  return 0.4 * Math.min(1, (complexKm / diameterKm) ** 0.7);
}

/** How strongly a level shows, 0 to 1, when a pixel covers `pixelRadii` world radii of ground. */
export function detailWeight(frequency: number, pixelRadii: number): number {
  const [from, to] = DETAIL_FADE;
  const t = Math.min(1, Math.max(0, (frequency * pixelRadii - from) / (to - from)));
  return 1 - t * t * (3 - 2 * t);
}
