// Mars's measured large-scale surface: MOLA/HRSC heights and OMEGA/HRSC colour (core/fields/mars.ts).
import { MARS_HEIGHT_KM, MARS_RATIO_750_530, MARS_REFLECTANCE_530 } from './fields/mars';
import { HarmonicField } from './harmonics';
import { colourWeights, tint } from './moonColour';
import type { Vec3 } from './moon';
import { dirFromLonLatDeg } from './lonLat';

/**
 * Summits narrower than the height field can hold: [longitude, latitude, height km, width km]. The
 * height is MOLA's; the width is the half-width of the cone that restores the smoothed-off top.
 */
export const MARS_SUMMITS: readonly (readonly [number, number, number, number])[] = [
  [-133.8, 18.65, 21.2, 150], // Olympus Mons
  [-104.08, 11.92, 18.2, 110], // Ascraeus Mons
  [-112.96, 1.48, 14.1, 100], // Pavonis Mons
  [-120.09, -8.26, 17.8, 120], // Arsia Mons
  [147.21, 25.02, 14.1, 90], // Elysium Mons
];

export interface MarsGrid {
  readonly columns: number;
  readonly rows: number;
  readonly heightKm: Float32Array;
  readonly reflectance530: Float32Array;
  readonly ratio750: Float32Array;
}

const MARS_RADIUS_KM = 3389.5;

export function marsGrid(columns: number, rows: number): MarsGrid {
  const height = HarmonicField.decode(MARS_HEIGHT_KM);
  const heightKm = height.sampleGrid(columns, rows);
  for (const [lon, lat, summitKm, widthKm] of MARS_SUMMITS) {
    const centre = dirFromLonLatDeg(lon, lat);
    const missing = summitKm - height.at(lon, lat);
    const width = widthKm / MARS_RADIUS_KM;
    for (let i = 0; i < heightKm.length; i++) {
      const row = Math.floor(i / (columns + 1));
      const vertexLat = 90 - (180 * row) / rows;
      if (Math.abs(vertexLat - lat) > 12) continue;
      const vertexLon = -180 + (360 * (i % (columns + 1))) / columns;
      const v = dirFromLonLatDeg(vertexLon, vertexLat);
      const chord2 = (v[0] - centre[0]) ** 2 + (v[1] - centre[1]) ** 2 + (v[2] - centre[2]) ** 2;
      heightKm[i] = (heightKm[i] ?? 0) + missing * Math.exp(-chord2 / (width * width));
    }
  }
  return {
    columns,
    rows,
    heightKm,
    reflectance530: HarmonicField.decode(MARS_REFLECTANCE_530).sampleGrid(columns, rows),
    ratio750: HarmonicField.decode(MARS_RATIO_750_530).sampleGrid(columns, rows),
  };
}

/**
 * Valles Marineris's chasmata, whose walls are far steeper than the height field can hold: centre
 * lines [from longitude, latitude, to longitude, latitude] and half-widths, degrees. Places from the
 * IAU Gazetteer, extents from MOLA.
 */
export const MARS_CHASMATA: readonly (readonly [number, number, number, number, number])[] = [
  [-93, -7, -78, -8.3, 0.75], // Ius
  [-90, -4.9, -81, -4.6, 0.65], // Tithonium
  [-76, -9.9, -69.5, -11.2, 2.1], // Melas
  [-75.5, -6.3, -66.5, -6.6, 1.25], // Candor
  [-74.5, -4.1, -70, -4.2, 0.95], // Ophir
  [-69, -11.8, -54, -14.2, 0.9], // Coprates
  [-52, -14, -40, -12.8, 1.6], // Eos
  [-51.5, -7.9, -45, -7.6, 1.1], // Ganges
  [-78, -1.1, -74.5, -1, 0.9], // Hebes
];

/**
 * Display colour per unit 530 nm reflectance is linear in the 750/530 ratio: `base + ratio * slope`.
 * HRSC's other two bands follow that ratio closely; these lines are fitted to its global map.
 */
export const MARS_COLOUR: { readonly base: Vec3; readonly slope: Vec3 } = (() => {
  const weights = colourWeights([440, 530, 750, 970]);
  const at = (ratio: number): Vec3 =>
    tint([0.817 - 0.14 * ratio, 1, ratio, 0.85 * ratio - 0.033], weights);
  const base = at(0);
  const one = at(1);
  return { base, slope: [one[0] - base[0], one[1] - base[1], one[2] - base[2]] };
})();
