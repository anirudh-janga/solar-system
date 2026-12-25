import { describe, expect, it } from 'vitest';
import { deepFreeze } from './immutable';
import { expandLandmarks } from './landmarks/types';
import { MOON_LANDMARKS } from './landmarks/moon';
import { DEIMOS_LAW, PHOBOS_LAW } from './marsMoons';
import { moonViewPose } from './moon';
import { CLAVIUS_CHAIN, MOON_NAMED_CRATERS, MOON_RAY_CRATERS } from './moonCraterProfiles';
import { orbitHeading, randomOrbit, seededRandom } from './orbit';
import { generateStarField } from './proceduralStars';
import {
  requireCount,
  requireDirection,
  requireFinite,
  requireInRange,
  requirePositive,
} from './validate';

const R = 1737.4;
const GM = 4902.8;

describe('validate', () => {
  it('accepts values on the limits', () => {
    expect(() => {
      requireFinite('x', -0);
      requirePositive('x', Number.MIN_VALUE);
      requireInRange('x', -90, -90, 90);
      requireInRange('x', 90, -90, 90);
      requireCount('x', 0);
      requireDirection('x', [0, 0, 1e-9]);
    }).not.toThrow();
  });

  it('rejects NaN, infinities and values past the limits, naming the argument', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(() => requireFinite('x', bad)).toThrow(/^x must be/);
      expect(() => requirePositive('x', bad)).toThrow(/^x must be/);
      expect(() => requireInRange('x', bad, 0, 1)).toThrow(/^x must be/);
      expect(() => requireCount('x', bad)).toThrow(/^x must be/);
      expect(() => requireDirection('x', [bad, 0, 0])).toThrow(/^x must be/);
    }
    expect(() => requirePositive('x', 0)).toThrow('x must be a positive number, got 0');
    expect(() => requireInRange('x', 90.1, -90, 90)).toThrow(RangeError);
    expect(() => requireCount('x', 1.5)).toThrow(RangeError);
    expect(() => requireDirection('x', [0, 0, 0])).toThrow(RangeError);
  });
});

describe('core functions reject bad input instead of returning NaN', () => {
  it('orbits', () => {
    const random = seededRandom(1);
    expect(() => randomOrbit(random, 0, GM, 100, [1, 0, 0])).toThrow(/moonRadiusKm/);
    expect(() => randomOrbit(random, R, NaN, 100, [1, 0, 0])).toThrow(/gmKm3PerS2/);
    expect(() => randomOrbit(random, R, GM, -1, [1, 0, 0])).toThrow(/minHeightKm/);
    expect(() => randomOrbit(random, R, GM, 100, [1, 0, 0], [8, 35], 50)).toThrow(/maxHeightKm/);
    expect(() => randomOrbit(random, R, GM, 100, [0, 0, 0])).toThrow(/sun/);
    // Straight up has no direction along the ground.
    expect(() => orbitHeading([0, 0, 1], [0, 0, 2], R, GM, 100)).toThrow(/heading/);
    expect(() => orbitHeading([0, 0, 0], [1, 0, 0], R, GM, 100)).toThrow(/up/);
  });

  it('camera poses', () => {
    const epoch = {
      earthDirectionJ2000: [1, 0, 0],
      j2000ToBodyFixed: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    } as const;
    expect(() => moonViewPose(epoch, { kind: 'earth' }, 0)).toThrow(/distanceKm/);
    expect(() => moonViewPose(epoch, { kind: 'over', lonDeg: 0, latDeg: 91 }, 2000)).toThrow(
      /latDeg/,
    );
    expect(() => moonViewPose(epoch, { kind: 'over', lonDeg: 0, latDeg: 90 }, 2000)).not.toThrow();
  });

  it('starfields', () => {
    expect(() => generateStarField(-1)).toThrow(/proceduralCount/);
    expect(() => generateStarField(10, NaN)).toThrow(/seed/);
  });

  it('landmark catalogues', () => {
    expect(() => expandLandmarks([['A', 'crater', 0, 91, 10]])).toThrow(/A latDeg/);
    expect(() => expandLandmarks([['A', 'crater', 0, 0, 0]])).toThrow(/A diameterKm/);
    expect(() =>
      expandLandmarks([
        ['A', 'crater', 0, 0, 10],
        ['A', 'crater', 1, 0, 10],
      ]),
    ).toThrow(/duplicate landmark "A"/);
  });
});

describe('shared tables cannot be changed', () => {
  it('freezes nested data and refuses typed arrays', () => {
    const table = deepFreeze({ rows: [{ v: [1, 2] }] });
    expect(() => table.rows[0]!.v.push(3)).toThrow(TypeError);
    expect(() => deepFreeze({ data: new Float64Array(1) })).toThrow(/typed array/);
  });

  it.each([
    ['MOON_LANDMARKS', MOON_LANDMARKS],
    ['MOON_NAMED_CRATERS', MOON_NAMED_CRATERS],
    ['MOON_RAY_CRATERS', MOON_RAY_CRATERS],
    ['CLAVIUS_CHAIN', CLAVIUS_CHAIN],
  ])('%s', (_name, table) => {
    expect(Object.isFrozen(table)).toBe(true);
    expect(() => Object.assign(table[0]!, { diameterKm: 1 })).toThrow(TypeError);
  });

  it('the scattering laws of Phobos and Deimos', () => {
    for (const law of [PHOBOS_LAW, DEIMOS_LAW]) {
      expect(() => Object.assign(law.parameters, { w: 1 })).toThrow(TypeError);
    }
  });
});
