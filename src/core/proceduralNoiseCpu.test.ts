import { describe, expect, it } from 'vitest';
import {
  angularDistanceRad,
  craterProfileCpu,
  dirFromLonLatDeg,
  fbm3Cpu,
  ridgedFbm3Cpu,
  valueNoise3Cpu,
} from './proceduralNoiseCpu';

describe('CPU procedural noise & landform primitives', () => {
  it('is deterministic and bounded', () => {
    for (let i = 0; i < 50; i++) {
      const x = Math.sin(i * 1.3) * 10;
      const y = Math.cos(i * 0.7) * 10;
      const z = Math.sin(i * 2.1) * 10;
      const v = valueNoise3Cpu(x, y, z);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(valueNoise3Cpu(x, y, z)).toBe(v);

      const f = fbm3Cpu(x, y, z, 5);
      expect(f).toBeGreaterThanOrEqual(-1);
      expect(f).toBeLessThanOrEqual(1);

      const r = ridgedFbm3Cpu(x, y, z, 4);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
  });

  it('produces crater bowl depression, raised rim, and zero outside ejecta', () => {
    expect(craterProfileCpu(0)).toBeLessThan(-0.7);
    expect(craterProfileCpu(1.0)).toBeGreaterThan(0.15);
    expect(craterProfileCpu(2.0)).toBe(0);
    expect(craterProfileCpu(0, true)).toBeGreaterThan(craterProfileCpu(0, false));
  });

  it('computes unit directions and great-circle distances accurately', () => {
    const a = dirFromLonLatDeg(0, 0);
    const b = dirFromLonLatDeg(90, 0);
    expect(Math.hypot(a[0], a[1], a[2])).toBeCloseTo(1, 12);
    expect(angularDistanceRad(a[0], a[1], a[2], b[0], b[1], b[2])).toBeCloseTo(Math.PI / 2, 12);
  });
});
