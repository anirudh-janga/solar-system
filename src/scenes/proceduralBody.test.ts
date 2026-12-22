import { describe, expect, it } from 'vitest';
import { createDisplacedBodyGeometry } from './proceduralBody';

describe('createDisplacedBodyGeometry', () => {
  it('produces finite positions, unit normals, and seamless ±180° meridian normals', () => {
    const w = 32;
    const h = 16;
    const { geometry, minHeightKm, maxHeightKm } = createDisplacedBodyGeometry(
      [1000, 1000, 990],
      w,
      h,
      (dx, dy, dz) => Math.sin(dx * 5) * Math.cos(dy * 5) * 10 + dz * 4,
    );

    expect(minHeightKm).toBeLessThan(0);
    expect(maxHeightKm).toBeGreaterThan(0);

    const pos = geometry.getAttribute('position');
    const norm = geometry.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      expect(Number.isFinite(pos.getX(i))).toBe(true);
      expect(Number.isFinite(pos.getY(i))).toBe(true);
      expect(Number.isFinite(pos.getZ(i))).toBe(true);
      const nl = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      expect(nl).toBeCloseTo(1, 5);
    }

    // Seam column 0 and column w must share identical welded normals
    const stride = w + 1;
    for (let row = 1; row < h; row++) {
      const a = row * stride;
      const b = row * stride + w;
      expect(norm.getX(a)).toBeCloseTo(norm.getX(b), 6);
      expect(norm.getY(a)).toBeCloseTo(norm.getY(b), 6);
      expect(norm.getZ(a)).toBeCloseTo(norm.getZ(b), 6);
    }
  });
});
