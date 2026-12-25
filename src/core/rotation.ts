// Orientation from the catalogue's IAU rotation models: pole, prime meridian and sub-solar latitude.
import { getBody, semiAxesKm, type BodyId } from './bodies';
import type { Mat3Rows } from './moon';
import { poleAndMeridian } from './timeline';
import { requireDirection, requireFinite, requireInRange } from './validate';

const DEG = Math.PI / 180;
const SECONDS_PER_DAY = 86_400;
const DAYS_PER_CENTURY = 36_525;

/**
 * Writes the north pole's right ascension and declination and the prime meridian angle W, degrees,
 * to `out[offset..offset + 2]`. W is not wrapped. Returns false and writes NaN if the body has no
 * IAU model. Allocates nothing. Throws if `tdbSeconds` is not finite or `out` is too short. timeline.ts `poleAndMeridian` turns the angles into a matrix.
 */
export function writePoleAndMeridianDeg(
  id: BodyId,
  tdbSeconds: number,
  out: Float64Array,
  offset: number,
): boolean {
  requireFinite('tdbSeconds', tdbSeconds);
  if (!(offset >= 0 && offset + 3 <= out.length)) {
    throw new RangeError(`three angles do not fit at ${offset} in ${out.length} slots`);
  }
  const { spin } = getBody(id);
  if (spin.kind !== 'iau') {
    out.fill(NaN, offset, offset + 3);
    return false;
  }
  const days = tdbSeconds / SECONDS_PER_DAY;
  const T = days / DAYS_PER_CENTURY;
  const { raDeg, decDeg, primeMeridianDeg: w, terms } = spin;
  let ra = raDeg[0] + raDeg[1] * T;
  let dec = decDeg[0] + decDeg[1] * T;
  let meridian = w[0] + (w[1] + w[2] * days) * days;
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    if (term === undefined) break;
    const angle = (term[0] + (term[1] + term[2] * T) * T) * DEG;
    const sin = Math.sin(angle);
    ra += term[3] * sin;
    dec += term[4] * Math.cos(angle);
    meridian += term[5] * sin;
  }
  out[offset] = ra;
  out[offset + 1] = dec;
  out[offset + 2] = meridian;
  return true;
}

/**
 * The rotation from J2000 equatorial axes to the body's own (+x at longitude 0, +z north), as rows.
 * Throws if the body has no IAU model or the time is not finite.
 */
export function orientationJ2000(id: BodyId, tdbSeconds: number): Mat3Rows {
  const angles = new Float64Array(3);
  if (!writePoleAndMeridianDeg(id, tdbSeconds, angles, 0)) {
    throw new Error(`"${id}" has no rotation model`);
  }
  const [ra = NaN, dec = NaN, meridian = NaN] = angles;
  return poleAndMeridian(ra, dec, meridian);
}

/** Unit vector to the north pole, J2000 equatorial; null where no pole is known. Throws on a bad time. */
export function poleDirectionJ2000(
  id: BodyId,
  tdbSeconds: number,
): readonly [number, number, number] | null {
  const { spin } = getBody(id);
  requireFinite('tdbSeconds', tdbSeconds);
  let ra: number;
  let dec: number;
  if (spin.kind === 'iau') {
    const angles = new Float64Array(3);
    writePoleAndMeridianDeg(id, tdbSeconds, angles, 0);
    [ra = 0, dec = 0] = angles;
  } else if (spin.poleRaDecDeg !== null) {
    [ra, dec] = spin.poleRaDecDeg;
  } else {
    return null;
  }
  const cosDec = Math.cos(dec * DEG);
  return [cosDec * Math.cos(ra * DEG), cosDec * Math.sin(ra * DEG), Math.sin(dec * DEG)];
}

/**
 * Planetocentric latitude of the Sun, degrees, for a body at `heliocentricKm` (J2000 equatorial).
 * Null where no pole is known. Throws on the zero vector, which is the Sun itself.
 */
export function subSolarLatitudeDeg(
  id: BodyId,
  tdbSeconds: number,
  heliocentricKm: readonly [number, number, number],
): number | null {
  requireDirection('heliocentricKm', heliocentricKm);
  const pole = poleDirectionJ2000(id, tdbSeconds);
  if (pole === null) return null;
  const [x, y, z] = heliocentricKm;
  const towardsSun = -(pole[0] * x + pole[1] * y + pole[2] * z) / Math.hypot(x, y, z);
  return Math.asin(Math.max(-1, Math.min(1, towardsSun))) / DEG;
}

/**
 * Planetodetic latitude (the angle of the surface normal) for a planetocentric one, degrees, on the
 * body's ellipsoid of revolution: tan(detic) = (a/c)² tan(centric). Throws for a body whose equator
 * is not a circle, where the answer would depend on longitude.
 */
export function planetodeticLatitudeDeg(id: BodyId, planetocentricDeg: number): number {
  requireInRange('planetocentricDeg', planetocentricDeg, -90, 90);
  const [a, b, c] = semiAxesKm(id);
  if (a !== b) throw new Error(`the equator of "${id}" is not a circle`);
  const lat = planetocentricDeg * DEG;
  return Math.atan2(a * a * Math.sin(lat), c * c * Math.cos(lat)) / DEG;
}

/** East-positive longitude in [0, 360) for a west-positive one. */
export function eastFromWestLongitudeDeg(westDeg: number): number {
  requireFinite('westDeg', westDeg);
  return ((-westDeg % 360) + 360) % 360;
}
