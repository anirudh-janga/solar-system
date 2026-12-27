// A world that must fail the shader cost gate. Used by shader-gate.test.ts only.
import type { WorldMeta } from '../../../../src/worlds/stage.ts';

export const meta: WorldMeta = {
  id: 'oversized',
  title: 'Oversized',
  defaultViewpointId: 'app',
};
