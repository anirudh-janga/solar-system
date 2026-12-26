import { describe, expect, it } from 'vitest';
import { BODY_IDS } from './bodies';
import { writeHeliocentricPositionsKm } from './ephemeris';
import {
  createStateWriter,
  MINOR_SLICE,
  PLANETARY_SLICE,
  SATELLITE_SLICE,
  STATE_LENGTH,
  satelliteOrigin,
  stateOffset,
  type PositionProvider,
} from './stateLayout';

const positionAt = (state: Float64Array, offset: number): number[] => [
  ...state.slice(offset, offset + 3),
];

/** Writes (i + 1, 0, 0) for the i-th body of its slice. */
const counting = (count: number): PositionProvider => ({
  write(_t, out, offset) {
    for (let i = 0; i < count; i++) {
      out[offset + i * 3] = i + 1;
      out[offset + i * 3 + 1] = 0;
      out[offset + i * 3 + 2] = 0;
    }
  },
});

describe('state layout', () => {
  it('gives every body and both barycentres one slot of their own', () => {
    const ids = [...PLANETARY_SLICE.ids, ...SATELLITE_SLICE.ids, ...MINOR_SLICE.ids];
    const offsets = ids.map(stateOffset);
    expect(new Set(offsets).size).toBe(ids.length);
    expect(offsets).toEqual(ids.map((_, i) => i * 3));
    expect(STATE_LENGTH).toBe(ids.length * 3);
    expect(new Set(ids)).toEqual(new Set([...BODY_IDS, 'earthMoonBarycentre', 'plutoBarycentre']));
  });

  it('hangs Pluto and Charon on their barycentre and other satellites on their planet', () => {
    expect(satelliteOrigin('pluto')).toBe('plutoBarycentre');
    expect(satelliteOrigin('charon')).toBe('plutoBarycentre');
    expect(satelliteOrigin('titan')).toBe('saturn');
    expect(() => satelliteOrigin('ceres')).toThrow(/not a satellite/);
  });

  it('adds the origin to satellites and leaves minor bodies on the Sun', () => {
    const state = new Float64Array(STATE_LENGTH);
    createStateWriter({
      satellites: counting(SATELLITE_SLICE.ids.length),
      minorBodies: counting(MINOR_SLICE.ids.length),
    })(1e8, state);
    const saturn = new Float64Array(3);
    writeHeliocentricPositionsKm(['saturn'], 1e8, saturn);
    expect(positionAt(state, stateOffset('saturn'))).toEqual([...saturn]);
    const index = SATELLITE_SLICE.ids.indexOf('titan') + 1;
    expect(positionAt(state, stateOffset('titan'))).toEqual([
      index + saturn[0]!,
      saturn[1],
      saturn[2],
    ]);
    expect(positionAt(state, stateOffset(MINOR_SLICE.ids[0]!))).toEqual([1, 0, 0]);
  });

  it('marks bodies without a provider as NaN, not as being at the Sun', () => {
    const state = new Float64Array(STATE_LENGTH);
    createStateWriter({})(0, state);
    expect(positionAt(state, stateOffset('sun'))).toEqual([0, 0, 0]);
    expect(positionAt(state, stateOffset('moon')).every(Number.isFinite)).toBe(true);
    expect(positionAt(state, stateOffset('titan'))).toEqual([NaN, NaN, NaN]);
    expect(positionAt(state, stateOffset('vesta'))).toEqual([NaN, NaN, NaN]);
  });

  it('refuses an array of the wrong length', () => {
    expect(() => createStateWriter({})(0, new Float64Array(3))).toThrow(RangeError);
  });
});
