// Static configuration.
// LOCATION is the default fallback (Atascadero, CA) used when no location is
// specified in the URL; the location selector (#13) can address any location
// via ?lat=&lon=&name= query parameters.

export const LOCATION = {
  name: "Atascadero, CA",
  latitude: 35.2823,
  longitude: -120.67,
};

export const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours, absolute expiry
export const PORT = 5090;
export const HOST = "0.0.0.0";

export function buildOpenMeteoUrl({ latitude, longitude }) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,weather_code",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    hourly: "temperature_2m,precipitation_probability",
    forecast_days: "10",
    timezone: "America/Los_Angeles",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}