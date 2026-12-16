# Spec: Local Weather App

## Problem Statement

A resident of Atascadero, CA wants a pleasant, zero-setup weather application: open it and immediately see the **Current Conditions** and a ten-day **Forecast** with recognizable icons — no account, no configuration, no API key hunting.

## Solution

A small Express app served at `http://localhost:5090` that renders server-side HTML (EJS) with HTMX as a thin enhancement layer and Tailwind for styling. The server fetches the **Forecast** and **Current Conditions** from Open-Meteo (no API key), caches them in memory with a 4-hour absolute expiry, and renders them into a hero section plus ten forecast rows, each with an icon, high/low temperature, precipitation probability, and date. Icons are bundled SVG assets mapped from WMO weather codes; the Tailwind build is a CLI compile step producing one purged CSS file.

## User Stories

1. As a resident of Atascadero, I want to see the current temperature and **Conditions** when I open the app, so that I know what to wear before stepping outside.
2. As a resident, I want a ten-day **Forecast**, so that I can plan ahead for the coming week.
3. As a user, I want an icon for each day's **Conditions**, so that I can understand the weather at a glance without reading text.
4. As a user, I want high and low temperatures shown in °F, so that I read temperatures in familiar US units.
5. As a user, I want precipitation probability on each **Forecast** day, so that I know whether to bring an umbrella.
6. As a user, I want each **Forecast** day labeled with its date, so that I can map days to my calendar.
7. As a user, I want today included as the first day of the **Forecast**, so that the first row is immediately useful to me.
8. As a user, I want the page to respond instantly without waiting on Open-Meteo on every visit, thanks to caching, so that the app feels snappy.
9. As a user, I want a banner showing when data was last fetched when the app serves cached data, so that I know how fresh the **Forecast** is.
10. As a user, I want that banner to visually match the app's UI style, so that it feels like part of the design rather than a debug artifact.
11. As a user, I want a friendly error card when no data has ever been fetched, so that I understand why the page is empty instead of seeing a blank screen.
12. As a user, I want stale-serve behavior when Open-Meteo is unreachable, so that the app keeps working during upstream outages.
13. As a user, I want icons bundled with the app rather than loaded from a third-party CDN, so that rendering doesn't depend on external services.
14. As a user, I want a pleasant, polished visual design (Tailwind), so that the app feels finished rather than a bare table of numbers.
15. As a user, I want the app at a predictable address on port 5090, so that I can bookmark it.
16. As a user, I want to use the app without creating accounts or API keys, so that I can get weather instantly.
17. As an operator, I want concurrent requests during an expiry window to trigger exactly one upstream fetch, so that Open-Meteo is never hammered by duplicate requests.
18. As an operator, I want the app to listen on 0.0.0.0:5090, so that the sandbox can publish it to the host.
19. As a developer, I want the WMO weather code → icon mapping isolated in one module, so that adding new icons or refining categories is a single-file change.
20. As a developer, I want the Open-Meteo client to be the only module that talks to the upstream API, so that swapping data sources later touches one place.

## Implementation Decisions

- **Stack**: Node + Express, EJS server-rendered views, HTMX (no refresh button — cache freshness governs updates), Tailwind via CLI build step (`@tailwindcss/cli`, single purged CSS file, no browser CDN).
- **Data source**: Open-Meteo, fetched server-side only. Requested daily variables: `weather_code`, `temperature_2m_max`, `temperature_2m_min`, `precipitation_probability_max`; `forecast_days=10`; current conditions (`temperature_2m`, `weather_code`); `timezone=America/Los_Angeles` so **Forecast** rows align with local calendar days.
- **Location**: Atascadero, CA hardcoded (35.2823, -120.6700) as a config constant; no search UI.
- **Units**: °F and mph fixed; the client converts upstream °C values to °F at the module boundary. No toggle in v1.
- **Cache**: In-process memory, **absolute expiry** — a fetch is considered stale when the last successful fetch is ≥ 4 hours old at view time (not sliding). Single-flight dedupe: concurrent requests during an expiry window share one upstream fetch. On upstream failure: serve stale data with a "cached from {time}" banner; show an error card only when no cached data exists at all.
- **Icons**: Bundled MIT-licensed SVG set served as static files; a `conditions` module maps WMO weather codes to icon names (clear, partly cloudy, overcast, fog, drizzle, rain, snow, thunderstorm categories).
- **Serving**: Listen on `0.0.0.0:5090`.

## Testing Decisions

- **One seam: HTTP.** Tests drive the Express app end-to-end (request in, HTML/status out) with the Open-Meteo transport stubbed and an injectable fake clock. Cache expiry (4-hour absolute), single-flight dedupe, the stale banner, and the error card are all observable through this single seam.
- Icon mapping is verified through rendered HTML (the correct icon asset is referenced for a stubbed weather code) — no separate unit seam for the mapping module.
- Prior art: none — the repo is greenfield; use Node's built-in test runner plus a supertest-style HTTP helper and a stubbed fetch transport.
- Tests assert only external behavior (status codes, rendered markup, upstream call counts), never implementation internals.

## Out of Scope

- Location search or multiple locations
- Unit toggle (°C, km/h)
- Refresh button or auto-polling
- Day/night icon variants
- Offline/PWA support, service workers
- Authentication, databases, persistence
- Historical weather data
- Deployment beyond local serving on port 5090

## Further Notes

- Outbound internet is required at runtime to reach Open-Meteo; connectivity from this sandbox was verified during design.
- No ADR was recorded: every decision is trivially reversible and none is surprising without the conversation that produced it. `GLOSSARY.md` holds the vocabulary (**Forecast**, **Conditions**, **Current Conditions**).