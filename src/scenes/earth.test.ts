// Procedural Earth placement and orientation tests (PROC-4).
import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three/webgpu';
import { computeMoonEpoch, EARTH_BODY, FIXED_EPOCH_UTC } from '../core/api/bodies';
import { j2000ToScene } from '../core/api/geometry';
import { createEarth } from './earth';

const epochs = [
  computeMoonEpoch(Date.parse(FIXED_EPOCH_UTC['full-2026-01']), 'full-2026-01'),
  computeMoonEpoch(Date.parse(FIXED_EPOCH_UTC['first-quarter-2026-01']), 'first-quarter-2026-01'),
];

describe('Procedural Earth', () => {
  for (const epoch of epochs) {
    it(`aligns geodetic ellipsoid vertices with IAU_EARTH at ${epoch.id}`, () => {
      const earth = createEarth(epoch, EARTH_BODY);
      earth.updateMatrixWorld(true);
      const surface = earth.getObjectByName('earth-surface') as Mesh;
      expect(surface).toBeInstanceOf(Mesh);
      const centre = new Vector3().setFromMatrixPosition(earth.matrixWorld);
      const positions = surface.geometry.getAttribute('position');
      const uvs = surface.geometry.getAttribute('uv');
      const [a, , c] = EARTH_BODY.radiiKm;
      const m = epoch.j2000ToEarthFixed;
      let checked = 0;
      for (let i = 0; i < positions.count; i += 97) {
        const lon = (uvs.getX(i) * 360 - 180) * (Math.PI / 180);
        const lat = (uvs.getY(i) * 180 - 90) * (Math.PI / 180);
        const e2 = 1 - (c * c) / (a * a);
        const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
        const fixed = new Vector3(
          n * Math.cos(lat) * Math.cos(lon),
          n * Math.cos(lat) * Math.sin(lon),
          n * (1 - e2) * Math.sin(lat),
        );
        const [r0, r1, r2] = m;
        const j2000 = new Vector3()
          .addScaledVector(new Vector3(...r0), fixed.x)
          .addScaledVector(new Vector3(...r1), fixed.y)
          .addScaledVector(new Vector3(...r2), fixed.z);
        const expected = new Vector3(...j2000ToScene([j2000.x, j2000.y, j2000.z]));
        const vertex = new Vector3()
          .fromBufferAttribute(positions, i)
          .applyMatrix4(surface.matrixWorld);
        expect(vertex.sub(centre).distanceTo(expected)).toBeLessThan(1e-3);
        checked++;
      }
      expect(checked).toBeGreaterThan(50);
    });
  }

  it('sits where the analytical ephemeris puts it and includes an atmosphere shell', () => {
    const epoch = epochs[1]!;
    const earth = createEarth(epoch, EARTH_BODY);
    earth.updateMatrixWorld(true);
    const centre = new Vector3().setFromMatrixPosition(earth.matrixWorld);
    const expected = new Vector3(...j2000ToScene(epoch.earthDirectionJ2000)).multiplyScalar(
      epoch.earthDistanceKm,
    );
    expect(centre.distanceTo(expected)).toBeLessThan(1e-6 * epoch.earthDistanceKm);
    expect(earth.getObjectByName('earth-atmosphere')).toBeInstanceOf(Mesh);
  });
});
