// The position writers run every frame, so they must not allocate. V8's sampling heap profiler
// attributes what they do, as in tools/perf/alloc.ts.
import { Session, type HeapProfiler } from 'node:inspector';
import { describe, expect, it } from 'vitest';
import {
  planetHeliocentricJ2000Km,
  writeHeliocentricPositionsKm,
  type HeliocentricId,
} from './ephemeris';
import { writePoleAndMeridianDeg } from './rotation';
import { createStateWriter, PLANETARY_SLICE, STATE_LENGTH } from './stateLayout';

const CALLS = 50_000;
/** Bytes between samples: small enough that one 12-byte number per call could not hide. */
const SAMPLING_INTERVAL = 64;

const IDS: readonly HeliocentricId[] = PLANETARY_SLICE.ids;

type ProfileNode = HeapProfiler.SamplingHeapProfileNode;

const totalBytes = (node: ProfileNode): number =>
  node.selfSize + node.children.reduce((sum, child) => sum + totalBytes(child), 0);

/**
 * Everything allocated in or below `measuredLoop`. The JIT inlines the function under test and
 * charges its allocations to its caller, so no filter on file names would do.
 */
const bytesInLoop = (node: ProfileNode): number =>
  node.callFrame.functionName === 'measuredLoop'
    ? totalBytes(node)
    : node.children.reduce((sum, child) => sum + bytesInLoop(child), 0);

/**
 * Fractional instants, as a running clock gives. A mixed array holds each number already boxed, so
 * that reading one does not itself allocate.
 */
const TIMES: readonly unknown[] = [
  null,
  ...Array.from({ length: CALLS }, (_, i) => i * 6000.1 + 0.37),
];

/** Bytes allocated over CALLS calls, after twice as many to warm the JIT up. */
function allocatedBytes(call: (tdbSeconds: number) => void): number {
  const session = new Session();
  session.connect();
  const measuredLoop = (): void => {
    for (let i = 0; i < CALLS; i++) call(TIMES[i + 1] as number);
  };
  measuredLoop();
  measuredLoop();
  let bytes = NaN;
  session.post('HeapProfiler.startSampling', {
    samplingInterval: SAMPLING_INTERVAL,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  } as HeapProfiler.StartSamplingParameterType);
  measuredLoop();
  session.post('HeapProfiler.stopSampling', (error, result) => {
    if (error === null) bytes = bytesInLoop(result.profile.head);
  });
  session.disconnect();
  return bytes;
}

/** Keeps the control's arrays alive, or the JIT would never allocate them. */
let sink: readonly number[] = [];

describe('allocation over repeated calls', () => {
  it('sees the array the old wrapper returns', () => {
    const bytes = allocatedBytes((t) => {
      sink = planetHeliocentricJ2000Km('mars', t);
    });
    expect(sink).toHaveLength(3);
    expect(bytes).toBeGreaterThan(CALLS * 16);
  });

  it('is 0 B for writeHeliocentricPositionsKm', () => {
    const out = new Float64Array(IDS.length * 3);
    expect(allocatedBytes((t) => writeHeliocentricPositionsKm(IDS, t, out))).toBe(0);
  });

  it('is 0 B for the whole state', () => {
    const state = new Float64Array(STATE_LENGTH);
    const write = createStateWriter({});
    expect(allocatedBytes((t) => write(t, state))).toBe(0);
  });

  it('is 0 B for writePoleAndMeridianDeg', () => {
    const out = new Float64Array(3);
    // Mars and the Moon have the longest lists of periodic terms.
    const call = (t: number): void => {
      writePoleAndMeridianDeg('mars', t, out, 0);
      writePoleAndMeridianDeg('moon', t, out, 0);
    };
    expect(allocatedBytes(call)).toBe(0);
  });
});
