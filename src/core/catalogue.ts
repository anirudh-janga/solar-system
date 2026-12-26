// Checks the body catalogue as it is built, so that a mistyped value stops the app at start and
// whoever holds a descriptor can trust it. Internal to core/.
import type { BodyDescriptor } from './bodies';
import { deepFreeze } from './immutable';
import { requireCount, requireFinite, requireInRange, requirePositive } from './validate';

function checkShape({ id, shape }: BodyDescriptor): void {
  switch (shape.kind) {
    case 'sphere':
      return requirePositive(`${id} radiusKm`, shape.radiusKm);
    case 'oblate':
      requirePositive(`${id} polarKm`, shape.polarKm);
      return requireInRange(
        `${id} equatorialKm`,
        shape.equatorialKm,
        shape.polarKm,
        Number.MAX_VALUE,
      );
    case 'triaxial':
      for (const axis of shape.semiAxesKm) requirePositive(`${id} semiAxesKm`, axis);
  }
}

function checkSpin({ id, spin }: BodyDescriptor): void {
  const pole = spin.kind === 'iau' ? ([spin.raDeg[0], spin.decDeg[0]] as const) : spin.poleRaDecDeg;
  if (pole !== null) {
    requireInRange(`${id} pole right ascension`, pole[0], 0, 360);
    requireInRange(`${id} pole declination`, pole[1], -90, 90);
  }
  if (spin.kind === 'partial') {
    if (spin.periodHours !== null) requirePositive(`${id} periodHours`, spin.periodHours);
    return;
  }
  const numbers = [spin.raDeg, spin.decDeg, spin.primeMeridianDeg, ...spin.terms].flat();
  for (const value of numbers) requireFinite(`${id} rotation model`, value);
}

function checkBrightness({ id, geometricAlbedo, peakReflectance }: BodyDescriptor): void {
  if (geometricAlbedo !== null) {
    const { value, uncertainty } = geometricAlbedo;
    const [darkest, brightest] = typeof value === 'number' ? [value, value] : value;
    requirePositive(`${id} geometricAlbedo`, darkest);
    // Above 1 is real: Enceladus reflects strongly back towards the Sun.
    requireInRange(`${id} geometricAlbedo`, brightest, darkest, 2);
    if (uncertainty !== null) requirePositive(`${id} albedo uncertainty`, uncertainty);
  }
  if (peakReflectance !== null) requirePositive(`${id} peak I/F`, peakReflectance.iOverF);
}

/**
 * The bodies by id, in order, frozen. Throws on a duplicate id or NAIF id, a parent that is not
 * listed before its child, or a value outside its physical range.
 */
export function buildCatalogue(
  bodies: readonly BodyDescriptor[],
): ReadonlyMap<string, BodyDescriptor> {
  const byId = new Map<string, BodyDescriptor>();
  const naifIds = new Set<number>();
  for (const body of bodies) {
    const { id, naifId, kind, parent, gmKm3PerS2 } = body;
    if (byId.has(id)) throw new Error(`duplicate body "${id}"`);
    requireCount(`${id} naifId`, naifId);
    if (naifIds.has(naifId)) throw new Error(`${id} repeats NAIF id ${naifId}`);
    if ((parent === null) !== (kind === 'star')) {
      throw new Error(`${id}: a star has no parent, and everything else has one`);
    }
    if (parent !== null && !byId.has(parent)) {
      throw new Error(`${id} is listed before its parent "${parent}"`);
    }
    if (gmKm3PerS2 !== null) requirePositive(`${id} gmKm3PerS2`, gmKm3PerS2);
    checkShape(body);
    checkSpin(body);
    checkBrightness(body);
    naifIds.add(naifId);
    byId.set(id, deepFreeze(body));
  }
  return byId;
}
