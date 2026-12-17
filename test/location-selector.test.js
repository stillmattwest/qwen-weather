import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";

function stubTransport(payload) {
  const calls = [];
  const transport = async (url) => {
    calls.push(url);
    return payload;
  };
  return { calls, transport };
}

const samplePayload = (overrides = {}) => ({
  current: { time: "2026-12-16T10:00", temperature_2m: 12, weather_code: 0 },
  daily: {
    time: Array.from({ length: 10 }, (_, i) => `2026-12-${String(16 + i).padStart(2, "0")}`),
    weather_code: [0, 1, 2, 3, 45, 51, 61, 63, 71, 95],
    temperature_2m_max: [22, 21, 20, 18, 15, 14, 12, 12, 10, 9],
    temperature_2m_min: [7, 6, 5, 4, 3, 2, 1, 1, 0, -2],
    precipitation_probability_max: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90],
    sunrise: Array.from({ length: 10 }, (_, i) => `2026-12-${String(16 + i).padStart(2, "0")}T07:05`),
    sunset: Array.from({ length: 10 }, (_, i) => `2026-12-${String(16 + i).padStart(2, "0")}T16:52`),
    ...overrides,
  },
  hourly: {
    time: Array.from({ length: 240 }, (_, i) => {
      const day = String(16 + Math.floor(i / 24)).padStart(2, "0");
      const hour = String(i % 24).padStart(2, "0");
      return `2026-12-${day}T${hour}:00`;
    }),
    temperature_2m: Array.from({ length: 240 }, (_, i) => 10 + (i % 5)),
    precipitation_probability: Array.from({ length: 240 }, (_, i) => (i % 10) * 10),
  },
});

async function startApp({ transport, now }) {
  const app = createApp({ transport, now });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, server };
}

test("no location parameters still shows the default Atascadero, CA", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /<title>Weather — Atascadero, CA<\/title>/);
    assert.match(html, /<h1[^>]*>Atascadero, CA<\/h1>/);
    const url = new URL(calls[0]);
    assert.equal(url.searchParams.get("latitude"), "35.2823");
    assert.equal(url.searchParams.get("longitude"), "-120.67");
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});

test("?lat=&lon=&name= renders that location's Conditions and Forecast", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(
      `${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`
    );
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /<title>Weather — San Jose, CA<\/title>/);
    assert.match(html, /<h1[^>]*>San Jose, CA<\/h1>/);
    // The upstream call uses the selected coordinates.
    const url = new URL(calls[0]);
    assert.equal(url.searchParams.get("latitude"), "37.36");
    assert.equal(url.searchParams.get("longitude"), "-121.99");
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});

test("?day= selection works on top of a selected location", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(
      `${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA&day=2026-12-18`
    );
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /<title>Weather — San Jose, CA<\/title>/);
    assert.match(html, /aria-label="Selected Day"/);
    assert.match(html, /68&deg;F/);
    // Forecast links preserve the selected location (&amp; in HTML source).
    assert.match(
      html,
      /href="\/\?lat=37\.36&amp;lon=-121\.99&amp;name=San%20Jose%2C%20CA&amp;day=2026-12-18"/
    );
  } finally {
    server.close();
  }
});

test("invalid or missing location parameters fall back to Atascadero, CA", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    for (const query of [
      "lat=not-a-number&lon=999",
      "lat=999&lon=-999",
      "lat=37.36", // missing lon
      "",
    ]) {
      const res = await fetch(`${base}/?${query}`);
      const html = await res.text();
      assert.equal(res.status, 200);
      assert.match(html, /<h1[^>]*>Atascadero, CA<\/h1>/);
    }
    const url = new URL(calls[0]);
    assert.equal(url.searchParams.get("latitude"), "35.2823");
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});

test("cache stores one entry per location: a second location does not evict the first", async () => {
  const callsByLocation = new Map();
  const transport = async (url) => {
    const parsed = new URL(url);
    const key = `${parsed.searchParams.get("latitude")},${parsed.searchParams.get("longitude")}`;
    callsByLocation.set(key, (callsByLocation.get(key) ?? 0) + 1);
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    await fetch(`${base}/`); // Atascadero
    await fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`); // San Jose
    await fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`); // again
    assert.equal(callsByLocation.get("35.2823,-120.67"), 1);
    assert.equal(callsByLocation.get("37.36,-121.99"), 1);
    assert.equal(callsByLocation.size, 2);
  } finally {
    server.close();
  }
});

test("single-flight dedupe is per location: concurrent requests for different locations fetch separately", async () => {
  let calls = 0;
  const transport = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 50));
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const responses = await Promise.all([
      fetch(`${base}/`),
      fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`),
      fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`),
    ]);
    for (const res of responses) assert.equal(res.status, 200);
    assert.equal(calls, 2, "one fetch per location");
  } finally {
    server.close();
  }
});

test("stale-serve and error card behavior still hold per location", async () => {
  let time = 1_000_000;
  const now = () => time;
  let fail = false;
  const transport = async () => {
    if (fail) throw new Error("upstream down");
    return samplePayload();
  };
  const { base, server } = await startApp({ transport, now });
  try {
    await fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`);
    time += 4 * 60 * 60 * 1000;
    fail = true;
    const res = await fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`);
    const html = await res.text();
    assert.equal(res.status, 200, "stale data should still be served");
    assert.match(html, /cache-banner/);
    assert.match(html, /Cached from/);
  } finally {
    server.close();
  }
});

test("typeahead: /api/search returns matching U.S. locations as JSON", async () => {
  const geoPayload = {
    results: [
      { name: "San Jose", latitude: 37.36, longitude: -121.99, admin1: "California" },
      { name: "San Jose", latitude: 37.38, longitude: -121.98, admin1: "California" },
    ],
  };
  const calls = [];
  const transport = async (url) => {
    calls.push(url);
    if (url.includes("geocoding-api.open-meteo.com")) return geoPayload;
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/api/search?q=San%20Jose`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.results.length, 2);
    assert.deepEqual(data.results[0], {
      name: "San Jose, CA",
      latitude: 37.36,
      longitude: -121.99,
    });
    // The upstream request restricts results to the U.S.
    const geoCall = calls.find((url) => url.includes("geocoding-api.open-meteo.com"));
    const geoUrl = new URL(geoCall);
    assert.equal(geoUrl.searchParams.get("name"), "San Jose");
    assert.equal(geoUrl.searchParams.get("countryCode"), "US");
  } finally {
    server.close();
  }
});

test("typeahead: geocoding failure returns a friendly inline message, not a page break", async () => {
  const transport = async (url) => {
    if (url.includes("geocoding-api.open-meteo.com")) throw new Error("geocoding down");
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/api/search?q=San%20Jose`);
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.match(data.error, /Location search is unavailable/);
    assert.equal(data.results.length, 0);
  } finally {
    server.close();
  }
});

test("ZIP form: valid ZIP resolves to a location and redirects to a shareable URL", async () => {
  const geoPayload = {
    country: "United States",
    "post code": "95112",
    places: [
      {
        "place name": "San Jose",
        longitude: "-121.887",
        latitude: "37.3476",
        state: "California",
        "state abbreviation": "CA",
      },
    ],
  };
  const transport = async (url) => {
    if (url.includes("api.zippopotam.us")) return geoPayload;
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/?zip=95112`, { redirect: "manual" });
    assert.equal(res.status, 302);
    const location = res.headers.get("location");
    assert.match(location, /lat=37\.3476/);
    assert.match(location, /lon=-121\.887/);
    assert.match(location, /name=San%20Jose%2C%20CA/);
    // Following the redirect loads the resolved location's weather.
    const follow = await fetch(`${base}${location}`);
    const html = await follow.text();
    assert.match(html, /<title>Weather — San Jose, CA<\/title>/);
  } finally {
    server.close();
  }
});

test("ZIP form: a ZIP that maps to multiple places resolves to the first result", async () => {
  const geoPayload = {
    places: [
      { "place name": "Holly", latitude: "36.5", longitude: "-77.9", "state abbreviation": "NC" },
      { "place name": "Other", latitude: "36.6", longitude: "-78.0", "state abbreviation": "NC" },
    ],
  };
  const transport = async (url) => {
    if (url.includes("api.zippopotam.us")) return geoPayload;
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/?zip=27501`, { redirect: "manual" });
    assert.equal(res.status, 302);
    assert.match(res.headers.get("location"), /name=Holly%2C%20NC/);
  } finally {
    server.close();
  }
});

test("ZIP form: invalid input is rejected inline with no geocoding call", async () => {
  const geoCalls = [];
  const weatherCalls = [];
  const transport = async (url) => {
    if (url.includes("api.zippopotam.us")) geoCalls.push(url);
    else if (url.includes("api.open-meteo.com")) weatherCalls.push(url);
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    for (const zip of ["1234", "abc", "123456789", ""]) {
      const res = await fetch(`${base}/?zip=${encodeURIComponent(zip)}`);
      const html = await res.text();
      assert.equal(res.status, 200);
      assert.match(html, /zip-error/);
      assert.match(html, /not a valid 5-digit U\.S\. ZIP code/);
      assert.equal(geoCalls.length, 0, `zip=${zip} should not trigger a geocoding call`);
    }
  } finally {
    server.close();
  }
});

test("ZIP form: geocoding failure shows a friendly inline message without breaking the page", async () => {
  const transport = async (url) => {
    if (url.includes("api.zippopotam.us")) throw new Error("zip resolver down");
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/?zip=95112`);
    const html = await res.text();
    assert.equal(res.status, 200, "the weather page should still render");
    assert.match(html, /<h1[^>]*>Atascadero, CA<\/h1>/, "default location still shown");
    assert.match(html, /zip-error/);
    assert.match(html, /resolve ZIP code 95112/);
  } finally {
    server.close();
  }
});

test("typeahead UI is present on the page with a search box and dropdown", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /id="location-search"/);
    assert.match(html, /id="search-results"/);
    assert.match(html, /id="zip-input"[^>]*name="zip"/);
    assert.match(html, /<script src="\/typeahead\.js" defer><\/script>/);
    // No new framework dependencies.
    assert.doesNotMatch(html, /react|vue|jquery/i);
  } finally {
    server.close();
  }
});

test("the search page renders the typeahead script and dropdown without breaking the weather page", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/?lat=37.36&lon=-121.99&name=San%20Jose%2C%20CA`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /id="location-search"/);
    assert.match(html, /<h1[^>]*>San Jose, CA<\/h1>/);
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});
