// Public API: Phobos, Deimos and Earth as seen from Mars: placement, light and shadow.
// tools/ loads this file directly in Node, so its imports name the .ts extension.
export { marsEpochAt, type MarsTimelineManifest } from '../mars.ts';
export {
  decodeShape,
  DEIMOS_LAW,
  earthMagnitudeV,
  monthFor,
  moonIOverF,
  moonsAt,
  neighbourPose,
  PHOBOS_LAW,
  SUN_RADIUS_KM,
  sunlitFraction,
  type MoonLaw,
  type MoonShape,
  type MoonsManifest,
} from '../marsMoons.ts';
