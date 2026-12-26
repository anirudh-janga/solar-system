// Where each body's position goes in one shared Float64Array, and how the providers' outputs
// combine. Three providers write disjoint slices: the planets (core/ephemeris.ts, here), the
// satellites and the minor bodies (later stories, through PositionProvider). Nothing here is wired
// into the renderer yet.
import { BODY_IDS, getBody, type BodyId } from './bodies';
import { writeHeliocentricPositionsKm, type HeliocentricId } from './ephemeris';
import { deepFreeze } from './immutable';

/** A run of positions, three numbers each, starting at `offset` in the shared array. */
export interface StateSlice<Id extends string> {
  readonly ids: readonly Id[];
  readonly offset: number;
}

const PLANETARY_IDS = [
  'sun',
  'mercury',
  'venus',
  'earthMoonBarycentre',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'plutoBarycentre',
] as const satisfies readonly HeliocentricId[];

type PlanetaryId = (typeof PLANETARY_IDS)[number];
/** Everything with a slot: every body, and the two barycentres. */
export type StateId = BodyId | PlanetaryId;

const planetary = new Set<string>(PLANETARY_IDS);
const rest = BODY_IDS.filter((id) => !planetary.has(id));
/** Pluto is here, not with the planets: it is placed relative to its system's barycentre. */
const satelliteIds = rest.filter((id) => id === 'pluto' || getBody(id).kind === 'satellite');
const minorIds = rest.filter((id) => !satelliteIds.includes(id));

export const PLANETARY_SLICE: StateSlice<PlanetaryId> = deepFreeze({
  ids: PLANETARY_IDS,
  offset: 0,
});
export const SATELLITE_SLICE: StateSlice<BodyId> = deepFreeze({
  ids: satelliteIds,
  offset: PLANETARY_IDS.length * 3,
});
export const MINOR_SLICE: StateSlice<BodyId> = deepFreeze({
  ids: minorIds,
  offset: SATELLITE_SLICE.offset + satelliteIds.length * 3,
});
/** Length of the shared array. */
export const STATE_LENGTH = MINOR_SLICE.offset + minorIds.length * 3;

const OFFSETS: ReadonlyMap<string, number> = new Map(
  [PLANETARY_SLICE, SATELLITE_SLICE, MINOR_SLICE].flatMap(({ ids, offset }) =>
    ids.map((id, i) => [id, offset + i * 3] as const),
  ),
);

/** Index of a body's x in the shared array. Look it up at setup, not every frame. */
export function stateOffset(id: StateId): number {
  const offset = OFFSETS.get(id);
  if (offset === undefined) throw new Error(`no state slot for "${id}"`);
  return offset;
}

/** What a satellite's position is relative to: its planet, or for Pluto and Charon the barycentre. */
export function satelliteOrigin(id: BodyId): StateId {
  if (id === 'pluto' || id === 'charon') return 'plutoBarycentre';
  const { kind, parent } = getBody(id);
  if (kind !== 'satellite' || parent === null) throw new Error(`"${id}" is not a satellite`);
  return parent;
}

/**
 * Writes positions for a slice's ids, in order, from `offset`: km, J2000 equatorial axes, at
 * `tdbSeconds` past J2000. Must not allocate. Minor bodies are relative to the Sun, satellites to
 * `satelliteOrigin`; the composer adds the origin, so a provider must not.
 */
export interface PositionProvider {
  write(tdbSeconds: number, out: Float64Array, offset: number): void;
}

const satelliteOrigins = Int32Array.from(satelliteIds, (id) => stateOffset(satelliteOrigin(id)));

/**
 * Returns a writer that fills a `STATE_LENGTH` array with heliocentric positions. A slice without a
 * provider is NaN, so a body that is not modelled cannot pass for one at the Sun.
 */
export function createStateWriter(providers: {
  readonly satellites?: PositionProvider;
  readonly minorBodies?: PositionProvider;
}): (tdbSeconds: number, out: Float64Array) => void {
  const { satellites, minorBodies } = providers;
  return (tdbSeconds, out) => {
    if (out.length !== STATE_LENGTH) {
      throw new RangeError(`state array has ${out.length} slots, not ${STATE_LENGTH}`);
    }
    writeHeliocentricPositionsKm(PLANETARY_IDS, tdbSeconds, out);
    out.fill(NaN, SATELLITE_SLICE.offset);
    minorBodies?.write(tdbSeconds, out, MINOR_SLICE.offset);
    if (satellites === undefined) return;
    satellites.write(tdbSeconds, out, SATELLITE_SLICE.offset);
    for (let i = 0; i < satelliteOrigins.length; i++) {
      const at = SATELLITE_SLICE.offset + i * 3;
      const origin = satelliteOrigins[i] ?? 0;
      for (let axis = 0; axis < 3; axis++) {
        out[at + axis] = (out[at + axis] ?? NaN) + (out[origin + axis] ?? NaN);
      }
    }
  };
}
