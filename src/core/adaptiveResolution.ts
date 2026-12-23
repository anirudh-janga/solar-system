// Keeps the frame rate smooth by drawing fewer pixels when frames run late. It watches the time
// between frames, steps the resolution down while they are late, and steps back up when they have
// been on time for a while. Pure TypeScript.
//
// Lateness is not always the pixels' fault: iOS in Low Power Mode holds every page to 30 frames a
// second. If two steps down buy nothing, the resolution goes back up and stays there a while.

/** Resolution steps, as shares of the full pixel ratio. */
export const RESOLUTION_STEPS = [1, 0.85, 0.72, 0.6, 0.5] as const;

/** Frames averaged for each decision. */
const WINDOW = 30;
/** Mean frame time that counts as late, and as on time, ms: either side of 60 a second. */
const LATE_MS = 19.5;
const ON_TIME_MS = 17.5;
/** A gap this long is a hidden tab or a stall, not a frame. */
const GAP_MS = 250;
/** A step down must cut frame time by this share to have helped. */
const HELPED = 0.06;
/** On-time windows before trying a step up; doubled each time a step up turns out too much. */
const PATIENCE = 8;
const MOST_PATIENCE = 256;
/** Windows to leave things alone for, once resolution is known not to be the cause. */
const HOLD = 120;

// State indices. A typed array because fractional numbers in object fields allocate on every write.
const PREVIOUS = 0;
const SUM = 1;
const COUNT = 2;
const STEP = 3;
/** Mean frame time before the last step down, or 0. */
const BEFORE = 4;
const USELESS = 5;
const ON_TIME = 6;
const WAIT = 7;
const HELD = 8;
/** 1 while the last change was a step up still on trial. */
const TRIAL = 9;
/** Mean frame time when it last left full resolution. */
const FULL = 10;

export class AdaptiveResolution {
  readonly #s = new Float64Array(11);

  constructor() {
    this.#s[PREVIOUS] = -1;
    this.#s[WAIT] = PATIENCE;
  }

  /** The share of the full pixel ratio to draw at. */
  get scale(): number {
    return RESOLUTION_STEPS[this.#s[STEP] ?? 0] ?? 1;
  }

  /** Record a frame drawn at `time`, ms. True when `scale` has changed. Allocates nothing. */
  frame(time: number): boolean {
    const s = this.#s;
    const previous = s[PREVIOUS] ?? -1;
    s[PREVIOUS] = time;
    const interval = time - previous;
    if (previous < 0 || interval <= 0) return false;
    if (interval > GAP_MS) {
      s[SUM] = 0;
      s[COUNT] = 0;
      return false;
    }
    s[SUM] = (s[SUM] ?? 0) + interval;
    s[COUNT] = (s[COUNT] ?? 0) + 1;
    if ((s[COUNT] ?? 0) < WINDOW) return false;
    return this.#decide();
  }

  /** Judge a full window. Reads its sum from the state: a fractional argument could allocate. */
  #decide(): boolean {
    const s = this.#s;
    const mean = (s[SUM] ?? 0) / WINDOW;
    s[SUM] = 0;
    s[COUNT] = 0;
    if ((s[HELD] ?? 0) > 0) {
      s[HELD] = (s[HELD] ?? 0) - 1;
      return false;
    }
    const step = s[STEP] ?? 0;
    if (mean > LATE_MS) {
      s[ON_TIME] = 0;
      if (s[TRIAL] === 1) {
        // The last step up was too much: take it back, and wait longer before the next.
        s[TRIAL] = 0;
        s[WAIT] = Math.min(MOST_PATIENCE, (s[WAIT] ?? PATIENCE) * 2);
      } else if ((s[BEFORE] ?? 0) > 0) {
        s[USELESS] = mean > (s[BEFORE] ?? 0) * (1 - HELPED) ? (s[USELESS] ?? 0) + 1 : 0;
        // Each step down is judged once, even the last, which no further step follows.
        s[BEFORE] = 0;
        // Vsync can hide what one step gained, so ask too whether all of them together did nothing.
        if ((s[USELESS] ?? 0) >= 2 && mean > (s[FULL] ?? 0) * (1 - HELPED)) {
          s[USELESS] = 0;
          s[HELD] = HOLD;
          s[STEP] = 0;
          return true;
        }
      }
      if (step >= RESOLUTION_STEPS.length - 1) return false;
      if (step === 0) s[FULL] = mean;
      s[BEFORE] = mean;
      s[STEP] = step + 1;
      return true;
    }
    s[BEFORE] = 0;
    s[USELESS] = 0;
    s[ON_TIME] = mean < ON_TIME_MS ? (s[ON_TIME] ?? 0) + 1 : 0;
    if ((s[ON_TIME] ?? 0) >= 2) s[TRIAL] = 0;
    if (step === 0 || (s[ON_TIME] ?? 0) < (s[WAIT] ?? PATIENCE)) return false;
    s[ON_TIME] = 0;
    s[TRIAL] = 1;
    s[STEP] = step - 1;
    return true;
  }
}
