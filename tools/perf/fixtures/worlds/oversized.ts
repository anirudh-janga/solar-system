// 600 vec4 variables written into one shader: 9,600 bytes of private storage, over the 8,192 that
// WGSL promises. It repeats the mistake that once broke the Moon in Safari (commit 148b026).
import { Mesh, MeshBasicNodeMaterial, SphereGeometry } from 'three/webgpu';
import { Fn, positionLocal, vec4 } from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';
import type { WorldFactory } from '../../../../src/worlds/stage';
import { meta } from './oversized.meta';

export const factory: WorldFactory = {
  meta,
  build() {
    const material = new MeshBasicNodeMaterial();
    material.colorNode = Fn(() => {
      let last: Node<'vec4'> = vec4(positionLocal, 1).toVar('sum0');
      for (let i = 1; i < 600; i++) last = last.mul(1.001).toVar(`sum${i}`);
      return last;
    })();
    const group = new Mesh(new SphereGeometry(1), material);
    group.name = 'oversized';
    return Promise.resolve({
      group,
      bounds: { radiusKm: 1, highestPointKm: 0 },
      update: () => undefined,
      dispose: () => undefined,
    });
  },
};
