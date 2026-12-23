// Mercury's measured large-scale surface: MESSENGER heights and MDIS albedo (core/fields/mercury.ts).
import { MERCURY_HEIGHT_KM, MERCURY_REFLECTANCE_750 } from './fields/mercury';
import { HarmonicField } from './harmonics';
import { tint, colourWeights } from './moonColour';
import type { WorldGrid } from './moonSurface';

export function mercuryGrid(columns: number, rows: number): WorldGrid {
  return {
    columns,
    rows,
    heightKm: HarmonicField.decode(MERCURY_HEIGHT_KM).sampleGrid(columns, rows),
    albedo: HarmonicField.decode(MERCURY_REFLECTANCE_750).sampleGrid(columns, rows),
  };
}

/** Median display tint per unit 750 nm reflectance, from MDIS 430/750 and 1000/750 nm ratios. */
export const MERCURY_TINT = tint([0.6066, 1, 1.2019], colourWeights([430, 750, 1000]));
