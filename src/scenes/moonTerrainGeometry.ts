// Camera-centred, radially graded lunar surface geometry. Every ring shares its vertices with
// its neighbours, so the single indexed mesh has no patch boundaries or cracks.
import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute } from 'three/webgpu';

type HeightKmFn = (dx: number, dy: number, dz: number) => number;

const AZIMUTH_SEGMENTS = 192;
const RADIAL_BANDS = [
  [2, 0.05],
  [20, 0.2],
  [90, 1],
  [180, 2.5],
] as const;

export interface MoonTerrainGeometryResult {
  readonly geometry: BufferGeometry;
  readonly maxHeightKm: number;
}

/** Build a fixed, camera-centred sphere grid with cached procedural elevations. */
export function createMoonTerrainGeometry(
  radiusKm: number,
  focusDirection: readonly [number, number, number],
  heightKmFn: HeightKmFn,
): MoonTerrainGeometryResult {
  const focusLength = Math.hypot(focusDirection[0], focusDirection[1], focusDirection[2]) || 1;
  const cx = focusDirection[0] / focusLength;
  const cy = focusDirection[1] / focusLength;
  const cz = focusDirection[2] / focusLength;

  // Use lunar north as the tangent reference except near a pole, where +y avoids degeneracy.
  const upX = 0;
  const upY = Math.abs(cz) > 0.99 ? 1 : 0;
  const upZ = Math.abs(cz) > 0.99 ? 0 : 1;
  let ex = upY * cz - upZ * cy;
  let ey = upZ * cx - upX * cz;
  let ez = upX * cy - upY * cx;
  const eastLength = Math.hypot(ex, ey, ez) || 1;
  ex /= eastLength;
  ey /= eastLength;
  ez /= eastLength;
  const nx = cy * ez - cz * ey;
  const ny = cz * ex - cx * ez;
  const nz = cx * ey - cy * ex;

  const ringAngles: number[] = [];
  let startDeg = 0;
  for (const [endDeg, stepDeg] of RADIAL_BANDS) {
    const bandSteps = Math.round((endDeg - startDeg) / stepDeg);
    const lastRing = endDeg === 180 ? bandSteps - 1 : bandSteps;
    for (let i = 1; i <= lastRing; i++) {
      ringAngles.push(((startDeg + (endDeg - startDeg) * (i / bandSteps)) * Math.PI) / 180);
    }
    startDeg = endDeg;
  }

  const ringCount = ringAngles.length;
  const vertexCount = ringCount * AZIMUTH_SEGMENTS + 2;
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(AZIMUTH_SEGMENTS * ringCount * 6);
  let maxHeightKm = -Infinity;

  const writeVertex = (index: number, dx: number, dy: number, dz: number): void => {
    const heightKm = heightKmFn(dx, dy, dz);
    if (heightKm > maxHeightKm) maxHeightKm = heightKm;
    const radius = radiusKm + heightKm;
    const offset = index * 3;
    positions[offset] = dx * radius;
    positions[offset + 1] = dy * radius;
    positions[offset + 2] = dz * radius;
  };

  writeVertex(0, cx, cy, cz);
  for (let ring = 0; ring < ringCount; ring++) {
    const theta = ringAngles[ring] ?? 0;
    const cosTheta = Math.cos(theta);
    const sinTheta = Math.sin(theta);
    const ringStart = 1 + ring * AZIMUTH_SEGMENTS;
    for (let segment = 0; segment < AZIMUTH_SEGMENTS; segment++) {
      const phi = (segment * 2 * Math.PI) / AZIMUTH_SEGMENTS;
      const aroundX = ex * Math.cos(phi) + nx * Math.sin(phi);
      const aroundY = ey * Math.cos(phi) + ny * Math.sin(phi);
      const aroundZ = ez * Math.cos(phi) + nz * Math.sin(phi);
      writeVertex(
        ringStart + segment,
        cx * cosTheta + aroundX * sinTheta,
        cy * cosTheta + aroundY * sinTheta,
        cz * cosTheta + aroundZ * sinTheta,
      );
    }
  }
  const southIndex = vertexCount - 1;
  writeVertex(southIndex, -cx, -cy, -cz);

  let cursor = 0;
  const firstRing = 1;
  for (let segment = 0; segment < AZIMUTH_SEGMENTS; segment++) {
    const next = (segment + 1) % AZIMUTH_SEGMENTS;
    indices[cursor++] = 0;
    indices[cursor++] = firstRing + segment;
    indices[cursor++] = firstRing + next;
  }
  for (let ring = 0; ring < ringCount - 1; ring++) {
    const innerStart = 1 + ring * AZIMUTH_SEGMENTS;
    const outerStart = innerStart + AZIMUTH_SEGMENTS;
    for (let segment = 0; segment < AZIMUTH_SEGMENTS; segment++) {
      const next = (segment + 1) % AZIMUTH_SEGMENTS;
      const inner = innerStart + segment;
      const innerNext = innerStart + next;
      const outer = outerStart + segment;
      const outerNext = outerStart + next;
      indices[cursor++] = inner;
      indices[cursor++] = outer;
      indices[cursor++] = outerNext;
      indices[cursor++] = inner;
      indices[cursor++] = outerNext;
      indices[cursor++] = innerNext;
    }
  }
  const lastRing = 1 + (ringCount - 1) * AZIMUTH_SEGMENTS;
  for (let segment = 0; segment < AZIMUTH_SEGMENTS; segment++) {
    const next = (segment + 1) % AZIMUTH_SEGMENTS;
    indices[cursor++] = lastRing + segment;
    indices[cursor++] = southIndex;
    indices[cursor++] = lastRing + next;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(new Uint16BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, maxHeightKm };
}
