/**
 * Single-flight execution: concurrent callers asking for the SAME key share
 * ONE in-progress promise instead of each starting their own work.
 *
 * Used by the tutor so that two students (or one student double-tapping)
 * asking the identical question at the same moment trigger ONE model
 * generation — the answer store only dedupes SEQUENTIAL asks, because it is
 * written after generation finishes.
 *
 * Pure and dependency-free so it runs in tests (node --experimental-strip-types).
 */

export interface FlightMap<K, V> {
  get(key: K): Promise<V> | undefined
  set(key: K, promise: Promise<V>): void
  delete(key: K): void
  size(): number
}

export function createFlightMap<K, V>(): FlightMap<K, V> {
  const m = new Map<K, Promise<V>>()
  return {
    get: (k) => m.get(k),
    set: (k, p) => void m.set(k, p),
    delete: (k) => void m.delete(k),
    size: () => m.size
  }
}

/**
 * Run `fn(key)` once per key while in flight; concurrent callers await the
 * same promise. The entry is removed once the promise settles (success OR
 * failure — a failed generation must not be memoized), so the next caller
 * after a failure starts fresh.
 */
export async function singleFlight<K, V>(
  flights: FlightMap<K, V>,
  key: K,
  fn: (key: K) => Promise<V>
): Promise<V> {
  const existing = flights.get(key)
  if (existing) return existing
  const p = fn(key).finally(() => flights.delete(key))
  flights.set(key, p)
  return p
}
