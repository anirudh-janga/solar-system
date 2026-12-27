import { describe, expect, it } from 'vitest';
import { asMultiplier, ENHANCEMENTS, enhancementMultiplier } from './enhancements';

describe('enhancements', () => {
  it('holds the two boosts that existed before the list, with their old strength', () => {
    expect(ENHANCEMENTS.map((e) => e.id)).toEqual(['star-boost', 'earthshine-boost']);
    expect(enhancementMultiplier('star-boost')).toBe(100_000);
    expect(enhancementMultiplier('earthshine-boost')).toBe(8192);
  });

  it('does not take stops for a multiplier', () => {
    expect(asMultiplier({ unit: 'stops', value: 13 })).toBe(8192);
    expect(asMultiplier({ unit: 'multiplier', value: 13 })).toBe(13);
    expect(asMultiplier({ unit: 'stops', value: 0 })).toBe(1);
  });

  it('rejects factors that are not finite and above zero', () => {
    expect(asMultiplier({ unit: 'multiplier', value: Number.MIN_VALUE })).toBeGreaterThan(0);
    for (const value of [0, -1, NaN, Infinity]) {
      expect(() => asMultiplier({ unit: 'multiplier', value }), String(value)).toThrow(RangeError);
    }
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(() => asMultiplier({ unit: 'stops', value }), String(value)).toThrow(RangeError);
    }
  });

  it('cannot be changed and gives a reason for each entry', () => {
    for (const entry of ENHANCEMENTS) {
      expect(entry.reason.length).toBeGreaterThan(20);
      expect(Object.isFrozen(entry)).toBe(true);
      expect(Object.isFrozen(entry.factor)).toBe(true);
    }
    expect(Object.isFrozen(ENHANCEMENTS)).toBe(true);
  });
});
