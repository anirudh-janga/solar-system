// Static cost of a WGSL module: storage per address space, and work per invocation of each entry
// point, followed through the call graph. Pure: text in, numbers out, no three.js and no GPU.
//
// Work is a range, never one number: `min` is what every invocation does, `max` what none exceeds.
// A loop whose length is not a constant has no upper bound, and `max` is then null. It is reported
// as unbounded and never counted as zero.
//
// This is not a WGSL validator. It throws on what it cannot follow, but accepting a shader here
// does not mean that a browser will: `npm run shader:validate` asks a real one.

/** From 0 to unbounded. `max` null: there is no constant upper bound. */
export interface Range {
  readonly min: number;
  readonly max: number | null;
}

/** What one invocation does. */
export const WORK_KINDS = [
  'hash31',
  'hash33',
  'inlineHash',
  'valueNoise3D',
  'gradNoise3D',
  'craterField3D',
  'textureCalls',
  'derivatives',
  'transcendental',
  'roots',
  'operators',
] as const;
export type WorkKind = (typeof WORK_KINDS)[number];
export type Work = Readonly<Record<WorkKind, Range>>;

/** Bytes a set of variables takes. */
export interface StorageBytes {
  /** Sum of WGSL SizeOf: vec3<f32> counts 12. What the WGSL limit adds up. */
  readonly size: number;
  /** The same variables laid out like members of one struct, padding included. Never less. */
  readonly padded: number;
}

export interface EntryCost {
  readonly stage: 'vertex' | 'fragment' | 'compute';
  readonly name: string;
  /** var<private> that this entry point can reach. */
  readonly privateBytes: StorageBytes;
  /** The function, among those reachable, whose own variables take the most. */
  readonly largestFunction: { readonly name: string; readonly bytes: StorageBytes };
  readonly work: Work;
  /** Everything the analysis could not bound or size, in words. Empty when it is all known. */
  readonly unknowns: readonly string[];
}

export interface ModuleCost {
  readonly entries: readonly EntryCost[];
}

export class WgslError extends Error {
  override readonly name = 'WgslError';
}

// ---------------------------------------------------------------------------------------------
// Ranges

const ZERO: Range = { min: 0, max: 0 };
const ONE: Range = { min: 1, max: 1 };

function plus(a: Range, b: Range): Range {
  return { min: a.min + b.min, max: a.max === null || b.max === null ? null : a.max + b.max };
}

function times(a: Range, b: Range): Range {
  const max =
    a.max === 0 || b.max === 0 ? 0 : a.max === null || b.max === null ? null : a.max * b.max;
  return { min: a.min * b.min, max };
}

/** Either one or the other happens. */
function either(a: Range, b: Range): Range {
  return {
    min: Math.min(a.min, b.min),
    max: a.max === null || b.max === null ? null : Math.max(a.max, b.max),
  };
}

/** The sum of two ranges, for callers that add up several meshes. */
export const addRanges = plus;

/** How often each name is called (or, for `#operators`, each operator evaluated). */
type Tally = ReadonlyMap<string, Range>;
const NOTHING: Tally = new Map();

function combine(a: Tally, b: Tally, how: (x: Range, y: Range) => Range): Tally {
  const out = new Map<string, Range>();
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    out.set(name, how(a.get(name) ?? ZERO, b.get(name) ?? ZERO));
  }
  return out;
}

function scale(tally: Tally, by: Range): Tally {
  return new Map([...tally].map(([name, range]) => [name, times(range, by)]));
}

const MAYBE: Range = { min: 0, max: 1 };

// ---------------------------------------------------------------------------------------------
// Tokens

interface Token {
  readonly kind: 'name' | 'number' | 'mark' | 'end';
  readonly text: string;
  readonly at: number;
}

const TOKEN =
  /(\s+|\/\/[^\n]*)|((?:0[xX][\da-fA-F.]+(?:[pP][+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[iufh]?)|([\p{XID_Start}_][\p{XID_Continue}]*)|(->|\+\+|--|&&|\|\||[-+*/%&|^]=|[=!<>]=|[-+*/%&|^~!<>=.,;:@(){}[\]])/uy;

function removeBlockComments(source: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const pair = source.slice(i, i + 2);
    if (depth === 0 && pair === '//') {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? source.length : end;
      out += ' '.repeat(stop - i);
      i = stop - 1;
    } else if (pair === '/*') {
      depth++;
      out += '  ';
      i++;
    } else if (depth > 0 && pair === '*/') {
      depth--;
      out += '  ';
      i++;
    } else {
      out += depth === 0 || source[i] === '\n' ? (source[i] ?? '') : ' ';
    }
  }
  if (depth > 0) throw new WgslError('a block comment is never closed');
  return out;
}

function tokenize(source: string): Token[] {
  const text = removeBlockComments(source);
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (match === null) throw new WgslError(`${lineOf(text, at)}: unexpected "${text[at] ?? ''}"`);
    if (match[2] !== undefined) tokens.push({ kind: 'number', text: match[2], at });
    else if (match[3] !== undefined) tokens.push({ kind: 'name', text: match[3], at });
    else if (match[4] !== undefined) tokens.push({ kind: 'mark', text: match[4], at });
  }
  tokens.push({ kind: 'end', text: 'end of shader', at: text.length });
  return tokens;
}

function lineOf(source: string, at: number): string {
  return `line ${source.slice(0, at).split('\n').length}`;
}

// ---------------------------------------------------------------------------------------------
// Types

interface Layout {
  readonly size: number;
  readonly align: number;
}

const roundUp = (step: number, n: number): number => Math.ceil(n / step) * step;

const SCALAR_BYTES: Readonly<Record<string, number>> = { f32: 4, i32: 4, u32: 4, bool: 4, f16: 2 };
const SHORT_SCALAR: Readonly<Record<string, string>> = { f: 'f32', i: 'i32', u: 'u32', h: 'f16' };

function vectorLayout(n: number, scalarBytes: number): Layout {
  return { size: n * scalarBytes, align: (n === 3 ? 4 : n) * scalarBytes };
}

function matrixLayout(columns: number, rows: number, scalarBytes: number): Layout {
  const column = vectorLayout(rows, scalarBytes);
  return { size: columns * roundUp(column.align, column.size), align: column.align };
}

/** Names followed by a template list, `vec3<f32>`, rather than by a comparison. */
const TEMPLATED = /^(vec[234]|mat[234]x[234]|array|ptr|atomic|bitcast|texture_\w+|binding_array)$/;

/** WGSL SizeOf and AlignOf for a store type, such as `vec3<f32>` or `array<vec3<f32>, 4>`. */
export function layoutOfType(type: string): Layout {
  const parser = new Parser(type);
  return parser.typeOnly();
}

// ---------------------------------------------------------------------------------------------
// Builtins that are worth counting

const TRANSCENDENTAL = new Set(
  'sin cos tan asin acos atan atan2 sinh cosh tanh asinh acosh atanh exp exp2 log log2 pow'.split(
    ' ',
  ),
);
const ROOTS = new Set('sqrt inverseSqrt length distance normalize'.split(' '));
const DERIVATIVE = /^(dpdx|dpdy|fwidth)(Coarse|Fine)?$/;
const TEXTURE_READ = /^texture(Sample|Gather|Load)/;

/** The literal that marks a Hoskins hash written into its caller instead of called. */
const HASH_LITERAL = '33.33';
const HASH_FUNCTION = /^hash3[13](_\d+)?$/;

function workKindOf(name: string): WorkKind | null {
  // three.js renames a function that clashes: hash33 becomes hash33_1.
  const base = name.replace(/_\d+$/, '');
  switch (base) {
    case 'hash31':
    case 'hash33':
    case 'valueNoise3D':
    case 'gradNoise3D':
    case 'craterField3D':
      return base;
  }
  if (name === '#operators') return 'operators';
  if (name === '#inlineHash') return 'inlineHash';
  if (TEXTURE_READ.test(name)) return 'textureCalls';
  if (DERIVATIVE.test(name)) return 'derivatives';
  if (TRANSCENDENTAL.has(name)) return 'transcendental';
  if (ROOTS.has(name)) return 'roots';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Parser

/** How a statement can end other than by reaching the next one. */
interface Flow {
  readonly tally: Tally;
  readonly returns: boolean;
  readonly breaks: boolean;
  readonly continues: boolean;
}

const flowOf = (tally: Tally): Flow => ({ tally, returns: false, breaks: false, continues: false });
const leaves = (flow: Flow): boolean => flow.returns || flow.breaks || flow.continues;

/** `value` is known only for constant integers, which is all that a loop bound needs. */
interface Binding {
  readonly kind: 'private' | 'other';
  readonly value: number | null;
}

interface FunctionInfo {
  readonly name: string;
  readonly stage: EntryCost['stage'] | null;
  readonly tally: Tally;
  readonly locals: readonly Layout[];
  readonly privates: ReadonlySet<string>;
  readonly unknowns: readonly string[];
}

interface FunctionScratch {
  readonly name: string;
  readonly locals: Layout[];
  readonly privates: Set<string>;
  readonly unknowns: string[];
}

const ASSIGNMENT = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '++', '--']);
const OPERATORS = new Set(
  '+ - * / % & | ^ ~ ! < > <= >= == != && || += -= *= /= %= &= |= ^= ++ --'.split(' '),
);

class Parser {
  readonly #source: string;
  readonly #tokens: readonly Token[];
  #next = 0;
  readonly #types = new Map<string, Layout>();
  /** Innermost last. The first holds module scope. */
  readonly #scopes: Map<string, Binding>[] = [new Map()];
  readonly #privates = new Map<string, Layout | null>();
  readonly #functions = new Map<string, FunctionInfo>();

  constructor(source: string) {
    this.#source = source;
    this.#tokens = tokenize(source);
  }

  // -- token helpers

  #peek(ahead = 0): Token {
    const last = this.#tokens.length - 1;
    // The list always ends with an `end` token, so this index exists.
    return this.#tokens[Math.min(this.#next + ahead, last)] as Token;
  }

  #take(): Token {
    const token = this.#peek();
    this.#next++;
    return token;
  }

  #at(text: string): boolean {
    const token = this.#peek();
    return token.kind !== 'end' && token.text === text;
  }

  #accept(text: string): boolean {
    if (!this.#at(text)) return false;
    this.#next++;
    return true;
  }

  #expect(text: string): void {
    if (!this.#accept(text)) this.#fail(`expected "${text}", found "${this.#peek().text}"`);
  }

  #name(): string {
    const token = this.#take();
    if (token.kind !== 'name') this.#fail(`expected a name, found "${token.text}"`);
    return token.text;
  }

  #fail(problem: string): never {
    throw new WgslError(`${lineOf(this.#source, this.#peek().at)}: ${problem}`);
  }

  // -- module scope

  module(): ModuleCost {
    // WGSL lets declarations come in any order; a private variable or constant may follow its use.
    this.#declareModuleNames();
    while (this.#peek().kind !== 'end') this.#declaration();
    const entries = [...this.#functions.values()].filter((f) => f.stage !== null);
    if (entries.length === 0) this.#fail('the shader has no entry point');
    return { entries: entries.map((f) => this.#entryCost(f)) };
  }

  typeOnly(): Layout {
    const layout = this.#type();
    if (this.#peek().kind !== 'end') this.#fail('unexpected text after the type');
    if (layout === null) this.#fail('the type has no fixed size');
    return layout;
  }

  #declareModuleNames(): void {
    let depth = 0;
    const scope = this.#scopes[0] as Map<string, Binding>;
    for (let i = 0; i < this.#tokens.length; i++) {
      const text = (this.#tokens[i] as Token).text;
      if (text === '{' || text === '(') depth++;
      else if (text === '}' || text === ')') depth--;
      if (depth !== 0) continue;
      const after = (n: number): string => this.#tokens[i + n]?.text ?? '';
      if (text === 'var' && after(1) === '<' && after(2) === 'private') {
        scope.set(after(4), { kind: 'private', value: null });
      }
    }
  }

  #declaration(): void {
    if (this.#accept(';')) return;
    let stage: EntryCost['stage'] | null = null;
    while (this.#accept('@')) {
      const attribute = this.#name();
      if (attribute === 'vertex' || attribute === 'fragment' || attribute === 'compute') {
        stage = attribute;
      }
      if (this.#at('(')) this.#skipBrackets();
    }
    const word = this.#name();
    switch (word) {
      case 'enable':
      case 'requires':
      case 'diagnostic':
      case 'const_assert':
        while (!this.#accept(';')) this.#skipOne();
        return;
      case 'struct':
        return this.#struct();
      case 'alias': {
        const name = this.#name();
        this.#expect('=');
        const layout = this.#type();
        if (layout !== null) this.#types.set(name, layout);
        this.#expect(';');
        return;
      }
      case 'const':
      case 'override':
        return this.#constant(word === 'const');
      case 'var':
        return this.#moduleVar();
      case 'fn':
        return this.#function(stage);
      default:
        this.#fail(`unexpected "${word}"`);
    }
  }

  #struct(): void {
    const name = this.#name();
    this.#expect('{');
    let size = 0;
    let align = 1;
    let known = true;
    while (!this.#accept('}')) {
      let minSize = 0;
      let minAlign = 1;
      while (this.#accept('@')) {
        const attribute = this.#name();
        if (attribute === 'size' || attribute === 'align') {
          this.#expect('(');
          const value = this.#constantUntil(')');
          if (value === null) this.#fail(`@${attribute} needs a constant`);
          if (attribute === 'size') minSize = value;
          else minAlign = value;
        } else if (this.#at('(')) {
          this.#skipBrackets();
        }
      }
      this.#name();
      this.#expect(':');
      const member = this.#type();
      if (member === null) {
        known = false;
      } else {
        const memberAlign = Math.max(member.align, minAlign);
        size = roundUp(memberAlign, size) + Math.max(member.size, minSize);
        align = Math.max(align, memberAlign);
      }
      if (!this.#accept(',') && !this.#at('}')) this.#fail('expected "," or "}" in a struct');
    }
    this.#accept(';');
    if (known) this.#types.set(name, { size: roundUp(align, size), align });
  }

  #constant(isFixed: boolean): void {
    const name = this.#name();
    if (this.#accept(':')) this.#type();
    const value = this.#accept('=') ? this.#constantUntil(';') : (this.#expect(';'), null);
    // An override can change when the pipeline is made, so its default is not a bound.
    this.#bind(name, { kind: 'other', value: isFixed ? value : null });
  }

  #moduleVar(): void {
    const space = this.#accept('<') ? this.#name() : 'handle';
    while (space !== 'handle' && !this.#accept('>')) this.#skipOne();
    const name = this.#name();
    const layout = this.#variableLayout();
    if (this.#accept('=')) while (!this.#at(';')) this.#skipOne();
    this.#expect(';');
    if (space === 'private') this.#privates.set(name, layout);
    else this.#bind(name, { kind: 'other', value: null });
  }

  /** After a variable's name: its declared type, or the type its first value makes obvious. */
  #variableLayout(): Layout | null {
    if (this.#accept(':')) return this.#type();
    if (!this.#at('=')) return null;
    const start = this.#next;
    this.#next++;
    const token = this.#peek();
    let layout: Layout | null = null;
    if (token.kind === 'number' && [';', ')'].includes(this.#peek(1).text)) {
      layout = { size: 4, align: 4 };
    } else if (token.kind === 'name') {
      const isType =
        token.text in SCALAR_BYTES || this.#types.has(token.text) || TEMPLATED.test(token.text);
      if (isType) {
        const type = this.#type();
        // Only a lone constructor: `vec3<f32>( … ) * m` may have another type.
        if (type !== null && this.#at('(')) {
          this.#skipBrackets();
          if (this.#at(';')) layout = type;
        }
      }
    }
    this.#next = start;
    return layout;
  }

  /** Reads a type. Null when it has no fixed size known here (textures, runtime arrays). */
  #type(): Layout | null {
    const name = this.#name();
    const scalar = SCALAR_BYTES[name];
    if (scalar !== undefined) return { size: scalar, align: scalar };
    const known = this.#types.get(name);
    if (known !== undefined) return known;

    const shortVector = /^vec([234])([fiuh])$/.exec(name);
    if (shortVector !== null) {
      return vectorLayout(Number(shortVector[1]), this.#shortScalar(shortVector[2]));
    }
    const shortMatrix = /^mat([234])x([234])([fh])$/.exec(name);
    if (shortMatrix !== null) {
      const [, columns, rows, letter] = shortMatrix;
      return matrixLayout(Number(columns), Number(rows), this.#shortScalar(letter));
    }
    if (!this.#accept('<')) return null;

    if (name === 'atomic') {
      const inner = this.#type();
      this.#expect('>');
      return inner;
    }
    const vector = /^vec([234])$/.exec(name);
    const matrix = /^mat([234])x([234])$/.exec(name);
    if (vector !== null || matrix !== null) {
      const inner = this.#type();
      this.#expect('>');
      if (inner === null) return null;
      return vector !== null
        ? vectorLayout(Number(vector[1]), inner.size)
        : matrixLayout(Number(matrix?.[1]), Number(matrix?.[2]), inner.size);
    }
    if (name === 'array') {
      const element = this.#type();
      if (this.#accept('>')) return null;
      this.#expect(',');
      const count = this.#constantUntil('>');
      if (element === null || count === null) return null;
      return { size: count * roundUp(element.align, element.size), align: element.align };
    }
    // ptr, texture and sampler types take no space of their own.
    let depth = 1;
    while (depth > 0) {
      const text = this.#skipOne().text;
      if (text === '<') depth++;
      else if (text === '>') depth--;
    }
    return null;
  }

  #shortScalar(letter: string | undefined): number {
    return SCALAR_BYTES[SHORT_SCALAR[letter ?? ''] ?? ''] ?? this.#fail('unknown scalar type');
  }

  // -- constants, for loop bounds and array lengths

  /** Evaluates integer arithmetic up to `end`, which it consumes. Null when it is not constant. */
  #constantUntil(end: string): number | null {
    const start = this.#next;
    let value = this.#sum();
    if (!this.#at(end)) {
      value = null;
      this.#next = start;
      let depth = 0;
      while (depth > 0 || !this.#at(end)) {
        const text = this.#skipOne().text;
        if (text === '(' || text === '[' || text === '{') depth++;
        else if (text === ')' || text === ']' || text === '}') depth--;
      }
    }
    this.#expect(end);
    return value;
  }

  #sum(): number | null {
    let total = this.#product();
    while (this.#at('+') || this.#at('-')) {
      const sign = this.#take().text === '+' ? 1 : -1;
      const next = this.#product();
      total = total === null || next === null ? null : total + sign * next;
    }
    return total;
  }

  #product(): number | null {
    let total = this.#factor();
    while (this.#at('*') || this.#at('/') || this.#at('%')) {
      const operator = this.#take().text;
      const next = this.#factor();
      if (total === null || next === null || (operator !== '*' && next === 0)) total = null;
      else if (operator === '*') total *= next;
      else total = operator === '/' ? Math.trunc(total / next) : total % next;
    }
    return total;
  }

  #factor(): number | null {
    if (this.#accept('-')) {
      const value = this.#factor();
      return value === null ? null : -value;
    }
    if (this.#accept('(')) {
      const value = this.#sum();
      return this.#accept(')') ? value : null;
    }
    const token = this.#peek();
    if (token.kind === 'number') {
      this.#next++;
      const value = Number(token.text.replace(/^(0[xX][\da-fA-F]+|\d+)[iu]$/, '$1'));
      return Number.isInteger(value) ? value : null;
    }
    if (token.kind !== 'name') return null;
    this.#next++;
    if ((token.text === 'i32' || token.text === 'u32') && this.#accept('(')) {
      const value = this.#sum();
      return this.#accept(')') ? value : null;
    }
    return this.#lookup(token.text)?.value ?? null;
  }

  // -- scopes

  #bind(name: string, binding: Binding): void {
    this.#scopes.at(-1)?.set(name, binding);
  }

  #lookup(name: string): Binding | undefined {
    for (let i = this.#scopes.length - 1; i >= 0; i--) {
      const found = this.#scopes[i]?.get(name);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  #inScope<T>(read: () => T): T {
    this.#scopes.push(new Map());
    const result = read();
    this.#scopes.pop();
    return result;
  }

  // -- functions

  #function(stage: EntryCost['stage'] | null): void {
    const name = this.#name();
    if (this.#functions.has(name)) this.#fail(`function ${name} is declared twice`);
    const scratch: FunctionScratch = { name, locals: [], privates: new Set(), unknowns: [] };
    const flow = this.#inScope(() => {
      this.#expect('(');
      while (!this.#accept(')')) {
        while (this.#accept('@')) {
          this.#name();
          if (this.#at('(')) this.#skipBrackets();
        }
        this.#bind(this.#name(), { kind: 'other', value: null });
        this.#expect(':');
        this.#type();
        if (!this.#accept(',') && !this.#at(')')) this.#fail('expected "," or ")"');
      }
      if (this.#accept('->')) {
        while (this.#accept('@')) {
          this.#name();
          if (this.#at('(')) this.#skipBrackets();
        }
        this.#type();
      }
      return this.#block(scratch);
    });
    this.#functions.set(name, { ...scratch, stage, tally: flow.tally });
  }

  #block(fn: FunctionScratch): Flow {
    return this.#inScope(() => {
      this.#expect('{');
      let total = flowOf(NOTHING);
      while (!this.#accept('}')) {
        const step = this.#statement(fn);
        // After a statement that may leave, the rest is not certain to run.
        const tally = leaves(total) ? scale(step.tally, MAYBE) : step.tally;
        total = {
          tally: combine(total.tally, tally, plus),
          returns: total.returns || step.returns,
          breaks: total.breaks || step.breaks,
          continues: total.continues || step.continues,
        };
      }
      return total;
    });
  }

  #statement(fn: FunctionScratch): Flow {
    while (this.#accept('@')) {
      this.#name();
      if (this.#at('(')) this.#skipBrackets();
    }
    switch (this.#peek().text) {
      case ';':
        this.#next++;
        return flowOf(NOTHING);
      case '{':
        return this.#block(fn);
      case 'if':
        this.#next++;
        return this.#if(fn);
      case 'switch':
        this.#next++;
        return this.#switch(fn);
      case 'for':
        this.#next++;
        return this.#inScope(() => this.#for(fn));
      case 'while': {
        this.#next++;
        const test = this.#expression(fn, ['{']);
        const body = this.#block(fn);
        return this.#unboundedLoop(
          fn,
          'while loop',
          combine(test, body.tally, plus),
          body.returns,
          test,
        );
      }
      case 'loop': {
        this.#next++;
        const body = this.#block(fn);
        return this.#unboundedLoop(fn, 'loop', body.tally, body.returns, body.tally);
      }
      case 'continuing':
        this.#next++;
        return this.#block(fn);
      case 'return': {
        this.#next++;
        const tally = this.#expression(fn, [';']);
        this.#expect(';');
        return { ...flowOf(tally), returns: true };
      }
      case 'break': {
        this.#next++;
        const tally = this.#accept('if') ? this.#expression(fn, [';']) : NOTHING;
        this.#expect(';');
        return { ...flowOf(tally), breaks: true };
      }
      case 'continue':
        this.#next++;
        this.#expect(';');
        return { ...flowOf(NOTHING), continues: true };
      case 'var':
      case 'let':
      case 'const':
        return flowOf(this.#local(fn, [';']));
      default: {
        const tally = this.#expression(fn, [';']);
        this.#expect(';');
        return flowOf(tally);
      }
    }
  }

  /** `var x : T = …;`, and the first clause of a `for`. Consumes the `;`. */
  #local(fn: FunctionScratch, end: readonly string[]): Tally {
    const word = this.#take().text;
    if (word === 'var' && this.#accept('<')) while (!this.#accept('>')) this.#skipOne();
    const name = this.#name();
    if (word === 'var') {
      const layout = this.#variableLayout();
      if (layout === null) fn.unknowns.push(`${fn.name}: size of variable ${name}`);
      else fn.locals.push(layout);
    } else if (this.#accept(':')) {
      this.#type();
    }
    let tally = NOTHING;
    let value: number | null = null;
    if (this.#accept('=')) {
      const start = this.#next;
      tally = this.#expression(fn, end);
      const after = this.#next;
      this.#next = start;
      const constant = this.#sum();
      if (this.#next === after) value = constant;
      this.#next = after;
    }
    this.#expect(';');
    // The new name exists only after its own first value: `var x = x;` reads the outer one.
    this.#bind(name, { kind: 'other', value: word === 'var' ? null : value });
    return tally;
  }

  #if(fn: FunctionScratch): Flow {
    const test = this.#expression(fn, ['{']);
    const yes = this.#block(fn);
    const no = !this.#accept('else')
      ? flowOf(NOTHING)
      : this.#accept('if')
        ? this.#if(fn)
        : this.#block(fn);
    return {
      tally: combine(test, combine(yes.tally, no.tally, either), plus),
      returns: yes.returns || no.returns,
      breaks: yes.breaks || no.breaks,
      continues: yes.continues || no.continues,
    };
  }

  #switch(fn: FunctionScratch): Flow {
    const test = this.#expression(fn, ['{']);
    this.#expect('{');
    let body: Flow | null = null;
    while (!this.#accept('}')) {
      if (!this.#accept('default')) {
        this.#expect('case');
        while (!this.#at('{') && !this.#at(':')) this.#skipOne();
      }
      this.#accept(':');
      const one = this.#block(fn);
      body =
        body === null
          ? one
          : {
              tally: combine(body.tally, one.tally, either),
              returns: body.returns || one.returns,
              breaks: false,
              continues: body.continues || one.continues,
            };
    }
    const cases = body ?? flowOf(NOTHING);
    return { ...cases, tally: combine(test, cases.tally, plus), breaks: false };
  }

  #for(fn: FunctionScratch): Flow {
    this.#expect('(');
    const header = this.#next;
    const first = this.#at('var') ? this.#local(fn, [';']) : this.#statement(fn).tally;
    const test = this.#expression(fn, [';']);
    this.#expect(';');
    const step = this.#expression(fn, [')']);
    this.#expect(')');
    const bodyStart = this.#next;
    const body = this.#block(fn);
    const end = this.#next;

    this.#next = header;
    const loop = this.#constantTrips();
    this.#next = end;
    const changesCounter =
      loop !== null &&
      this.#tokens
        .slice(bodyStart, end)
        .some(
          (token, i, all) =>
            token.text === loop.counter &&
            (ASSIGNMENT.has(all[i + 1]?.text ?? '') || all[i - 1]?.text === '&'),
        );
    if (loop === null || changesCounter) {
      const each = combine(combine(test, body.tally, plus), step, plus);
      const flow = this.#unboundedLoop(fn, 'for loop', each, body.returns, test);
      return { ...flow, tally: combine(first, flow.tally, plus) };
    }
    const { trips } = loop;
    const cut = body.breaks || body.returns;
    const runs: Range = { min: cut ? Math.min(1, trips) : trips, max: trips };
    const steps: Range = { min: cut ? 0 : trips, max: trips };
    const tests: Range = { min: cut ? 1 : trips + 1, max: trips + 1 };
    const tally = [scale(test, tests), scale(body.tally, runs), scale(step, steps)].reduce(
      (a, b) => combine(a, b, plus),
      first,
    );
    return { tally, returns: body.returns, breaks: false, continues: false };
  }

  /** From just after `for (`: the trip count, if the header is made of constants. */
  #constantTrips(): { readonly counter: string; readonly trips: number } | null {
    if (!this.#accept('var')) return null;
    const counter = this.#name();
    if (this.#accept(':')) this.#type();
    if (!this.#accept('=')) return null;
    const from = this.#constantUntil(';');
    if (from === null || !this.#accept(counter)) return null;
    const compare = this.#take().text;
    const to = this.#constantUntil(';');
    if (to === null || !this.#accept(counter)) return null;
    const change = this.#take().text;
    let by: number | null = null;
    if (change === '++') by = 1;
    else if (change === '--') by = -1;
    else if (change === '+=') by = this.#constantUntil(')');
    else if (change === '-=') by = -(this.#constantUntil(')') ?? NaN);
    else if (change === '=' && this.#accept(counter)) {
      const sign = this.#take().text;
      const amount = this.#constantUntil(')');
      if (amount !== null && (sign === '+' || sign === '-')) by = sign === '+' ? amount : -amount;
    }
    if (by === null || !Number.isInteger(by) || by === 0) return null;
    const distance = by > 0 ? to - from : from - to;
    const pace = Math.abs(by);
    const goesUp = by > 0;
    if (compare === (goesUp ? '<' : '>')) {
      return { counter, trips: Math.max(0, Math.ceil(distance / pace)) };
    }
    if (compare === (goesUp ? '<=' : '>=')) {
      return { counter, trips: Math.max(0, Math.floor(distance / pace) + 1) };
    }
    return null;
  }

  #unboundedLoop(
    fn: FunctionScratch,
    what: string,
    each: Tally,
    returns: boolean,
    atLeastOnce: Tally,
  ): Flow {
    fn.unknowns.push(`${fn.name}: ${what} without a constant length`);
    const many = scale(each, { min: 0, max: null });
    return {
      ...flowOf(combine(many, atLeastOnce, (a, b) => ({ min: b.min, max: a.max }))),
      returns,
    };
  }

  /** Reads up to (not over) one of `end` outside brackets, tallying calls and operators. */
  #expression(fn: FunctionScratch, end: readonly string[]): Tally {
    const counts = new Map<string, Range>();
    let depth = 0;
    let conditional = false;
    let previous = '';
    const count = (name: string): void => {
      counts.set(name, plus(counts.get(name) ?? ZERO, conditional ? MAYBE : ONE));
    };
    while (depth > 0 || !end.includes(this.#peek().text)) {
      const token = this.#skipOne();
      const { text } = token;
      if (token.kind === 'name' && previous !== '.') {
        if (TEMPLATED.test(text) && this.#at('<')) {
          this.#next--;
          this.#type();
        } else if (this.#at('(')) {
          count(text);
        } else if (this.#lookup(text)?.kind === 'private') {
          fn.privates.add(text);
        }
      } else if (token.kind === 'number') {
        if (text === HASH_LITERAL && !HASH_FUNCTION.test(fn.name)) count('#inlineHash');
      } else if (text === '(' || text === '[') {
        depth++;
      } else if (text === ')' || text === ']') {
        depth--;
        if (depth < 0) this.#fail(`unexpected "${text}"`);
      } else if (text === '{' || text === '}' || text === ';') {
        this.#fail(`unexpected "${text}" in an expression`);
      } else if (OPERATORS.has(text)) {
        count('#operators');
        // What follows && or || may be skipped. Treating the whole rest so keeps `min` honest.
        if (text === '&&' || text === '||') conditional = true;
      }
      previous = text;
    }
    return counts;
  }

  #skipOne(): Token {
    const token = this.#take();
    if (token.kind === 'end') this.#fail('the shader ends too early');
    return token;
  }

  #skipBrackets(): void {
    let depth = 0;
    do {
      const text = this.#skipOne().text;
      if (text === '(') depth++;
      else if (text === ')') depth--;
    } while (depth > 0);
  }

  // -- the call graph

  #entryCost(entry: FunctionInfo): EntryCost {
    const totals = new Map<string, Tally>();
    const open = new Set<string>();
    /** Calls below `fn`, itself excluded, of builtins and of this module's functions alike. */
    const total = (fn: FunctionInfo): Tally => {
      const done = totals.get(fn.name);
      if (done !== undefined) return done;
      if (open.has(fn.name)) throw new WgslError(`${fn.name} calls itself, which WGSL forbids`);
      open.add(fn.name);
      let sum = fn.tally;
      for (const [name, calls] of fn.tally) {
        const callee = this.#functions.get(name);
        if (callee !== undefined) sum = combine(sum, scale(total(callee), calls), plus);
      }
      open.delete(fn.name);
      totals.set(fn.name, sum);
      return sum;
    };

    const tally = total(entry);
    const reached = [...totals.keys()].map((name) => this.#functions.get(name) as FunctionInfo);
    const unknowns = new Set(reached.flatMap((f) => f.unknowns));
    const layouts: Layout[] = [];
    const used = new Set(reached.flatMap((f) => [...f.privates]));
    for (const [name, layout] of this.#privates) {
      if (!used.has(name)) continue;
      if (layout === null) unknowns.add(`size of private variable ${name}`);
      else layouts.push(layout);
    }
    const functions = reached
      .map((f) => ({ name: f.name, bytes: storageOf(f.locals) }))
      .sort((a, b) => b.bytes.padded - a.bytes.padded);
    const work = Object.fromEntries(WORK_KINDS.map((kind) => [kind, ZERO])) as Record<
      WorkKind,
      Range
    >;
    for (const [name, range] of tally) {
      const kind = workKindOf(name);
      if (kind !== null) work[kind] = plus(work[kind], range);
    }
    return {
      // module() passes entry points only.
      stage: entry.stage as EntryCost['stage'],
      name: entry.name,
      privateBytes: storageOf(layouts),
      largestFunction: functions[0] ?? { name: entry.name, bytes: { size: 0, padded: 0 } },
      work,
      unknowns: [...unknowns],
    };
  }
}

function storageOf(layouts: readonly Layout[]): StorageBytes {
  let size = 0;
  let padded = 0;
  let align = 1;
  for (const layout of layouts) {
    size += layout.size;
    padded = roundUp(layout.align, padded) + layout.size;
    align = Math.max(align, layout.align);
  }
  return { size, padded: roundUp(align, padded) };
}

/** Hash evaluations of every kind, those written into their callers included. */
export function hashCalls(work: Work): Range {
  return plus(plus(work.hash31, work.hash33), work.inlineHash);
}

/** Analyses one shader. Throws WgslError on text it cannot follow. */
export function analyseWgsl(source: string): ModuleCost {
  return new Parser(source).module();
}
