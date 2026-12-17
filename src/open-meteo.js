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
  const hourly = raw.hourly ?? {};
  const days = (daily.time ?? []).map((date, i) => ({
    date,
    weatherCode: daily.weather_code?.[i] ?? null,
    maxF: cToF(daily.temperature_2m_max?.[i]),
    minF: cToF(daily.temperature_2m_min?.[i]),
    precipitationProbability: daily.precipitation_probability_max?.[i] ?? null,
    sunrise: formatLocalTime(daily.sunrise?.[i]),
    sunset: formatLocalTime(daily.sunset?.[i]),
    hourly: hourlyOfDay(hourly, date),
  }));
  return {
    current: {
      temperatureF: cToF(cur.temperature_2m),
      weatherCode: cur.weather_code ?? null,
      time: cur.time ?? null,
    },
    days,
  };
}

// Open-Meteo returns times already in the requested timezone; slice the
// ISO string to a 12-hour AM/PM label (e.g. "7:05 AM").
function formatLocalTime(iso) {
  if (typeof iso !== "string") return null;
  const match = iso.match(/^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const suffix = hour < 12 ? "AM" : "PM";
  const hour12 = ((hour + 11) % 12) + 1; // 0 -> 12, 13 -> 1, ...
  return `${hour12}:${match[2]} ${suffix}`;
}

// Group the flat hourly arrays by local date: 24 hourly points per day.
function hourlyOfDay(hourly, date) {
  const times = hourly.time ?? [];
  const temps = hourly.temperature_2m?.map?.((c) => cToF(c));
  const precip = hourly.precipitation_probability ?? [];
  const points = [];
  times.forEach((time, i) => {
    if (typeof time === "string" && time.startsWith(`${date}T`)) {
      points.push({
        hour: Number(time.slice(11, 13)),
        temperatureF: temps?.[i] ?? null,
        precipitationProbability: precip[i] ?? null,
      });
    }
  });
  return points;
}