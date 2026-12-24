// Pure metadata for the Moon world (zero three.js imports; safe for Node and eager browser discovery).
import type { WorldMeta } from './stage';

export const meta: WorldMeta = {
  id: 'moon',
  title: 'The Moon',
  defaultViewpointId: 'app',
  ariaLabel: 'The Moon',
};
