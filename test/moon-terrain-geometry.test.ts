import { describe, expect, it } from 'vitest';
import { createMoonTerrainGeometry } from '../src/scenes/moonTerrainGeometry';

describe('camera-centred Moon terrain geometry', () => {
  it('creates one closed, indexed sphere with cached radial displacement and finite normals', () => {
    let heightSamples = 0;
    const { geometry, maxHeightKm } = createMoonTerrainGeometry(100, [1, 0, 0], (x, y, z) => {
      heightSamples++;
      return 2 + x * 0.5 + y * 0.25 + z * 0.125;
    });
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const indices = geometry.getIndex();

    expect(indices).not.toBeNull();
    expect(positions.count).toBe(heightSamples);
    expect(positions.count).toBeGreaterThan(40_000);
    expect(indices?.count).toBeGreaterThan(250_000);
    expect(maxHeightKm).toBeGreaterThan(2.5);
    expect(maxHeightKm).toBeLessThan(2.6);

    for (let vertex = 0; vertex < positions.count; vertex++) {
      const x = positions.getX(vertex);
      const y = positions.getY(vertex);
      const z = positions.getZ(vertex);
      const normalLength = Math.hypot(
        normals.getX(vertex),
        normals.getY(vertex),
        normals.getZ(vertex),
      );
      expect(Math.hypot(x, y, z)).toBeGreaterThan(100);
      expect(Number.isFinite(normalLength)).toBe(true);
      expect(normalLength).toBeCloseTo(1, 4);
      expect(
        x * normals.getX(vertex) + y * normals.getY(vertex) + z * normals.getZ(vertex),
      ).toBeGreaterThan(0);
    }
  });

  it('uses shared ring vertices and a denser center than the horizon', () => {
    const { geometry } = createMoonTerrainGeometry(100, [0, 0, 1], () => 0);
    const positions = geometry.getAttribute('position');

    // The center vertex and its first ring are only 0.05° apart; outer rings widen to 2.5°.
    const firstRingRadius = Math.hypot(
      positions.getX(1) - positions.getX(0),
      positions.getY(1) - positions.getY(0),
      positions.getZ(1) - positions.getZ(0),
    );
    const horizonRingIndex = 1 + 200 * 192;
    const horizonNextRingIndex = horizonRingIndex + 192;
    const horizonSpacing = Math.hypot(
      positions.getX(horizonNextRingIndex) - positions.getX(horizonRingIndex),
      positions.getY(horizonNextRingIndex) - positions.getY(horizonRingIndex),
      positions.getZ(horizonNextRingIndex) - positions.getZ(horizonRingIndex),
    );
    expect(firstRingRadius).toBeLessThan(0.1);
    expect(horizonSpacing).toBeGreaterThan(firstRingRadius * 10);
  });
});
