import { CACHE_TTL_MS } from "./config.js";

/**
 * In-process cache with 4-hour ABSOLUTE expiry (not sliding) and
 * single-flight dedupe: concurrent requests during an expiry window share
 * exactly one upstream fetch.
 *
 * `load` is the upstream fetch function; `now` is an injectable clock
 * (defaults to Date.now) so tests can fake time.
 */
export function createWeatherCache({ load, now = () => Date.now(), ttl = CACHE_TTL_MS }) {
  let entry = null; // { data, fetchedAt, error }
  let inflight = null; // single-flight: one shared promise

  function isFresh(ts) {
    return ts !== undefined && now() - ts < ttl;
  }

  function currentEntry() {
    if (entry && isFresh(entry.fetchedAt)) return entry;
    return null; // stale or empty
  }

  async function getData() {
    const fresh = currentEntry();
    if (fresh) return { ...fresh, status: "fresh" };

    if (!inflight) {
      inflight = doFetch().finally(() => {
        inflight = null;
      });
    }
    const inflightResult = await inflight;

    if (inflightResult.error) {
      // Upstream failure: serve stale data if we have any.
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
    entry = { data: inflightResult.data, fetchedAt };
    return { data: inflightResult.data, fetchedAt, status: "fresh" };
  }

  async function doFetch() {
    try {
      const data = await load();
      return { data };
    } catch (error) {
      return { error };
    }
  }

  return { getData };
}