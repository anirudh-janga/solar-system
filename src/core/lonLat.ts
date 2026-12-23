// Longitude and latitude to a body-fixed direction. Pure TypeScript.

/** Unit vector from east-positive longitude and planetocentric latitude (degrees). */
export function dirFromLonLatDeg(
  lonDeg: number,
  latDeg: number,
): readonly [number, number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const c = Math.cos(lat);
  return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)];
}
