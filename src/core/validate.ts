// Checks for the boundary of core/: a bad argument stops at the function that received it, with its
// name, instead of turning into NaN on screen. For setup code. Internal to core/, not in core/api/.

function fail(name: string, value: unknown, needed: string): never {
  throw new RangeError(`${name} must be ${needed}, got ${String(value)}`);
}

/** Throws unless `value` is a finite number. */
export function requireFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) fail(name, value, 'a finite number');
}

/** Throws unless `value` is finite and greater than zero. */
export function requirePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) fail(name, value, 'a positive number');
}

/** Throws unless `min` ≤ `value` ≤ `max`. NaN fails. */
export function requireInRange(name: string, value: number, min: number, max: number): void {
  if (!(value >= min && value <= max)) fail(name, value, `from ${min} to ${max}`);
}

/** Throws unless `value` is a whole number, zero or more. */
export function requireCount(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) fail(name, value, 'a whole number, 0 or more');
}

/** Throws unless `v` has finite components and is not zero, so that it has a direction. */
export function requireDirection(name: string, v: readonly [number, number, number]): void {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (!Number.isFinite(length) || length === 0) fail(name, v, 'a finite, non-zero vector');
}
