// Public API: from the clock's UTC to the ephemeris's time and Earth's rotation, 1800 to 2050.
export {
  earthRotationAngleRad,
  tdbSecondsFromUtcMs,
  UTC_RANGE_MS,
  utcBasis,
  type UtcBasis,
} from '../time';
