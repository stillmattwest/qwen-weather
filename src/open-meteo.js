import { buildOpenMeteoUrl, LOCATION } from "./config.js";

/**
 * The only module that talks to the Open-Meteo upstream API.
 * `transport` is an injectable async (url) => raw JSON payload so tests can
 * stub the network without touching internals. Defaults to global fetch.
 */
export function createOpenMeteoClient({ transport } = {}) {
  const fetchJson =
    transport ??
    (async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Open-Meteo responded with HTTP ${res.status}`);
      return res.json();
    });

  async function load() {
    const raw = await fetchJson(buildOpenMeteoUrl(LOCATION));
    return normalize(raw);
  }

  return { load };
}

// Client boundary: upstream °C is converted to °F here, once.
const cToF = (c) => Math.round(c * 9 / 5 + 32);

function normalize(raw) {
  const cur = raw.current ?? {};
  const daily = raw.daily ?? {};
  return {
    current: {
      temperatureF: cToF(cur.temperature_2m),
      weatherCode: cur.weather_code ?? null,
      time: cur.time ?? null,
    },
    days: (daily.time ?? []).map((date, i) => ({
      date,
      weatherCode: daily.weather_code?.[i] ?? null,
      maxF: cToF(daily.temperature_2m_max?.[i]),
      minF: cToF(daily.temperature_2m_min?.[i]),
      precipitationProbability: daily.precipitation_probability_max?.[i] ?? null,
    })),
  };
}