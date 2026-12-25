// Shared displaced planetary geometry builder and atmospheric limb-scattering shell (PROC-3).
// Designed for smooth 60–120 fps on Apple Silicon iPhones/iPads: 1 draw call per planetary body
// (+ 1 optional atmosphere shell), seamless 3D displacement with zero ±180° normal seam.
import {
  AdditiveBlending,
  BackSide,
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
import type { MoonEpoch } from '../core/api/bodies';
import { bodyFixedToSceneMatrix, type Vec3 } from '../core/api/geometry';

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

export interface DisplacedBodyResult {
  readonly geometry: BufferGeometry;
  readonly minHeightKm: number;
  readonly maxHeightKm: number;
}

/**
 * Build a 3D displaced sphere or triaxial ellipsoid in the body-fixed frame (+x lon 0°, +z north).
 * `heightKmFn(dx, dy, dz)` is evaluated on the 3D unit sphere so there is zero ±180° seam;
 * normals along the UV wrap meridian are welded so lighting across ±180° is completely seamless.
 */
export function createDisplacedBodyGeometry(
  radiiKm: Vec3,
  widthSegments: number,
  heightSegments: number,
  heightKmFn: (dx: number, dy: number, dz: number) => number,
): DisplacedBodyResult {
  const [rx, ry, rz] = radiiKm;
  // SphereGeometry is Y-up; rotateX(+π/2) places north pole on +z (body-fixed convention).
  const geometry = new SphereGeometry(1, widthSegments, heightSegments).rotateX(Math.PI / 2);
  const pos = geometry.getAttribute('position');
  let minHeightKm = Infinity;
  let maxHeightKm = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const len = Math.hypot(ux, uy, uz) || 1;
    const dx = ux / len;
    const dy = uy / len;
    const dz = uz / len;

    const h = heightKmFn(dx, dy, dz);
    if (h < minHeightKm) minHeightKm = h;
    if (h > maxHeightKm) maxHeightKm = h;

    // Base triaxial ellipsoid point + radial elevation offset
    const bx = dx * rx;
    const by = dy * ry;
    const bz = dz * rz;
    pos.setXYZ(i, bx + dx * h, by + dy * h, bz + dz * h);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();

  // Weld vertex normals across the ±180° UV seam (column 0 and column `widthSegments`)
  const norm = geometry.getAttribute('normal');
  const stride = widthSegments + 1;
  for (let row = 1; row < heightSegments; row++) {
    const a = row * stride;
    const b = row * stride + widthSegments;
    const nx = norm.getX(a) + norm.getX(b);
    const ny = norm.getY(a) + norm.getY(b);
    const nz = norm.getZ(a) + norm.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(a, nx / l, ny / l, nz / l);
    norm.setXYZ(b, nx / l, ny / l, nz / l);
  }
  // Average normals across all duplicated vertices at both poles to prevent pinwheel shading
  for (const poleRow of [0, heightSegments]) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let col = 0; col <= widthSegments; col++) {
      const idx = poleRow * stride + col;
      sx += norm.getX(idx);
      sy += norm.getY(idx);
      sz += norm.getZ(idx);
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    for (let col = 0; col <= widthSegments; col++) {
      const idx = poleRow * stride + col;
      norm.setXYZ(idx, sx / l, sy / l, sz / l);
    }
  }
  norm.needsUpdate = true;
  geometry.computeBoundingSphere();

  return { geometry, minHeightKm, maxHeightKm };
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
