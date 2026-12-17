/**
 * The only module that talks to the geocoding upstreams:
 *
 * - Name search: Open-Meteo's geocoding API, restricted to U.S. results via
 *   its `countryCode` country filter (verified server-side).
 * - ZIP resolution: a free U.S. ZIP -> lat/lon + place-name resolver
 *   (api.zippopotam.us); a ZIP that maps to multiple places resolves to the
 *   first/primary result.
 *
 * `transport` is an injectable async (url) => raw JSON payload so tests can
 * stub the network without touching internals (same pattern as the
 * Open-Meteo weather client). Upstream responses are normalized at the module
 * boundary into a single location shape: { name, latitude, longitude }.
 */

export const SEARCH_URL = "https://geocoding-api.open-meteo.com/v1/search";
export const ZIP_URL = "https://api.zippopotam.us";

// U.S. state names -> USPS abbreviations, so name-search results read like
// "San Jose, CA" instead of "San Jose, California".
const STATE_ABBREVIATIONS = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR",
  California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME",
  Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE",
  Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
  "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA",
  "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

export function createGeocodingClient({ transport } = {}) {
  const fetchJson =
    transport ??
    (async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Geocoding service responded with HTTP ${res.status}`);
      return res.json();
    });

  /**
   * Typeahead name search: matching U.S. places for a location name.
   * Returns an array of { name, latitude, longitude }.
   */
  async function searchByName(query, { count = 5 } = {}) {
    const url = new URL(SEARCH_URL);
    url.searchParams.set("name", query);
    url.searchParams.set("count", String(count));
    url.searchParams.set("countryCode", "US"); // U.S. only
    const raw = await fetchJson(url.toString());
    return (raw.results ?? []).map(normalizeSearchResult);
  }

  /**
   * ZIP resolution: a 5-digit U.S. ZIP code -> one location. A ZIP that maps
   * to multiple places resolves to the first/primary result.
   */
  async function resolveZip(zip) {
    const raw = await fetchJson(`${ZIP_URL}/us/${encodeURIComponent(zip)}`);
    const place = raw.places?.[0];
    if (!place) {
      throw new Error(`ZIP code ${zip} could not be resolved to a location.`);
    }
    return normalizePlace(place);
  }

  return { searchByName, resolveZip };
}

// Name search: "San Jose" + "California" -> "San Jose, CA" (state abbreviated).
function normalizeSearchResult(result) {
  return {
    name: formatPlaceName(result.name, result.admin1),
    latitude: result.latitude,
    longitude: result.longitude,
  };
}

// ZIP resolver places carry the state abbreviation already.
function normalizePlace(place) {
  return {
    name: formatPlaceName(place["place name"], place["state abbreviation"] ?? place.state),
    latitude: Number(place.latitude),
    longitude: Number(place.longitude),
  };
}

function formatPlaceName(name, region) {
  const abbreviated = STATE_ABBREVIATIONS[region] ?? region;
  return abbreviated ? `${name}, ${abbreviated}` : name;
}

/**
 * Validate a 5-digit U.S. ZIP code without touching upstream. Returns the
 * normalized ZIP or null when the input is invalid (e.g. "1234", "abc",
 * "123456789").
 */
export function isValidZip(zip) {
  return typeof zip === "string" && /^\d{5}$/.test(zip);
}

/**
 * Validate a ?lat=&lon= pair from the query string. Returns the parsed
 * location or null when either coordinate is missing or not a finite number
 * inside its valid range.
 */
export function parseCoordinates(latParam, lonParam) {
  const latitude = Number(latParam);
  const longitude = Number(lonParam);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  return { latitude, longitude };
}

export function locationKey({ latitude, longitude }) {
  return `${latitude},${longitude}`;
}

/** Inverse of locationKey: cache key -> { latitude, longitude }. */
export function parseLocationKey(key) {
  const [latitude, longitude] = key.split(",").map(Number);
  return { latitude, longitude };
}
