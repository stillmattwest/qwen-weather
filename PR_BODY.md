# PR: Location selector — typeahead search & ZIP code (U.S. only) (#13)

## Summary

The weather page was hardcoded to Atascadero, CA. This PR makes the page
location-driven and adds a selector so any U.S. location can be picked —
typeahead name search or a 5-digit ZIP code — with the selection carried in
the URL.

```text
views/index.ejs
  <h1>/<title>                 ← Selected Location name (or Atascadero default)
  location-selector
    search-box (#location-search) → /api/search?q= → typeahead.js dropdown
    zip-form (?zip=)             → server-side resolve → 302 redirect
  hero / Forecast / Day Detail  ← unchanged; only the location changes

src/geocoding.js (new)
  searchByName()  → Open-Meteo geocoding API, countryCode=US filter
  resolveZip()    → api.zippopotam.us, first/primary place
  normalizes to { name, latitude, longitude } at the module boundary

src/cache.js
  getData(key) — one entry per location key; 4h absolute expiry,
  stale-serve, single-flight dedupe, error card all per location

src/server.js
  selectLocation()  — ?lat=&lon=&name= or Atascadero, CA fallback
  /api/search       — typeahead JSON endpoint; failures → inline message
  /?zip=            — valid ZIP → 302 to ?lat=&lon=&name=;
                      invalid/failing → inline zipError, weather unaffected
```

No new dependencies: typeahead is vanilla JS (`public/typeahead.js`,
debounced fetch) and the ZIP input is a plain form submit handled
server-side.

## Evidence

**Before:** one hardcoded location; no search UI; cache held a single entry.

**After:** 32/32 tests pass through the single HTTP seam (stubbed
transports, injectable fake clock), including 15 new ones:

```text
✔ no location parameters still shows the default Atascadero, CA
✔ ?lat=&lon=&name= renders that location's Conditions and Forecast
✔ ?day= selection works on top of a selected location
✔ invalid or missing location parameters fall back to Atascadero, CA
✔ cache stores one entry per location: a second location does not evict the first
✔ single-flight dedupe is per location
✔ stale-serve and error card behavior still hold per location
✔ typeahead: /api/search returns matching U.S. locations as JSON
✔ typeahead: geocoding failure returns a friendly inline message, not a page break
✔ ZIP form: valid ZIP resolves to a location and redirects to a shareable URL
✔ ZIP form: a ZIP that maps to multiple places resolves to the first result
✔ ZIP form: invalid input is rejected inline with no geocoding call
✔ ZIP form: geocoding failure shows a friendly inline message without breaking the page
✔ typeahead UI is present on the page with a search box and dropdown
```

Live upstream smoke test (no stubs):

```text
$ curl /api/search?q=San%20Jose
{"results":[{"name":"San Jose, CA","latitude":37.33939,"longitude":-121.89496}, ...]}

$ curl -o /dev/null -w "%{http_code} %{redirect_url}" /?zip=95112
302 http://…/?lat=37.3476&lon=-121.887&name=San%20Jose%2C%20CA

$ curl /?lat=40.71&lon=-74.01&name=New%20York%2C%20NY | grep '<h1'
<h1 …>New York, NY</h1>
```

## Merge Danger

**Door:** two-way

The URL format (`?lat=&lon=&name=`) and cache keys are additive; no data is
persisted, no migrations, no cookies. Rolling back reverts to the hardcoded
Atascadero page.

**Blast Radius:** layout

The location selector adds a section above the hero, shifting the page down
slightly; existing links and deep links keep working via the default
fallback.
