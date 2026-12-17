import { CACHE_TTL_MS } from "./config.js";

/**
 * In-process cache with 4-hour ABSOLUTE expiry (not sliding), one entry per
 * location, and single-flight dedupe: concurrent requests for the same
 * location share exactly one upstream fetch, while different locations are
 * cached and fetched independently.
 *
 * `load` is the upstream fetch function and receives the location key;
 * `now` is an injectable clock (defaults to Date.now) so tests can fake time.
 */
export function createWeatherCache({ load, now = () => Date.now(), ttl = CACHE_TTL_MS }) {
  const entries = new Map(); // key -> { data, fetchedAt, error }
  const inflightByKey = new Map(); // key -> shared promise

  function isFresh(ts) {
    return ts !== undefined && now() - ts < ttl;
  }

  function currentEntry(key) {
    const entry = entries.get(key);
    if (entry && isFresh(entry.fetchedAt)) return entry;
    return null; // stale or empty
  }

  async function getData(key) {
    const fresh = currentEntry(key);
    if (fresh) return { ...fresh, status: "fresh" };

    if (!inflightByKey.has(key)) {
      inflightByKey.set(
        key,
        doFetch(key).finally(() => {
          inflightByKey.delete(key);
        })
      );
    }
    const inflightResult = await inflightByKey.get(key);

    if (inflightResult.error) {
      // Upstream failure: serve stale data if we have any.
      const entry = entries.get(key);
      if (entry) {
        return {
          data: entry.data,
          fetchedAt: entry.fetchedAt,
          error: inflightResult.error,
          status: "stale",
        };
      }
      return { data: null, fetchedAt: null, error: inflightResult.error, status: "error" };
    }

    const fetchedAt = now();
    entries.set(key, { data: inflightResult.data, fetchedAt });
    return { data: inflightResult.data, fetchedAt, status: "fresh" };
  }

  async function doFetch(key) {
    try {
      const data = await load(key);
      return { data };
    } catch (error) {
      return { error };
    }
  }

  return { getData };
}
