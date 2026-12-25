// Pure metadata for the Mars world (zero three.js imports; safe for Node and eager browser discovery).
import type { WorldMeta } from './stage';

export const meta: WorldMeta = {
  id: 'mars',
  title: 'Mars',
  defaultViewpointId: 'mars-app',
  ariaLabel: 'Mars',
};
