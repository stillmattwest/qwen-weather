import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HOST, PORT, LOCATION } from "./config.js";
import { createOpenMeteoClient } from "./open-meteo.js";
import { createWeatherCache } from "./cache.js";
import {
  createGeocodingClient,
  isValidZip,
  locationKey,
  parseCoordinates,
  parseLocationKey,
} from "./geocoding.js";
import { iconUrl, describeCondition } from "./conditions.js";
import { temperatureSparkline, precipitationBars } from "./charts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ transport, now } = {}) {
  const client = createOpenMeteoClient({ transport });
  const cache = createWeatherCache({
    load: (key) => client.load(parseLocationKey(key)),
    now,
  });
  const geocoding = createGeocodingClient({ transport });

  const app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "..", "views"));
  app.use(express.static(path.join(__dirname, "..", "public")));

  // The page route. The selected location is carried in the query string:
  //   ?lat=&lon=&name=   selects a location (shareable, survives reloads)
  //   ?zip=              a plain form submit resolved server-side
  //   ?day=              selects a Forecast row on top of the active location
  app.get("/", async (req, res) => {
    // ZIP form submit: resolved server-side, then redirected so the URL
    // reflects the resolved location (shareable, survives reloads).
    let zipError = null;
    let redirectUrl = null;
    if (typeof req.query.zip === "string") {
      const zip = req.query.zip;
      if (!isValidZip(zip)) {
        // Invalid input is rejected inline; no upstream call is made.
        zipError = `“${zip}” is not a valid 5-digit U.S. ZIP code.`;
      } else {
        try {
          const place = await geocoding.resolveZip(zip);
          redirectUrl = `/?lat=${place.latitude}&lon=${place.longitude}&name=${encodeURIComponent(place.name)}`;
        } catch {
          // Geocoding failure: friendly inline message near the ZIP input;
          // the weather page still serves the default location.
          zipError = `We couldn't resolve ZIP code ${zip} right now. Please try again.`;
        }
      }
    }
    if (redirectUrl) return res.redirect(redirectUrl);

    // No (valid) ZIP: the selected location comes from ?lat=&lon=&name=, or
    // falls back to the Atascadero, CA default.
    const location = selectLocation(req.query);
    const result = await cache.getData(locationKey(location));
    if (result.error && !result.data) {
      return res.status(503).render("error", { layout: false });
    }
    const days = result.data?.days ?? [];
    // ?day= selects a Forecast row; an invalid or out-of-range value silently
    // falls back to the default hero (no day selected).
    const selectedDay =
      days.find((day) => day.date === req.query.day) ?? null;
    const dayDetail = selectedDay
      ? {
          temperatureChart: temperatureSparkline(selectedDay),
          precipitationChart: precipitationBars(selectedDay),
        }
      : null;
    // Links keep the selected location so ?day= works on top of any location.
    const locationQuery =
      location.selected && location.name
        ? `lat=${encodeURIComponent(location.latitude)}&lon=${encodeURIComponent(location.longitude)}&name=${encodeURIComponent(location.name)}`
        : null;
    const hrefBase = locationQuery ? `/?${locationQuery}` : "/";
    const dayHref = (date) =>
      `${hrefBase}${locationQuery ? "&" : "?"}day=${date}`;

    res.render("index", {
      ...pageContext(location, result),
      locationName: location.name ?? LOCATION.name,
      dayDetail,
      selectedDay,
      zipError,
      hrefBase,
      dayHref,
    });
  });

  // Typeahead endpoint: debounced query from the search box, returning
  // matching U.S. locations as JSON. Geocoding failures are reported as an
  // inline-friendly message instead of breaking the page.
  app.get("/api/search", async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!query) {
      return res.json({ results: [] });
    }
    try {
      const results = await geocoding.searchByName(query);
      return res.json({ results });
    } catch {
      return res.status(503).json({
        results: [],
        error: "Location search is unavailable right now. Please try again.",
      });
    }
  });

  return app;
}

/**
 * Resolve the page's location from the query string: valid ?lat=&lon= select
 * that location; anything missing or invalid falls back to the Atascadero, CA
 * default (existing behavior preserved).
 */
function selectLocation(query) {
  const coordinates = parseCoordinates(query.lat, query.lon);
  if (!coordinates) return { ...LOCATION, name: LOCATION.name, selected: false };
  const name = typeof query.name === "string" && query.name.trim() ? query.name.trim() : null;
  return { ...coordinates, name, selected: true };
}

function pageContext(location, result) {
  return {
    current: result?.data?.current ?? null,
    days: result?.data?.days ?? [],
    fetchedAtLabel: formatFetchedAt(result ? result.fetchedAt : null),
    cachedFromLabel:
      result?.status === "stale" && result.data
        ? formatFetchedAt(result.fetchedAt)
        : null,
    iconUrl,
    describeCondition,
  };
}

export function startServer(options) {
  const app = createApp(options);
  const server = app.listen(PORT, HOST);
  server.on("listening", () => {
    console.log(`Local Weather listening on http://${HOST}:${PORT}`);
  });
  return server;
}

function formatFetchedAt(timestamp) {
  if (timestamp === null || timestamp === undefined) return null;
  const d = new Date(timestamp);
  const time = d.toLocaleTimeString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
  });
  const date = d.toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
  });
  return `${date}, ${time}`;
}

// Only start when run directly (tests import createApp).
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}
