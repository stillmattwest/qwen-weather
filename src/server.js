import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HOST, PORT } from "./config.js";
import { createOpenMeteoClient } from "./open-meteo.js";
import { createWeatherCache } from "./cache.js";
import { iconUrl, describeCondition } from "./conditions.js";
import { temperatureSparkline, precipitationBars } from "./charts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ transport, now } = {}) {
  const client = createOpenMeteoClient({ transport });
  const cache = createWeatherCache({ load: () => client.load(), now });

  const app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "..", "views"));
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/", async (req, res) => {
    const result = await cache.getData();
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
    res.render("index", {
      locationName: "Atascadero, CA",
      current: result.data?.current ?? null,
      days,
      selectedDay,
      dayDetail,
      fetchedAtLabel: formatFetchedAt(result.data ? result.fetchedAt : null),
      cachedFromLabel:
        result.status === "stale" && result.data
          ? formatFetchedAt(result.fetchedAt)
          : null,
      iconUrl,
      describeCondition,
    });
  });

  return app;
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