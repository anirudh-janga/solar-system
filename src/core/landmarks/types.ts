// Shared landmark record types for per-world IAU landmark catalogues (pure TypeScript).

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

export function expandLandmarks(
  entries: readonly CompactLandmarkEntry[],
): readonly LandmarkRecord[] {
  return entries.map(([name, kind, lonDeg, latDeg, diameterKm, label]) => ({
    name,
    label: label ?? name,
    kind,
    lonDeg,
    latDeg,
    diameterKm,
  }));
}
