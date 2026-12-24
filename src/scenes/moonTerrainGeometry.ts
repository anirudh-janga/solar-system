import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import { CLAVIUS_CHAIN, MOON_NAMED_CRATERS } from '../core/moonCraterProfiles';

// Adapt once to the physical features in the displacement function. The
// fragment shader handles camera-dependent detail on the resulting surface.
const craters = [...MOON_NAMED_CRATERS, ...CLAVIUS_CHAIN];
function at<T>(items: readonly T[], index: number): T {
  const value = items[index];
  if (value === undefined) throw new RangeError(`Missing lunar mesh element ${index}`);
  return value;
}
const edgeKey = (a: number, b: number) => Math.min(a, b) * 2 ** 24 + Math.max(a, b);

export function createMoonTerrainGeometry(
  radiusKm: number,
  heightKm: (dx: number, dy: number, dz: number) => number,
) {
  const vertices = [
    new Vector3(1, 0, 0),
    new Vector3(-1, 0, 0),
    new Vector3(0, 1, 0),
    new Vector3(0, -1, 0),
    new Vector3(0, 0, 1),
    new Vector3(0, 0, -1),
  ];
  const midpoints = new Map<number, number>();
  const leaves: number[] = [];
  const indices: number[] = [];
  function split(a: number, b: number): number {
    const key = edgeKey(a, b);
    const known = midpoints.get(key);
    if (known !== undefined) return known;
    const index = vertices.length;
    vertices.push(new Vector3().addVectors(at(vertices, a), at(vertices, b)).normalize());
    midpoints.set(key, index);
    return index;
  }

  const centre = new Vector3();
  function refine(a: number, b: number, c: number, level: number): void {
    if (level >= 6) {
      const u = at(vertices, a),
        v = at(vertices, b),
        w = at(vertices, c);
      centre.addVectors(u, v).add(w).normalize();
      const span = Math.max(u.distanceTo(v), v.distanceTo(w), w.distanceTo(u));
      let detailed = false;
      for (const crater of craters) {
        // Aim for at least 24 samples across a crater. Pad the cap by one
        // edge length so small craters between coarse vertices are retained.
        if (span <= Math.max(crater.angularRadiusRad / 12, 0.0006)) continue;
        const [x, y, z] = crater.dir;
        const reach = crater.angularRadiusRad * crater.outerRadius + span;
        if (centre.x * x + centre.y * y + centre.z * z > 1 - (reach * reach) / 2) {
          detailed = true;
          break;
        }
      }
      if (!detailed) {
        leaves.push(a, b, c);
        return;
      }
    }
    const ab = split(a, b),
      bc = split(b, c),
      ca = split(c, a);
    refine(a, ab, ca, level + 1);
    refine(b, bc, ab, level + 1);
    refine(c, ca, bc, level + 1);
    refine(ab, bc, ca, level + 1);
  }
  // Octahedron faces in outward winding.
  const faces = [0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 3, 1, 3, 4, 1, 4, 2];
  for (let i = 0; i < faces.length; i += 3)
    refine(at(faces, i), at(faces, i + 1), at(faces, i + 2), 0);

  // Revisit coarse leaves after all neighbours are known. Bisect along
  // any edge that was split on its other side, eliminating T-junctions.
  function stitch(a: number, b: number, c: number): void {
    const ab = midpoints.get(edgeKey(a, b));
    if (ab !== undefined) {
      stitch(a, ab, c);
      stitch(ab, b, c);
    } else if (midpoints.has(edgeKey(b, c))) stitch(b, c, a);
    else if (midpoints.has(edgeKey(c, a))) stitch(c, a, b);
    else indices.push(a, b, c);
  }
  for (let i = 0; i < leaves.length; i += 3)
    stitch(at(leaves, i), at(leaves, i + 1), at(leaves, i + 2));
  const positions = new Float32Array(vertices.length * 3);
  let maxHeightKm = -Infinity;
  for (const [i, direction] of vertices.entries()) {
    const h = heightKm(direction.x, direction.y, direction.z);
    maxHeightKm = Math.max(maxHeightKm, h);
    direction.multiplyScalar(radiusKm + h).toArray(positions, 3 * i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, maxHeightKm };
}
