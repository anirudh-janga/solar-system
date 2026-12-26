// Every place where the picture departs from physics on purpose, how far, and why. None of them
// may apply under `?exposure=physical`. World stories add their own entries here as they land.
import { deepFreeze } from './immutable.ts';
import { EARTHSHINE_BOOST_STOPS } from './photometry.ts';
import { requirePositive } from './validate.ts';

/**
 * How far. The unit is part of the value, because 13 stops is a factor of 8,192 and not of 13.
 * One stop is a doubling.
 */
export type EnhancementFactor =
  | { readonly unit: 'multiplier'; readonly value: number }
  | { readonly unit: 'stops'; readonly value: number };

export type EnhancementId = 'star-boost' | 'earthshine-boost';

export interface Enhancement {
  readonly id: EnhancementId;
  readonly factor: EnhancementFactor;
  readonly reason: string;
}

/** The factor as a plain multiplier of linear brightness. Throws unless it is finite and above 0. */
export function asMultiplier(factor: EnhancementFactor): number {
  const multiplier = factor.unit === 'stops' ? 2 ** factor.value : factor.value;
  requirePositive(`${factor.unit} factor as a multiplier`, multiplier);
  return multiplier;
}

/** A record, so that each id has exactly one entry and none is missing. */
const TABLE: Readonly<Record<EnhancementId, Omit<Enhancement, 'id'>>> = {
  'star-boost': {
    factor: { unit: 'multiplier', value: 100_000 },
    reason:
      'At the exposure that suits a sunlit surface, stars are far too faint to see. The boost is 12.5 magnitudes and brings the night sky back.',
  },
  'earthshine-boost': {
    factor: { unit: 'stops', value: EARTHSHINE_BOOST_STOPS },
    reason:
      'Earthlight on the Moon is about 1/50,000 of sunlight. The boost applies only where the Sun is down, so that the night side can be seen.',
  },
};

/** All enhancements, frozen. */
export const ENHANCEMENTS: readonly Enhancement[] = deepFreeze(
  // Object.keys gives string[]; the record's type allows no other keys.
  (Object.keys(TABLE) as EnhancementId[]).map((id) => {
    asMultiplier(TABLE[id].factor); // Throws at start on a factor that cannot be right.
    return { id, ...TABLE[id] };
  }),
);

/** How many times brighter the enhancement makes its subject, in linear light. */
export function enhancementMultiplier(id: EnhancementId): number {
  return asMultiplier(TABLE[id].factor);
}
