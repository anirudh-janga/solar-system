import { describe, expect, it } from 'vitest';
import { generateStarField } from './proceduralStars';

describe('procedural starfield', () => {
  it('is deterministic and produces valid unit vectors, positive flux, and linear RGB colours', () => {
    const a = generateStarField(1000, 12345);
    const b = generateStarField(1000, 12345);
    expect(a.count).toBe(b.count);
    expect(a.directions).toEqual(b.directions);
    expect(a.flux).toEqual(b.flux);
    expect(a.colours).toEqual(b.colours);

    for (let i = 0; i < a.count; i++) {
      const len = Math.hypot(
        a.directions[i * 3]!,
        a.directions[i * 3 + 1]!,
        a.directions[i * 3 + 2]!,
      );
      expect(len).toBeCloseTo(1, 5);
      expect(a.flux[i]!).toBeGreaterThan(0);
      expect(a.colours[i * 3]!).toBeGreaterThanOrEqual(0);
      expect(a.colours[i * 3 + 1]!).toBeGreaterThanOrEqual(0);
      expect(a.colours[i * 3 + 2]!).toBeGreaterThanOrEqual(0);
    }
  });

  it('includes iconic bright anchor stars (Sirius, Rigel, Betelgeuse)', () => {
    const field = generateStarField();
    expect(field.count).toBeGreaterThan(8000);
    const hrs = Array.from(field.hr);
    expect(hrs).toContain(2491); // Sirius
    expect(hrs).toContain(1713); // Rigel
    expect(hrs).toContain(2061); // Betelgeuse
  });
});
