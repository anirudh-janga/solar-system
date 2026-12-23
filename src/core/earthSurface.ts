// Earth's real coastlines and how bright its land is (core/fields/earth.ts).
import { EARTH_LAND, EARTH_LAND_BRIGHTNESS } from './fields/earth';
import { HarmonicField } from './harmonics';

export interface EarthGrid {
  /** 1 on land, 0 at sea; the coast is at 0.5. */
  readonly land: Float32Array;
  /** Cloud-free land luminance: forest about 0.03, desert 0.4, ice 0.7. */
  readonly brightness: Float32Array;
}

export function earthGrid(columns: number, rows: number): EarthGrid {
  return {
    land: HarmonicField.decode(EARTH_LAND).sampleGrid(columns, rows),
    brightness: HarmonicField.decode(EARTH_LAND_BRIGHTNESS).sampleGrid(columns, rows),
  };
}
