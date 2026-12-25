// Makes shared tables read-only at run time, where TypeScript's `readonly` has no effect.
// Internal to core/, not in core/api/.

/**
 * Freezes plain data, nested arrays and objects included, and returns it. JavaScript cannot freeze
 * typed arrays, so it throws on one: keep that private and expose a function that reads it.
 */
export function deepFreeze<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  if (ArrayBuffer.isView(value)) throw new TypeError('a typed array cannot be frozen');
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}
