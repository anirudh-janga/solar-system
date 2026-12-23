// Which catalogued craters reach each part of a world's mesh, so a pixel looks at the few near it
// instead of the whole catalogue. Pure TypeScript.
import type { Vec3 } from './moon';
import { dirFromLonLatDeg } from './lonLat';

/** Craters listed per vertex; `NONE` fills the rest. */
export const NEARBY_SLOTS = 4;
export const NONE = -1;

export interface PlacedCrater {
  readonly centre: Vec3;
  /** Everything the crater touches lies within this chord of its centre, world radii. */
  readonly reach: number;
}

/**
 * For each vertex of a `columns` x `rows` sphere (core/harmonics.ts sampleGrid's order), up to four
 * craters that reach any triangle around it, largest first. Any one corner's list then serves its
 * whole triangle, so it can be passed on uninterpolated.
 */
export function nearbyCraters(
  columns: number,
  rows: number,
  craters: readonly PlacedCrater[],
): Float32Array {
  const stride = columns + 1;
  const out = new Float32Array(stride * (rows + 1) * NEARBY_SLOTS).fill(NONE);
  // No triangle side is longer than a cell's diagonal at the equator.
  const side = Math.hypot((2 * Math.PI) / columns, Math.PI / rows);
  const bySize = craters
    .map((crater, index) => ({ crater, index }))
    .sort((a, b) => b.crater.reach - a.crater.reach);
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const v = dirFromLonLatDeg(-180 + (360 * column) / columns, 90 - (180 * row) / rows);
      const at = (row * stride + column) * NEARBY_SLOTS;
      let used = 0;
      for (const { crater, index } of bySize) {
        const [x, y, z] = crater.centre;
        const near = crater.reach + side;
        const distance2 = (v[0] - x) ** 2 + (v[1] - y) ** 2 + (v[2] - z) ** 2;
        if (distance2 >= near * near) continue;
        out[at + used] = index;
        used++;
        if (used === NEARBY_SLOTS) break;
      }
    }
  }
  return out;
}
