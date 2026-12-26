// Public API: the positions of all bodies in one array, written every frame without allocating.
// `stateOffset` says where a body is; how the array is divided stays inside core/.
export { createStateWriter, STATE_LENGTH, stateOffset, type StateId } from '../stateLayout';
