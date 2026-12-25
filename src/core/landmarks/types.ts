// Shared landmark record types for per-world IAU landmark catalogues (pure TypeScript).
import { deepFreeze } from '../immutable';
import { requireInRange, requirePositive } from '../validate';

export interface LandmarkRecord {
  readonly name: string;
  readonly label: string;
  readonly kind: 'crater' | 'mare' | 'mountains' | 'valley' | 'landing';
  readonly lonDeg: number;
  readonly latDeg: number;
  readonly diameterKm: number;
}

export type CompactLandmarkEntry = readonly [
  name: string,
  kind: LandmarkRecord['kind'],
  lonDeg: number,
  latDeg: number,
  diameterKm: number,
  label?: string,
];

/** Builds a read-only catalogue. Throws on a duplicate name or an impossible position or size. */
export function expandLandmarks(
  entries: readonly CompactLandmarkEntry[],
): readonly LandmarkRecord[] {
  const names = new Set<string>();
  return deepFreeze(
    entries.map(([name, kind, lonDeg, latDeg, diameterKm, label]) => {
      if (names.has(name)) throw new Error(`duplicate landmark "${name}"`);
      names.add(name);
      requireInRange(`${name} lonDeg`, lonDeg, -180, 360);
      requireInRange(`${name} latDeg`, latDeg, -90, 90);
      requirePositive(`${name} diameterKm`, diameterKm);
      return { name, label: label ?? name, kind, lonDeg, latDeg, diameterKm };
    }),
  );
}
