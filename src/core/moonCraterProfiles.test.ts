import { describe, expect, it } from 'vitest';
import { MOON_LANDMARKS } from './landmarks/moon';
import {
  CLAVIUS_CHAIN,
  MOON_NAMED_CRATERS,
  MOON_RAY_CRATERS,
  MOON_REFERENCE_RADIUS_KM,
  moonCraterProfileKm,
  moonNamedCraterHeightKm,
} from './moonCraterProfiles';
import { angularDistanceRad, dirFromLonLatDeg } from './proceduralNoiseCpu';

describe('named lunar crater profiles', () => {
  it('builds a CPU profile for every named crater and samples its relief', () => {
    const catalogueCraters = MOON_LANDMARKS.filter((landmark) => landmark.kind === 'crater');
    expect(MOON_NAMED_CRATERS.map((crater) => crater.name)).toEqual(
      catalogueCraters.map((crater) => crater.name),
    );
    for (const landmark of catalogueCraters) {
      expect(MOON_NAMED_CRATERS.find((crater) => crater.name === landmark.name)?.diameterKm).toBe(
        landmark.diameterKm,
      );
    }

    const tycho = dirFromLonLatDeg(-11.22, -43.3);
    expect(moonNamedCraterHeightKm(...tycho)).toBeLessThan(0);
    expect(moonNamedCraterHeightKm(0, 0, 1)).toBe(0);
  });

  it('uses IAU crater diameters for the physical rim radii', () => {
    const tychoLandmark = MOON_LANDMARKS.find((landmark) => landmark.name === 'Tycho');
    const tycho = MOON_NAMED_CRATERS.find((crater) => crater.name === 'Tycho');
    expect(tychoLandmark).toBeDefined();
    expect(tycho?.diameterKm).toBe(tychoLandmark?.diameterKm);
    expect(tycho?.angularRadiusRad).toBeCloseTo(
      (tychoLandmark?.diameterKm ?? 0) / (2 * MOON_REFERENCE_RADIUS_KM),
      12,
    );
    expect(tycho?.outerRadiusCos).toBeCloseTo(
      Math.cos((tycho?.angularRadiusRad ?? 0) * (tycho?.outerRadius ?? 0)),
      12,
    );
    expect(tycho?.angularRadiusRad).not.toBe(tycho?.rayAngularRadiusRad);
  });

  it('keeps the existing four bright-ray craters and their visual reach', () => {
    expect(MOON_RAY_CRATERS.map((crater) => crater.name)).toEqual([
      'Tycho',
      'Copernicus',
      'Kepler',
      'Aristarchus',
    ]);
    expect(MOON_RAY_CRATERS.map((crater) => crater.rayAngularRadiusRad)).toEqual([
      0.042, 0.046, 0.024, 0.026,
    ]);
  });

  it('has a raised terraced wall, age degradation, and distinct peak morphology', () => {
    const tycho = MOON_NAMED_CRATERS.find((crater) => crater.name === 'Tycho');
    const clavius = MOON_NAMED_CRATERS.find((crater) => crater.name === 'Clavius');
    const kepler = MOON_NAMED_CRATERS.find((crater) => crater.name === 'Kepler');
    expect(tycho).toBeDefined();
    expect(clavius).toBeDefined();
    expect(kepler).toBeDefined();

    expect(moonCraterProfileKm(0.63, tycho!)).toBeGreaterThan(moonCraterProfileKm(0.55, tycho!));
    expect(moonCraterProfileKm(0, tycho!) / tycho!.depthKm).toBeGreaterThan(
      moonCraterProfileKm(0, kepler!) / kepler!.depthKm,
    );
    expect(clavius!.age).toBe('degraded');
    expect(moonCraterProfileKm(0, clavius!)).toBeGreaterThan(moonCraterProfileKm(0, tycho!));
  });

  it('peaks at the rim and remains continuous at every outer cutoff', () => {
    for (const crater of [...MOON_NAMED_CRATERS, ...CLAVIUS_CHAIN]) {
      const rimHeight = moonCraterProfileKm(1, crater);
      expect(rimHeight).toBeGreaterThan(moonCraterProfileKm(0.999, crater));
      expect(rimHeight).toBeGreaterThan(moonCraterProfileKm(1.001, crater));

      const justInside = moonCraterProfileKm(crater.outerRadius - 1e-5, crater);
      expect(Math.abs(justInside)).toBeLessThan(crater.depthKm * 1e-8);
      expect(moonCraterProfileKm(crater.outerRadius, crater)).toBe(0);
      expect(moonCraterProfileKm(crater.outerRadius + 1e-5, crater)).toBe(0);
    }
  });

  it('places a curved chain of secondary craters inside Clavius', () => {
    const clavius = dirFromLonLatDeg(-14.73, -58.62);
    expect(CLAVIUS_CHAIN.map((crater) => crater.name)).toEqual([
      'Clavius C',
      'Clavius D',
      'Clavius N',
      'Clavius J',
      'Clavius K',
    ]);
    for (const crater of CLAVIUS_CHAIN) {
      expect(angularDistanceRad(...clavius, ...crater.dir)).toBeLessThan(
        (231 / 2 / MOON_REFERENCE_RADIUS_KM) * 0.9,
      );
    }
    expect(new Set(CLAVIUS_CHAIN.map((crater) => crater.dir.join(','))).size).toBe(
      CLAVIUS_CHAIN.length,
    );
  });
});
