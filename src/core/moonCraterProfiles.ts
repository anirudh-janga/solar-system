// Named lunar impact structures for CPU terrain displacement. Coordinates and diameters come
// from the compact IAU catalogue; morphology is intentionally lightweight and allocation-free
// at evaluation time.
import { deepFreeze } from './immutable';
import { MOON_LANDMARKS } from './landmarks/moon';
import { dirFromLonLatDeg, smoothstepCpu } from './proceduralNoiseCpu';

export const MOON_REFERENCE_RADIUS_KM = 1737.4;

export type CraterAge = 'fresh' | 'mature' | 'degraded';

export interface MoonCraterProfile {
  readonly name: string;
  readonly dir: readonly [number, number, number];
  readonly diameterKm: number;
  readonly angularRadiusRad: number;
  /** Legacy visual ray reach, kept separate from the physical crater rim radius. */
  readonly rayAngularRadiusRad: number;
  readonly depthKm: number;
  readonly age: CraterAge;
  readonly hasCentralPeak: boolean;
  readonly hasRays: boolean;
  readonly outerRadius: number;
  readonly outerRadiusCos: number;
}

interface Morphology {
  readonly age: CraterAge;
  readonly peak?: boolean;
  readonly rays?: boolean;
}

const MORPHOLOGY: Readonly<Record<string, Morphology>> = {
  Tycho: { age: 'fresh', peak: true, rays: true },
  Copernicus: { age: 'fresh', peak: true, rays: true },
  Kepler: { age: 'fresh', peak: false, rays: true },
  Aristarchus: { age: 'fresh', peak: true, rays: true },
  Theophilus: { age: 'mature', peak: true },
  Albategnius: { age: 'mature', peak: true },
  Clavius: { age: 'degraded', peak: false },
  Plato: { age: 'mature', peak: false },
  Archimedes: { age: 'mature', peak: false },
  Eratosthenes: { age: 'mature', peak: true },
  Ptolemaeus: { age: 'degraded', peak: false },
  Alphonsus: { age: 'mature', peak: true },
  Arzachel: { age: 'mature', peak: true },
  Grimaldi: { age: 'degraded', peak: false },
  Langrenus: { age: 'mature', peak: true },
  Petavius: { age: 'mature', peak: true },
  Tsiolkovskiy: { age: 'mature', peak: true },
  Korolev: { age: 'degraded', peak: false },
  Hertzsprung: { age: 'degraded', peak: false },
  Apollo: { age: 'degraded', peak: false },
  Shackleton: { age: 'fresh', peak: false },
  'Von Kármán': { age: 'degraded', peak: false },
};

const LEGACY_RAY_RADII: Readonly<Record<string, number>> = {
  Tycho: 0.042,
  Copernicus: 0.046,
  Kepler: 0.024,
  Aristarchus: 0.026,
};

const TERRACE_RADII = [0.63, 0.79] as const;

function nominalDepthKm(diameterKm: number, age: CraterAge): number {
  const ratio = diameterKm < 15 ? 0.14 : diameterKm < 40 ? 0.09 : diameterKm < 100 ? 0.055 : 0.025;
  const erosion = age === 'fresh' ? 1 : age === 'mature' ? 0.84 : 0.62;
  return diameterKm * ratio * erosion;
}

function profile(
  name: string,
  dir: readonly [number, number, number],
  diameterKm: number,
  morphology: Morphology = { age: diameterKm > 100 ? 'degraded' : 'mature' },
): MoonCraterProfile {
  const angularRadiusRad = diameterKm / 2 / MOON_REFERENCE_RADIUS_KM;
  const outerRadius = morphology.age === 'fresh' ? 1.42 : morphology.age === 'mature' ? 1.32 : 1.2;
  return {
    name,
    dir,
    diameterKm,
    angularRadiusRad,
    rayAngularRadiusRad: LEGACY_RAY_RADII[name] ?? angularRadiusRad,
    depthKm: nominalDepthKm(diameterKm, morphology.age),
    age: morphology.age,
    hasCentralPeak: morphology.peak ?? false,
    hasRays: morphology.rays ?? false,
    outerRadius,
    outerRadiusCos: Math.cos(angularRadiusRad * outerRadius),
  };
}

/** IAU named crater profiles, using catalogue diameters rather than display-tuned radii. */
export const MOON_NAMED_CRATERS: readonly MoonCraterProfile[] = deepFreeze(
  MOON_LANDMARKS.filter((landmark) => landmark.kind === 'crater').map((landmark) =>
    profile(
      landmark.name,
      dirFromLonLatDeg(landmark.lonDeg, landmark.latDeg),
      landmark.diameterKm,
      MORPHOLOGY[landmark.name],
    ),
  ),
);

function offsetDirection(
  lonDeg: number,
  latDeg: number,
  eastRad: number,
  northRad: number,
): readonly [number, number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const centre = dirFromLonLatDeg(lonDeg, latDeg);
  const east = [-Math.sin(lon), Math.cos(lon), 0] as const;
  const north = [
    -Math.sin(lat) * Math.cos(lon),
    -Math.sin(lat) * Math.sin(lon),
    Math.cos(lat),
  ] as const;
  const distance = Math.hypot(eastRad, northRad);
  if (distance === 0) return centre;
  const tangentScale = Math.sin(distance) / distance;
  const x =
    centre[0] * Math.cos(distance) + (east[0] * eastRad + north[0] * northRad) * tangentScale;
  const y =
    centre[1] * Math.cos(distance) + (east[1] * eastRad + north[1] * northRad) * tangentScale;
  const z =
    centre[2] * Math.cos(distance) + (east[2] * eastRad + north[2] * northRad) * tangentScale;
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

const CLAVIUS_SECONDARIES = [
  { name: 'Clavius C', diameterKm: 21, eastRad: 0.03, northRad: 0.029 },
  { name: 'Clavius D', diameterKm: 28, eastRad: 0.046, northRad: 0.012 },
  { name: 'Clavius N', diameterKm: 13, eastRad: 0.041, northRad: -0.009 },
  { name: 'Clavius J', diameterKm: 12, eastRad: 0.023, northRad: -0.027 },
  { name: 'Clavius K', diameterKm: 11, eastRad: 0.001, northRad: -0.034 },
] as const;

/**
 * A compact curved chain of secondary craters on Clavius's floor. Their local offsets and
 * diameters are approximate synthetic placements, not measured IAU satellite-crater coordinates.
 */
export const CLAVIUS_CHAIN: readonly MoonCraterProfile[] = deepFreeze(
  CLAVIUS_SECONDARIES.map((crater) =>
    profile(
      crater.name,
      offsetDirection(-14.73, -58.62, crater.eastRad, crater.northRad),
      crater.diameterKm,
      { age: 'mature', peak: false },
    ),
  ),
);

const ALL_CRATERS = [...MOON_NAMED_CRATERS, ...CLAVIUS_CHAIN];

/** The four young bright-ray systems used by the existing TSL ejecta-ray shader. */
export const MOON_RAY_CRATERS: readonly MoonCraterProfile[] = deepFreeze(
  MOON_NAMED_CRATERS.filter((crater) => crater.hasRays),
);

/**
 * Terraced, age-adjusted impact profile in kilometres. `r` is angular distance divided by
 * the crater's angular radius (1 is the rim crest).
 */
export function moonCraterProfileKm(r: number, crater: MoonCraterProfile): number {
  if (r >= crater.outerRadius) return 0;

  const fresh = crater.age === 'fresh';
  const degraded = crater.age === 'degraded';
  const erosion = fresh ? 1 : degraded ? 0.48 : 0.76;
  const bowlEdge = degraded ? 0.9 : 0.96;
  const bowlR = Math.min(r / bowlEdge, 1);
  let height = r < bowlEdge ? -crater.depthKm * erosion * (1 - bowlR * bowlR) : 0;

  // Two broad wall benches give complex craters a stepped, rather than conical, interior.
  const terraceStrength = degraded ? 0.035 : fresh ? 0.085 : 0.07;
  const terraceWidth = degraded ? 0.115 : 0.075;
  for (const terraceRadius of TERRACE_RADII) {
    const terrace = 1 - smoothstepCpu(terraceRadius, terraceRadius + terraceWidth, r);
    const shelf = smoothstepCpu(terraceRadius - terraceWidth, terraceRadius, r);
    height += crater.depthKm * erosion * terraceStrength * terrace * shelf;
  }

  const rimWidth = degraded ? 0.12 : fresh ? 0.055 : 0.08;
  const rim = smoothstepCpu(1 - rimWidth, 1, r) * (1 - smoothstepCpu(1, 1 + rimWidth, r));
  const apronWidth = Math.min(0.055, (crater.outerRadius - 1) * 0.35);
  const apronPeak = 1 + apronWidth;
  const apron =
    smoothstepCpu(1, apronPeak, r) * (1 - smoothstepCpu(apronPeak, crater.outerRadius, r));
  height += crater.depthKm * (fresh ? 0.2 : degraded ? 0.07 : 0.13) * rim;
  height += crater.depthKm * (fresh ? 0.035 : 0.012) * apron;

  if (crater.hasCentralPeak) {
    const peak = 1 - smoothstepCpu(0.06, 0.19, r);
    height += crater.depthKm * (fresh ? 0.42 : 0.3) * peak;
  }
  return height;
}

/** Sum overlapping named crater relief at a unit-sphere direction (km). */
export function moonNamedCraterHeightKm(dx: number, dy: number, dz: number): number {
  let height = 0;
  for (const crater of ALL_CRATERS) {
    const cosAngle = dx * crater.dir[0] + dy * crater.dir[1] + dz * crater.dir[2];
    if (cosAngle < crater.outerRadiusCos) continue;
    const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
    const r = angle / crater.angularRadiusRad;
    if (r < crater.outerRadius) height += moonCraterProfileKm(r, crater);
  }
  return height;
}
