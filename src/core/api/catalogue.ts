// Public API: every body's constants, and how each is turned. Apart from bodies.ts so that scenes of
// one world do not download the whole catalogue.
export {
  BODY_IDS,
  getBody,
  isBodyId,
  semiAxesKm,
  sourceCitation,
  type BodyDescriptor,
  type BodyId,
} from '../bodies';
export {
  eastFromWestLongitudeDeg,
  planetodeticLatitudeDeg,
  poleDirectionJ2000,
  subSolarLatitudeDeg,
  writePoleAndMeridianDeg,
} from '../rotation';
