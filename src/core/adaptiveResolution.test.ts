import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from './adaptiveResolution';

/** Run `seconds` of frames whose length depends on the resolution; returns the changes made. */
function run(
  adaptive: AdaptiveResolution,
  clock: { ms: number },
  seconds: number,
  frameMs: (scale: number) => number,
): number {
  let changes = 0;
  const end = clock.ms + seconds * 1000;
  while (clock.ms < end) {
    clock.ms += frameMs(adaptive.scale);
    if (adaptive.frame(clock.ms)) changes++;
  }
  return changes;
}

/** A 60 Hz screen: work of `full` ms at full resolution, falling with the pixels drawn. */
const gpu =
  (full: number) =>
  (scale: number): number =>
    Math.max(1000 / 60, full * scale * scale);

describe('AdaptiveResolution', () => {
  it('leaves a fast device at full resolution', () => {
    const adaptive = new AdaptiveResolution();
    expect(run(adaptive, { ms: 0 }, 60, gpu(10))).toBe(0);
    expect(adaptive.scale).toBe(1);
  });

  it('steps down until frames are on time, and then rarely tries more', () => {
    const adaptive = new AdaptiveResolution();
    const clock = { ms: 0 };
    run(adaptive, clock, 4, gpu(30));
    expect(gpu(30)(adaptive.scale)).toBeLessThan(19.5);
    let late = 0;
    let frames = 0;
    run(adaptive, clock, 120, (scale) => {
      const ms = gpu(30)(scale);
      frames++;
      if (ms > 19.5) late++;
      return ms;
    });
    expect(late / frames).toBeLessThan(0.04);
  });

  it('returns to full resolution when the load goes away', () => {
    const adaptive = new AdaptiveResolution();
    const clock = { ms: 0 };
    run(adaptive, clock, 6, gpu(40));
    expect(adaptive.scale).toBeLessThan(0.8);
    run(adaptive, clock, 60, gpu(8));
    expect(adaptive.scale).toBe(1);
  });

  it('gives resolution back when a 30 Hz cap, not the pixels, sets the pace', () => {
    const adaptive = new AdaptiveResolution();
    const clock = { ms: 0 };
    run(adaptive, clock, 10, () => 1000 / 30);
    expect(adaptive.scale).toBe(1);
    expect(run(adaptive, clock, 60, () => 1000 / 30)).toBe(0);
  });

  it('ignores the gap a hidden tab leaves', () => {
    const adaptive = new AdaptiveResolution();
    const clock = { ms: 0 };
    run(adaptive, clock, 1, gpu(10));
    clock.ms += 60_000;
    expect(run(adaptive, clock, 5, gpu(10))).toBe(0);
  });
});
