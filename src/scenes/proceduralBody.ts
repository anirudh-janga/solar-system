// Shared displaced planetary geometry builder and atmospheric limb-scattering shell (PROC-3).
// Designed for smooth 60–120 fps on Apple Silicon iPhones/iPads: 1 draw call per planetary body
// (+ 1 optional atmosphere shell), seamless 3D displacement with zero ±180° normal seam.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  cameraPosition,
  clamp,
  dot,
  float,
  Fn,
  mix,
  normalize,
  normalWorldGeometry,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  vec4,
} from 'three/tsl';
import { bodyFixedToSceneMatrix, type MoonEpoch, type Vec3 } from '../core/moon';

/** Convert a body-fixed-to-scene epoch rotation into a three.js Matrix4. */
export function bodyToSceneMatrix4(epoch: Pick<MoonEpoch, 'j2000ToBodyFixed'>): Matrix4 {
  const m = bodyFixedToSceneMatrix(epoch);
  return new Matrix4().set(
    m[0] ?? 0,
    m[1] ?? 0,
    m[2] ?? 0,
    0,
    m[3] ?? 0,
    m[4] ?? 0,
    m[5] ?? 0,
    0,
    m[6] ?? 0,
    m[7] ?? 0,
    m[8] ?? 0,
    0,
    0,
    0,
    0,
    1,
  );
}

export interface BodySurface {
  readonly columns: number;
  readonly rows: number;
  /** Height above the ellipsoid, km, for every vertex (core/harmonics.ts sampleGrid's order). */
  readonly heightKm: Float32Array;
  /** Three more measured values per vertex, which materials read as `surfaceAttribute`. */
  readonly surface: Float32Array;
}

export interface DisplacedBodyResult {
  readonly geometry: BufferGeometry;
  readonly minHeightKm: number;
  readonly maxHeightKm: number;
}

/** Interleave three per-vertex fields into a `surface` attribute. */
export function packSurface(a: Float32Array, b: Float32Array, c: Float32Array): Float32Array {
  const out = new Float32Array(a.length * 3);
  for (let i = 0; i < a.length; i++) {
    out[i * 3] = a[i] ?? 0;
    out[i * 3 + 1] = b[i] ?? 0;
    out[i * 3 + 2] = c[i] ?? 0;
  }
  return out;
}

/**
 * Build a displaced sphere or triaxial ellipsoid in the body-fixed frame (+x lon 0°, +z north).
 * Every vertex lies along its own planetocentric direction, at the ellipsoid's radius there plus
 * its height, so features land at their catalogue coordinates on flattened worlds too. Normals are
 * welded along the wrap meridian and at the poles, so lighting has no seam.
 */
export function createDisplacedBodyGeometry(radiiKm: Vec3, body: BodySurface): DisplacedBodyResult {
  const [rx, ry, rz] = radiiKm;
  const { columns, rows, heightKm } = body;
  const vertices = (columns + 1) * (rows + 1);
  if (heightKm.length !== vertices || body.surface.length !== vertices * 3) {
    throw new Error(`a ${columns} x ${rows} body needs ${vertices} vertices of data`);
  }
  // SphereGeometry is Y-up; rotateX(+π/2) puts its north pole on +z and its first column at −180°.
  const geometry = new SphereGeometry(1, columns, rows).rotateX(Math.PI / 2);
  geometry.deleteAttribute('uv');
  const pos = geometry.getAttribute('position');
  let minHeightKm = Infinity;
  let maxHeightKm = -Infinity;

  for (let i = 0; i < vertices; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = heightKm[i] ?? 0;
    minHeightKm = Math.min(minHeightKm, h);
    maxHeightKm = Math.max(maxHeightKm, h);
    const r = 1 / Math.hypot(x / rx, y / ry, z / rz) + h;
    pos.setXYZ(i, x * r, y * r, z * r);
  }
  pos.needsUpdate = true;
  geometry.setAttribute('surface', new BufferAttribute(body.surface, 3));
  geometry.computeVertexNormals();
  weldNormals(geometry, columns, rows);
  geometry.computeBoundingSphere();

  return { geometry, minHeightKm, maxHeightKm };
}

/** Average the normals of vertices that share a place: the wrap meridian and both poles. */
function weldNormals(geometry: BufferGeometry, columns: number, rows: number): void {
  // Weld vertex normals across the ±180° UV seam (column 0 and column `columns`)
  const norm = geometry.getAttribute('normal');
  const stride = columns + 1;
  for (let row = 1; row < rows; row++) {
    const a = row * stride;
    const b = row * stride + columns;
    const nx = norm.getX(a) + norm.getX(b);
    const ny = norm.getY(a) + norm.getY(b);
    const nz = norm.getZ(a) + norm.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(a, nx / l, ny / l, nz / l);
    norm.setXYZ(b, nx / l, ny / l, nz / l);
  }
  // Average normals across all duplicated vertices at both poles to prevent pinwheel shading
  for (const poleRow of [0, rows]) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let col = 0; col <= columns; col++) {
      const idx = poleRow * stride + col;
      sx += norm.getX(idx);
      sy += norm.getY(idx);
      sz += norm.getZ(idx);
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    for (let col = 0; col <= columns; col++) {
      const idx = poleRow * stride + col;
      norm.setXYZ(idx, sx / l, sy / l, sz / l);
    }
  }
  norm.needsUpdate = true;
}

export interface AtmosphereOptions {
  /** Base planet radii (km). */
  readonly radiiKm: Vec3;
  /** Atmosphere shell scale above the surface (e.g. 1.032 for Earth, 1.022 for Mars). */
  readonly scale: number;
  /** Sun unit direction in scene axes. */
  readonly sunScene: Vec3;
  /** Planet centre in scene axes (km); [0, 0, 0] for the hero world. */
  readonly centreScene?: Vec3;
  /** Daylight Rayleigh/Mie scatter colour (linear sRGB). */
  readonly dayColour: Vec3;
  /** Sunset/terminator scatter tint (linear sRGB). */
  readonly twilightColour: Vec3;
  /** Peak intensity multiplier (display-linear). */
  readonly intensity: number;
  /** Fresnel falloff exponent (higher = tighter limb halo). */
  readonly rimPower?: number;
  /** Optional body-to-scene rotation matrix for oblate planets. */
  readonly bodyMatrix?: Matrix4;
  /** Optional scene object name. */
  readonly name?: string;
}

/**
 * Lightweight single-draw-call atmospheric scattering halo rendered on a BackSide shell.
 * Uses `normalWorldGeometry` (always outward-pointing even on BackSide in Three.js r184),
 * peaks smoothly at the planet limb, and fades to 0 at the outer shell boundary.
 */
export function createAtmosphereMesh(options: AtmosphereOptions): Mesh {
  const [rx, ry, rz] = options.radiiKm;
  const s = Math.max(1.001, options.scale);
  const geometry = new SphereGeometry(1, 96, 48).rotateX(Math.PI / 2);
  geometry.scale(rx * s, ry * s, rz * s);

  const sun = uniform(new Vector3(...options.sunScene));
  const dayCol = uniform(new Vector3(...options.dayColour));
  const twilightCol = uniform(new Vector3(...options.twilightColour));
  const rimPower = options.rimPower ?? 3.5;
  // On a BackSide shell of radius s*R, dot(n_outward, view) = 0 at the outer edge and
  // -sqrt(1 - 1/s^2) at the planet limb. Normalizing by limbCos peaks at the limb and
  // falls smoothly to 0 at the outer mesh boundary with zero hard cutoff.
  const limbCos = Math.sqrt(Math.max(1e-6, 1 - 1 / (s * s)));

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    // normalWorldGeometry stays outward-pointing on BackSide (unlike normalWorld which flips).
    const n = normalize(normalWorldGeometry);
    const view = normalize(cameraPosition.sub(positionWorld));
    const rim = pow(clamp(dot(n, view).negate().div(limbCos), 0, 1), rimPower);
    const ndl = dot(n, sun);
    // Illuminated on the day side, soft twilight band across the terminator, black on night side
    const sunMask = smoothstep(-0.22, 0.35, ndl);
    const twilightBand = smoothstep(-0.22, 0.08, ndl).mul(
      float(1).sub(smoothstep(0.08, 0.42, ndl)),
    );
    const scatterCol = mix(dayCol, twilightCol, twilightBand.mul(0.75));
    const glow = scatterCol.mul(rim).mul(sunMask).mul(options.intensity);
    return vec4(glow, 1);
  })();

  material.side = BackSide;
  material.transparent = true;
  material.blending = AdditiveBlending;
  material.depthWrite = false;
  material.depthTest = true;

  const mesh = new Mesh(geometry, material);
  mesh.name = options.name ?? 'atmosphere';
  if (options.bodyMatrix !== undefined) {
    mesh.matrix.copy(options.bodyMatrix);
  }
  if (options.centreScene !== undefined) {
    mesh.matrix.setPosition(...options.centreScene);
  }
  mesh.renderOrder = 1;
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldNeedsUpdate = true;
  return mesh;
}
