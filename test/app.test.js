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
    ...overrides,
  },
});

async function startApp({ transport, now }) {
  const app = createApp({ transport, now });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, server };
}

test("renders current conditions and a ten-day forecast", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    // Current conditions: 12°C -> 54°F with a clear icon.
    assert.match(html, /54°F|54&deg;F/);
    assert.match(html, /src="\/icons\/clear\.svg"/);
    // Ten forecast rows, today first, with high/low °F and precipitation probability.
    for (const d of ["2026-12-16", "2026-12-17", "2026-12-18"]) {
      assert.match(html, new RegExp(`day-${d}`));
    }
    assert.match(html, /72&deg;F/);
    assert.match(html, /45&deg;F/);
    assert.match(html, /60%/);
    // Exactly one upstream call.
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});

test("serves bundled icons as static files", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    for (const name of ["clear", "partly-cloudy", "cloudy", "fog", "drizzle", "rain", "snow", "thunderstorm"]) {
      const res = await fetch(`${base}/icons/${name}.svg`);
      assert.equal(res.status, 200, `${name}.svg should be served`);
      assert.match(res.headers.get("content-type"), /image\/svg/);
    }
  } finally {
    server.close();
  }
});

test("cache expiry is absolute: fresh cache avoids upstream, expired cache refetches", async () => {
  let time = 1_000_000;
  const now = () => time;
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport, now });
  try {
    await fetch(`${base}/`);
    await fetch(`${base}/`);
    assert.equal(calls.length, 1, "second request should be served from cache");

    // Just under 4 hours: still fresh.
    time += 4 * 60 * 60 * 1000 - 1;
    await fetch(`${base}/`);
    assert.equal(calls.length, 1, "cache is not sliding; near-expiry still fresh");

    // At or over 4 hours: stale, refetch.
    time += 1;
    await fetch(`${base}/`);
    assert.equal(calls.length, 2, "expired cache triggers a refetch");
  } finally {
    server.close();
  }
});

test("single-flight: concurrent requests trigger exactly one upstream fetch", async () => {
  let calls = 0;
  const transport = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 50)); // simulate slow upstream
    return samplePayload();
  };
  const { base, server } = await startApp({ transport });
  try {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => fetch(`${base}/`))
    );
    for (const res of responses) assert.equal(res.status, 200);
    assert.equal(calls, 1, "exactly one upstream fetch for concurrent requests");
  } finally {
    server.close();
  }
});

test("upstream failure after cache expiry serves stale data with a cached-from banner", async () => {
  let time = 1_797_440_400_000; // 2026-12-16T09:00:00-08:00
  const now = () => time;
  let fail = false;
  const transport = async () => {
    if (fail) throw new Error("upstream down");
    return samplePayload();
  };
  const { base, server } = await startApp({ transport, now });
  try {
    await fetch(`${base}/`); // populates cache

    // Cache goes stale (4-hour absolute expiry), then upstream fails.
    time += 4 * 60 * 60 * 1000;
    fail = true;
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200, "stale data should still be served");
    assert.match(html, /cache-banner/);
    assert.match(html, /Cached from/);
    // The stale timestamp is rendered, not a debug artifact.
    assert.match(html, /Cached from[^<]*Dec 16, 9:00 AM/);
    assert.doesNotMatch(html, /upstream down/);
  } finally {
    server.close();
  }
});

test("fresh data is served without a cached-from banner", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.doesNotMatch(html, /cache-banner/);
  } finally {
    server.close();
  }
});

test("upstream failure with no cached data renders an error card", async () => {
  const transport = async () => {
    throw new Error("upstream down");
  };
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 503);
    assert.match(html, /error-card/);
  } finally {
    server.close();
  }
});

test("?day= selects a Forecast row and swaps the hero to that day", async () => {
  const { calls, transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/?day=2026-12-18`);
    const html = await res.text();
    assert.equal(res.status, 200);
    // Hero shows the selected day's icon, High/Low °F and date label
    // instead of Current Conditions. Day 3 of the sample: max 20°C=68°F,
    // min 5°C=41°F, weather_code 2.
    assert.match(html, /aria-label="Selected Day"/);
    assert.match(html, /src="\/icons\/partly-cloudy\.svg"/);
    assert.match(html, /68&deg;F/);
    assert.match(html, /41&deg;F/);
    assert.match(html, /2026-12-18<\/span>/);
    // The selected row carries aria-current="true" and the selected class.
    assert.match(html, /class="forecast-link selected" href="\/\?day=2026-12-18" aria-current="true"/);
    // A "Current Conditions" link clears the selection.
    assert.match(html, /<a class="current-link" href="\/">Current Conditions<\/a>/);
    // Still exactly one upstream call.
    assert.equal(calls.length, 1);
  } finally {
    server.close();
  }
});

test("an invalid or out-of-range ?day= silently falls back to the default hero", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    for (const day of ["2026-13-99", "2027-01-01", "not-a-date", ""]) {
      const res = await fetch(`${base}/?day=${encodeURIComponent(day)}`);
      const html = await res.text();
      assert.equal(res.status, 200, `?day=${day} should still render`);
      assert.match(html, /aria-label="Current Conditions"/);
      assert.doesNotMatch(html, /aria-label="Selected Day"/);
      assert.doesNotMatch(html, /aria-current="true"/);
      assert.doesNotMatch(html, /class="current-link"/);
    }
  } finally {
    server.close();
  }
});

test("no ?day= shows the default hero and every row links to select a day", async () => {
  const { transport } = stubTransport(samplePayload());
  const { base, server } = await startApp({ transport });
  try {
    const res = await fetch(`${base}/`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /aria-label="Current Conditions"/);
    assert.doesNotMatch(html, /aria-label="Selected Day"/);
    // Every Forecast row is a link that selects that day via ?day=.
    for (const d of ["2026-12-16", "2026-12-17", "2026-12-25"]) {
      assert.match(html, new RegExp(`href="/?\\?day=${d}"`));
    }
    assert.doesNotMatch(html, /aria-current="true"/);
  } finally {
    server.close();
  }
});