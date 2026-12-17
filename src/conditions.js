/**
 * WMO weather code -> icon name mapping, isolated in one module.
 * Icon assets live in public/icons/<name>.svg and are served as static files.
 */
const ICON_BY_CODE = {
  "0": "clear",
  "1": "partly-cloudy",
  "2": "partly-cloudy",
  "3": "cloudy",
  "45": "fog",
  "48": "fog",
  "51": "drizzle",
  "53": "drizzle",
  "55": "drizzle",
  "61": "rain",
  "63": "rain",
  "65": "rain",
  "71": "snow",
  "73": "snow",
  "75": "snow",
  "77": "snow",
  "80": "rain",
  "81": "rain",
  "82": "rain",
  "85": "snow",
  "86": "snow",
  "95": "thunderstorm",
  "96": "thunderstorm",
  "99": "thunderstorm",
};

export function iconFor(weatherCode) {
  return ICON_BY_CODE[String(weatherCode)] ?? "cloudy";
}

export function iconUrl(weatherCode) {
  return `/icons/${iconFor(weatherCode)}.svg`;
}

const LABELS = {
  clear: "Clear",
  "partly-cloudy": "Partly cloudy",
  cloudy: "Cloudy",
  fog: "Fog",
  drizzle: "Drizzle",
  rain: "Rain",
  snow: "Snow",
  thunderstorm: "Thunderstorm",
};

export function describeCondition(weatherCode) {
  const name = iconFor(weatherCode);
  return LABELS[name];
}