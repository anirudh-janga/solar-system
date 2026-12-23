// Spherical-harmonic fields: how planetary science publishes global gravity, shape and albedo
// models, and how this app carries each world's real large-scale map in a few kilobytes of
// coefficients instead of a texture. Fields are fitted offline by tools/harvest/fields.ts and
// evaluated once per mesh vertex at load. Pure TypeScript: zero three.js imports.
//
// Convention: real, 4π-normalised (geodesy) harmonics without the Condon–Shortley phase;
// latitude planetocentric, longitude east-positive.

/** A quantised field: each degree's 2l + 1 coefficients as int8 fractions of that degree's scale. */
export interface EncodedField {
  readonly degree: number;
  /** One scale per degree, 0 to `degree`. */
  readonly scales: readonly number[];
  /** Base64 int8, degree by degree: cosine terms m = 0..l, then sine terms m = 1..l. */
  readonly coefficients: string;
}

/** Index of the cosine term (l, m) in degree-by-degree order. */
export const cosineIndex = (l: number, m: number): number => l * l + m;
/** Index of the sine term (l, m), m >= 1. */
export const sineIndex = (l: number, m: number): number => l * l + l + m;

/** Triangular index of (l, m) in a Legendre table. */
const triangular = (l: number, m: number): number => (l * (l + 1)) / 2 + m;

/** Fills `table` with the 4π-normalised associated Legendre functions at sin(latitude) `s`. */
export function legendre(degree: number, s: number, table: Float64Array): void {
  const c = Math.sqrt(Math.max(0, 1 - s * s));
  table[0] = 1;
  for (let m = 0; m <= degree; m++) {
    if (m > 0) {
      const k = m === 1 ? Math.sqrt(3) : Math.sqrt((2 * m + 1) / (2 * m));
      table[triangular(m, m)] = k * c * (table[triangular(m - 1, m - 1)] ?? 0);
    }
    for (let l = m + 1; l <= degree; l++) {
      const a = Math.sqrt((4 * l * l - 1) / (l * l - m * m));
      const b = l - m < 2 ? 0 : Math.sqrt(((l - 1) ** 2 - m * m) / (4 * (l - 1) ** 2 - 1));
      const below = l - m < 2 ? 0 : (table[triangular(l - 2, m)] ?? 0);
      table[triangular(l, m)] = a * (s * (table[triangular(l - 1, m)] ?? 0) - b * below);
    }
  }
}

/** A scalar field on the sphere, band-limited to `degree`. */
export class HarmonicField {
  readonly degree: number;
  readonly #coefficients: Float64Array;

  /** `coefficients` in the EncodedField order, (degree + 1)² of them. */
  constructor(degree: number, coefficients: Float64Array) {
    if (!Number.isInteger(degree) || degree < 0) throw new Error(`bad harmonic degree ${degree}`);
    if (coefficients.length !== (degree + 1) ** 2) {
      throw new Error(`degree ${degree} needs ${(degree + 1) ** 2}, got ${coefficients.length}`);
    }
    this.degree = degree;
    this.#coefficients = coefficients.slice();
  }

  static decode(encoded: EncodedField): HarmonicField {
    const bytes = atob(encoded.coefficients);
    const out = new Float64Array(bytes.length);
    for (let l = 0; l <= encoded.degree; l++) {
      const scale = (encoded.scales[l] ?? 0) / 127;
      for (let i = l * l; i < (l + 1) ** 2; i++) {
        out[i] = ((bytes.charCodeAt(i) << 24) >> 24) * scale;
      }
    }
    return new HarmonicField(encoded.degree, out);
  }

  /** Fourier coefficients in longitude along one parallel. */
  #parallel(sinLat: number, table: Float64Array, a: Float64Array, b: Float64Array): void {
    legendre(this.degree, sinLat, table);
    a.fill(0);
    b.fill(0);
    for (let l = 0; l <= this.degree; l++) {
      for (let m = 0; m <= l; m++) {
        const p = table[triangular(l, m)] ?? 0;
        a[m] = (a[m] ?? 0) + p * (this.#coefficients[cosineIndex(l, m)] ?? 0);
        if (m > 0) b[m] = (b[m] ?? 0) + p * (this.#coefficients[sineIndex(l, m)] ?? 0);
      }
    }
  }

  /** The value at one place. For tests and single points; use `sampleGrid` for a mesh. */
  at(lonDeg: number, latDeg: number): number {
    const n = this.degree + 1;
    const a = new Float64Array(n);
    const b = new Float64Array(n);
    this.#parallel(Math.sin((latDeg * Math.PI) / 180), new Float64Array(triangular(n, 0)), a, b);
    const lon = (lonDeg * Math.PI) / 180;
    let sum = 0;
    for (let m = 0; m < n; m++) {
      sum += (a[m] ?? 0) * Math.cos(m * lon) + (b[m] ?? 0) * Math.sin(m * lon);
    }
    return sum;
  }

  /**
   * Every vertex of a `columns` × `rows` latitude–longitude mesh: rows + 1 parallels from the north
   * pole down, columns + 1 meridians from −180° to +180°. The first and last column are equal.
   */
  sampleGrid(columns: number, rows: number): Float32Array {
    const n = this.degree + 1;
    const table = new Float64Array(triangular(n, 0));
    const a = new Float64Array(n);
    const b = new Float64Array(n);
    // cos and sin of m · longitude depend only on m · column modulo the number of columns.
    const cos = new Float64Array(columns);
    const sin = new Float64Array(columns);
    for (let i = 0; i < columns; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / columns);
      sin[i] = Math.sin((2 * Math.PI * i) / columns);
    }
    const out = new Float32Array((columns + 1) * (rows + 1));
    for (let row = 0; row <= rows; row++) {
      this.#parallel(Math.cos((Math.PI * row) / rows), table, a, b);
      const start = row * (columns + 1);
      for (let column = 0; column < columns; column++) {
        let sum = a[0] ?? 0;
        // Column 0 is at −180°, which flips the sign of every odd order.
        for (let m = 1, k = column, sign = -1; m < n; m++, sign = -sign) {
          sum += sign * ((a[m] ?? 0) * (cos[k] ?? 0) + (b[m] ?? 0) * (sin[k] ?? 0));
          k += column;
          if (k >= columns) k -= columns;
        }
        out[start + column] = sum;
      }
      out[start + columns] = out[start] ?? 0;
    }
    return out;
  }
}
