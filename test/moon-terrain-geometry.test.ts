import { expect, it } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { MOON_NAMED_CRATERS, MOON_REFERENCE_RADIUS_KM } from '../src/core/moonCraterProfiles';
import { createMoonTerrainGeometry } from '../src/scenes/moonTerrainGeometry';

it('welds adaptive edges, displaces once per vertex and resolves named craters on both hemispheres', () => {
  let samples = 0;
  const { geometry, maxHeightKm } = createMoonTerrainGeometry(MOON_REFERENCE_RADIUS_KM, (x) => {
    samples++;
    return 2 + x;
  });
  const p = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  expect(samples).toBe(p.count);
  expect(maxHeightKm).toBe(3);
  expect(samples).toBeLessThan(130000);
  const indices = geometry.getIndex()!.array;
  const edges = new Set<number>();
  function edge(a: number, b: number) {
    if (!edges.delete(b * p.count + a)) edges.add(a * p.count + b);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!;
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  expect(edges.size).toBe(0);
  expect(indices.length / 3).toBe(2 * p.count - 4);
  const v = new Vector3(),
    n = new Vector3();
  let minDot = 1;
  const hits = new Uint32Array(MOON_NAMED_CRATERS.length);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    minDot = Math.min(minDot, v.dot(n.fromBufferAttribute(normal, i)));
    for (const [j, crater] of MOON_NAMED_CRATERS.entries()) {
      const [x, y, z] = crater.dir;
      if (v.x * x + v.y * y + v.z * z > Math.cos(crater.angularRadiusRad)) hits[j] = hits[j]! + 1;
    }
  }
  expect(minDot).toBeGreaterThan(0.98);
  expect(Math.min(...hits)).toBeGreaterThan(80);
});
