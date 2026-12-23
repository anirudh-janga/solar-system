// The Moon's measured large-scale surface: LOLA heights and LRO WAC albedo (core/fields/moon.ts).
import { MOON_ALBEDO, MOON_HEIGHT_KM } from './fields/moon';
import { HarmonicField } from './harmonics';
import { tint } from './moonColour';

export interface WorldGrid {
  readonly columns: number;
  readonly rows: number;
  readonly heightKm: Float32Array;
  readonly albedo: Float32Array;
}

export function moonGrid(columns: number, rows: number): WorldGrid {
  return {
    columns,
    rows,
    heightKm: HarmonicField.decode(MOON_HEIGHT_KM).sampleGrid(columns, rows),
    albedo: HarmonicField.decode(MOON_ALBEDO).sampleGrid(columns, rows),
  };
}

/** WAC albedo (I/F at i = g = 60\u00b0) below which ground is mare basalt, and above which highland. */
export const MARE_ALBEDO = [0.024, 0.034] as const;

/** The Moon's median display tint, from its measured band ratios at 415, 566, 643 and 689 nm. */
export const MOON_TINT = tint([0.690843, 1, 1.147419, 1.237867]);
