import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  analyseWgsl,
  hashCalls,
  layoutOfType,
  WgslError,
  type EntryCost,
  type Range,
} from './wgsl-cost';

const HASHES = `
fn hash31(p : vec3<f32>) -> f32 { return fract(p.x); }
fn hash33(p : vec3<f32>) -> vec3<f32> { return fract(p); }
`;

/** A fragment shader around `body`, with `before` at module scope. */
function fragment(body: string, before = ''): EntryCost {
  const source = `${HASHES}${before}
@fragment fn main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
  let p = vec3<f32>(uv, 0.0);
  ${body}
  return vec4<f32>(0.0);
}`;
  const [entry] = analyseWgsl(source).entries;
  return entry!;
}

const hashes = (body: string, before = ''): Range => hashCalls(fragment(body, before).work);
const exactly = (n: number): Range => ({ min: n, max: n });

describe('layoutOfType', () => {
  it.each([
    ['f32', 4, 4],
    ['vec2<f32>', 8, 8],
    ['vec3<f32>', 12, 16],
    ['vec3f', 12, 16],
    ['vec4<u32>', 16, 16],
    ['mat3x3<f32>', 48, 16],
    ['mat4x4f', 64, 16],
    ['mat2x2<f32>', 16, 8],
    ['array<f32, 5>', 20, 4],
    ['array<vec3<f32>, 4>', 64, 16],
    ['array<array<vec2<f32>, 3>, 2u>', 48, 8],
    ['array<f32, 2 * (3 + 1)>', 32, 4],
  ])('%s takes %i bytes, aligned to %i', (type, size, align) => {
    expect(layoutOfType(type)).toEqual({ size, align });
  });

  it('refuses a type without a fixed size', () => {
    expect(() => layoutOfType('array<f32>')).toThrow(WgslError);
    expect(() => layoutOfType('texture_2d<f32>')).toThrow(WgslError);
  });
});

describe('storage', () => {
  it('packs a float behind a vec3 but not a vec3 behind a float', () => {
    const tight = 'var<private> a : vec3<f32>; var<private> b : f32;';
    const loose = 'var<private> b : f32; var<private> a : vec3<f32>;';
    expect(fragment('b = a.x;', tight).privateBytes).toEqual({ size: 16, padded: 16 });
    expect(fragment('b = a.x;', loose).privateBytes).toEqual({ size: 16, padded: 32 });
  });

  it('counts only private variables that the entry point can reach', () => {
    const source = `
var<private> both : vec4<f32>;
var<private> onlyVertex : array<vec4<f32>, 100>;
var<private> nobody : array<vec4<f32>, 1000>;
fn deep() -> vec4<f32> { return onlyVertex[0]; }
@vertex fn vs() -> @builtin(position) vec4<f32> { both = deep(); return both; }
@fragment fn fs() -> @location(0) vec4<f32> { return both; }`;
    const { entries } = analyseWgsl(source);
    expect(entries.map((e) => [e.stage, e.privateBytes.size])).toEqual([
      ['vertex', 1616],
      ['fragment', 16],
    ]);
  });

  it('does not take a local variable for the private one it hides', () => {
    const hidden = 'fn f() -> f32 { var big : f32 = 1.0; return big; }';
    const before = `var<private> big : array<f32, 500>; ${hidden}`;
    expect(fragment('_ = f();', before).privateBytes.size).toBe(0);
    // Read outside the block that hides it, it counts.
    expect(fragment('{ var big = 1.0; } _ = big[0];', before).privateBytes.size).toBe(2000);
    // `var big = big[0]` still reads the outer one.
    expect(fragment('var big : f32 = big[0];', before).privateBytes.size).toBe(2000);
  });

  it('attributes function storage to the function with the most, not to the sum', () => {
    const before = `
fn small() { var a : array<f32, 10>; }
fn large() { var a : array<vec4<f32>, 20>; { var b : vec4<f32>; } }`;
    const { largestFunction } = fragment('small(); large(); var c : f32;', before);
    expect(largestFunction).toEqual({ name: 'large', bytes: { size: 336, padded: 336 } });
  });

  it('reports a variable whose size it cannot tell', () => {
    expect(fragment('var a = hash33(p);').unknowns).toEqual(['main: size of variable a']);
    expect(fragment('var a = vec2<f32>(1.0, 2.0);').largestFunction.bytes.size).toBe(8);
  });
});

describe('work', () => {
  it('multiplies through nested functions and repeated calls', () => {
    const before = `
fn two(p : vec3<f32>) -> f32 { return hash31(p) + hash31(p + hash33(p)); }
fn six(p : vec3<f32>) -> f32 { return two(p) + two(p * 2.0); }`;
    const { work } = fragment('_ = six(p) + six(p) + hash31(p);', before);
    expect(work.hash31).toEqual(exactly(9));
    expect(work.hash33).toEqual(exactly(4));
  });

  it('follows functions declared after their caller', () => {
    const source = `
@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(late()); }
fn late() -> f32 { return hash31(vec3<f32>()); }
fn hash31(p : vec3<f32>) -> f32 { return p.x; }`;
    expect(hashCalls(analyseWgsl(source).entries[0]!.work)).toEqual(exactly(1));
  });

  it.each([
    ['for (var i : i32 = 0; i < 4; i++) { _ = hash31(p); }', 4],
    ['for (var i = 1u; i <= 4u; i += 1u) { _ = hash31(p); }', 4],
    ['for (var i = 10; i > 0; i -= 3) { _ = hash31(p); }', 4],
    ['for (var i = 0; i < 7; i = i + 2) { _ = hash31(p); }', 4],
    ['const n = 2 * 2; for (var i = 0; i < n; i++) { _ = hash31(p); }', 4],
    ['for (var i = 0; i < 0; i++) { _ = hash31(p); }', 0],
    ['for (var i = 0; i < 3; i++) { for (var j = 0; j < 5; j++) { _ = hash31(p); } }', 15],
  ])('counts a fixed loop exactly: %s', (body, count) => {
    expect(hashes(body)).toEqual(exactly(count));
  });

  it('counts a function called twice in a loop', () => {
    const twice = 'fn twice(p : vec3<f32>) -> f32 { return hash31(p) + hash31(-p); }';
    const body = 'for (var i = 0; i < 5; i++) { _ = twice(p) + twice(p.yzx); }';
    expect(hashes(body, twice)).toEqual(exactly(20));
  });

  it('gives a loop that may stop early a range', () => {
    const body = 'for (var i = 0; i < 8; i++) { _ = hash31(p); if (p.x > 0.5) { break; } }';
    expect(hashes(body)).toEqual({ min: 1, max: 8 });
  });

  it.each([
    'for (var i = 0; i < i32(p.x); i++) { _ = hash31(p); }',
    'for (var i = 0; i < 4; i++) { _ = hash31(p); i = 0; }',
    'var i = 0; while (i < 4) { _ = hash31(p); i++; }',
    'loop { _ = hash31(p); if (p.x > 0.5) { break; } }',
  ])('reports a loop it cannot bound, never zero: %s', (body) => {
    const cost = fragment(body);
    expect(hashCalls(cost.work).max).toBeNull();
    expect(cost.unknowns).toEqual([
      expect.stringMatching(/^main: .*loop without a constant length/),
    ]);
  });

  it('does not turn an unbounded loop without hashes into unbounded hashes', () => {
    const cost = fragment('_ = hash31(p); loop { if (sin(p.x) > 0.5) { break; } }');
    expect(hashCalls(cost.work)).toEqual(exactly(1));
    expect(cost.work.transcendental.max).toBeNull();
  });

  it('gives exclusive branches the lower and the higher cost, not the sum', () => {
    const three = 'hash31(p) + hash31(p) + hash31(p)';
    expect(hashes(`if (p.x > 0.5) { _ = ${three}; } else { _ = hash31(p); }`)).toEqual({
      min: 1,
      max: 3,
    });
    expect(hashes(`if (p.x > 0.5) { _ = ${three}; }`)).toEqual({ min: 0, max: 3 });
    expect(
      hashes(`if (p.x > 1.0) { _ = ${three}; } else if (p.y > 1.0) { _ = hash31(p); } else {}`),
    ).toEqual({ min: 0, max: 3 });
    expect(
      hashes(
        `switch i32(p.x) { case 0, 1: { _ = ${three}; } case 2 { _ = hash31(p); } default: { _ = hash31(p); } }`,
      ),
    ).toEqual({ min: 1, max: 3 });
  });

  it('treats what follows an early return, && and || as uncertain', () => {
    expect(hashes('if (p.x > 0.5) { return vec4<f32>(1.0); } _ = hash31(p);')).toEqual({
      min: 0,
      max: 1,
    });
    expect(hashes('let a = hash31(p) > 0.5 && hash31(p) > 0.2;')).toEqual({ min: 1, max: 2 });
  });

  it('evaluates both sides of select()', () => {
    expect(hashes('_ = select(hash31(p), hash31(-p), p.x > 0.5);')).toEqual(exactly(2));
  });

  it('keeps vertex and fragment work apart', () => {
    const source = `${HASHES}
@vertex fn vs(@location(0) p : vec3<f32>) -> @builtin(position) vec4<f32> { return vec4<f32>(hash33(p), 1.0); }
@fragment fn fs(@location(0) p : vec3<f32>) -> @location(0) vec4<f32> { return vec4<f32>(hash31(p) + hash31(p)); }`;
    const [vertex, frag] = analyseWgsl(source).entries;
    expect(hashCalls(vertex!.work)).toEqual(exactly(1));
    expect(hashCalls(frag!.work)).toEqual(exactly(2));
  });

  it('counts hashes written into their caller, and names three.js has renamed', () => {
    expect(fragment('let q = p + dot(p, p.yzx + 33.33);').work.inlineHash).toEqual(exactly(1));
    const renamed = 'fn hash33_1(p : vec3<f32>) -> vec3<f32> { return p + 33.33; }';
    expect(hashes('_ = hash33_1(p);', renamed)).toEqual(exactly(1));
  });

  it('counts textures, derivatives, transcendentals and roots', () => {
    const before =
      '@group(0) @binding(0) var t : texture_2d<f32>; @group(0) @binding(1) var s : sampler;';
    const { work } = fragment(
      '_ = textureSample(t, s, uv) + textureLoad(t, vec2<i32>(0, 0), 0); _ = dpdx(p) + fwidth(p); _ = pow(p.x, 2.0) + exp(p.y); _ = normalize(p) * length(p);',
      before,
    );
    expect(work.textureCalls).toEqual(exactly(2));
    expect(work.derivatives).toEqual(exactly(2));
    expect(work.transcendental).toEqual(exactly(2));
    expect(work.roots).toEqual(exactly(2));
  });
});

describe('text it cannot follow', () => {
  it.each([
    ['an unclosed block', '@fragment fn main() {'],
    ['a missing semicolon', '@fragment fn main() { let a = 1 }'],
    ['a member name with a dot', 'struct S { a.b : f32 }; @fragment fn main() {}'],
    ['a character outside the grammar', '@fragment fn main() { let a = 1 # 2; }'],
    ['recursion', 'fn f() { f(); } @fragment fn main() { f(); }'],
    ['no entry point', 'fn f() {}'],
  ])('throws on %s', (_, source) => {
    expect(() => analyseWgsl(source)).toThrow(WgslError);
  });
});

/**
 * Shaders frozen on 2026-12-26 (commit 697a789), so that the analyser is tested on real three.js
 * output that does not change with the worlds. `planned` is what the project plan said before this
 * tool existed; `emitted` is what the shader text says.
 *
 * The plan's bytes charge 16 for every vec3. Its hashes charge 27 for a crater field, although the
 * code looks at 8 cells with 2 hashes each. The plan's Moon (268 hashes, 1,468 B) fits neither
 * rule, nor any commit from 148b026 to 697a789.
 */
describe('frozen shaders', () => {
  const read = (name: string): string =>
    readFileSync(join(import.meta.dirname, 'fixtures', 'wgsl', `${name}.wgsl`), 'utf8');
  const only = (name: string): EntryCost => analyseWgsl(read(name)).entries[0]!;
  /** Private bytes the way the plan counted them, the output struct left out. */
  const plannedBytes = (name: string): number =>
    [...read(name).matchAll(/^var<private> \w+ : (?:(f32)|(vec2)|(vec[34])|(mat4x4))/gm)].reduce(
      (sum, [, f32, vec2, vec34, mat4]) =>
        sum + (f32 ? 4 : vec2 ? 8 : vec34 ? 16 : mat4 ? 64 : NaN),
      0,
    );

  it.each([
    { name: 'moon', emitted: 588, noise: 59, craters: 7, direct: 4, size: 1572, padded: 1792 },
    { name: 'mars', emitted: 304, noise: 32, craters: 3, direct: 0, size: 384, padded: 432 },
    { name: 'earth', emitted: 216, noise: 27, craters: 0, direct: 0, size: 176, padded: 192 },
    { name: 'mercury', emitted: 520, noise: 47, craters: 9, direct: 0, size: 436, padded: 480 },
  ])('$name: $emitted hashes', ({ name, emitted, noise, craters, direct, size, padded }) => {
    const { work, privateBytes, unknowns } = only(name);
    expect(hashCalls(work)).toEqual(exactly(emitted));
    expect(work.gradNoise3D).toEqual(exactly(noise));
    expect(work.craterField3D).toEqual(exactly(craters));
    expect(noise * 8 + craters * 16 + direct).toBe(emitted);
    expect(privateBytes).toEqual({ size, padded });
    expect(unknowns).toEqual([]);
  });

  it.each([
    { name: 'mars', planned: 337, noise: 32, craters: 3, bytes: 412 },
    { name: 'earth', planned: 216, noise: 27, craters: 0, bytes: 184 },
    { name: 'mercury', planned: 619, noise: 47, craters: 9, bytes: 476 },
  ])('$name: explains the planned $planned', ({ name, planned, noise, craters, bytes }) => {
    expect(noise * 8 + craters * 27).toBe(planned);
    expect(plannedBytes(name)).toBe(bytes);
  });

  it('finds the inlined hashes and the oversized storage from before 148b026', () => {
    const { work, privateBytes } = only('mercury-before-148b026');
    expect(plannedBytes('mercury-before-148b026')).toBe(12_800);
    expect(privateBytes.size).toBe(9708);
    expect(privateBytes.padded).toBeGreaterThan(8192);
    expect(work.hash31.max).toBe(0);
    expect(work.inlineHash).toEqual(exactly(288));
  });

  it('has a relief band of two octaves (16 hashes) and one crater field (16)', () => {
    const calls = (body: string): number | null => {
      const source = read('moon').replace(/@fragment[\s\S]*$/, '');
      return hashCalls(analyseWgsl(`${source} @fragment fn main() { ${body} }`).entries[0]!.work)
        .max;
    };
    expect(calls('_ = craterField3D(vec3<f32>(1.0));')).toBe(16);
    expect(calls('_ = fbm3D_2(vec3<f32>(1.0));')).toBe(16);
  });

  it('keeps the vertex stage separate', () => {
    const vertex = only('moon.vertex');
    expect(vertex.stage).toBe('vertex');
    expect(hashCalls(vertex.work)).toEqual(exactly(0));
    expect(vertex.privateBytes).toEqual({ size: 172, padded: 176 });
  });
});
