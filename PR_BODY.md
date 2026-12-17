## Summary

One cached upstream fetch now asks for hourly temperature, hourly precipitation probability, and daily sunrise/sunset alongside the existing parameters — no second call. The **Selected Day** hero gains a **Day Detail** below the icon/high-low: an hourly temperature sparkline, precipitation-probability bars on the same hour axis, and sunrise/sunset times.

```text
src/config.js        buildOpenMeteoUrl: +hourly=temperature_2m,precipitation_probability
                    +daily sunrise,sunset            (one fetch, unchanged cache/expiry/dedupe)
src/open-meteo.js    normalize(): group hourly arrays by local date,
                    °C→°F once, formatLocalTime() → "7:05 AM" / "4:52 PM"
src/charts.js        temperatureSparkline()  SVG polyline + circles, hour labels,
                    role="img" + aria-label "Hourly temperatures for <date>: min°F to max°F",
                    in-chart "Temperature" label, per-point CSS tooltip (e.g. "65°F")
                    precipitationBars()      SVG rects sharing the same hour axis,
                    in-chart "Precipitation" label, per-bar "xx%" tooltip
views/index.ejs      Day Detail section below the Selected Day hero
src/tailwind.css     day-detail, hourly-chart, day-detail-sun utilities
```

```diff
 src/config.js
   daily: "…,precipitation_probability_max",
+  hourly: "temperature_2m,precipitation_probability",
+  daily: "…,sunrise,sunset",
```

Out of scope (agreed in design): hourly icons, `is_day` shading, apparent temperature, wind, UV index.

## Evidence

**Before:** `?day=` showed only the icon, high/low, and date.

**After:** rendered HTML for the Selected Day (transport stubbed) carries the charts and sun times:

```html
<svg class="hourly-chart" viewBox="0 0 600 98" role="img"
     aria-label="Hourly temperatures for 2026-12-18: 50°F to 57°F">
  <text class="chart-title" …>Temperature</text>
  <g class="hour-point">
    <circle cx="…" cy="…" r="7" fill="transparent"/> <!-- hit target -->
    <circle class="hour-dot" cx="…" cy="…" r="2.5" fill="#0369a1"/>
    <text class="hour-tip" …>50°F</text>
  </g>
  …</svg>
<svg class="hourly-chart" viewBox="0 0 600 44" role="img"
     aria-label="Hourly precipitation probability for 2026-12-18">
  <text class="chart-title" …>Precipitation</text>
  <g class="hour-point">
    <rect x="…" width="16" fill="transparent"/> <!-- hit target -->
    <rect x="…" width="12" fill="#0369a1" opacity="0.6"/>
    <text class="hour-tip" …>90%</text>
  </g>
  …</svg>
<dt>Sunrise</dt><dd>7:05 AM</dd>
<dt>Sunset</dt><dd>4:52 PM</dd>
```

All 16 HTTP-seam tests pass, including six new Day Detail checks:

```text
✔ Day Detail: the single upstream fetch asks for hourly temps, hourly precipitation and sunrise/sunset
✔ Day Detail: hourly temperature sparkline with hour labels and a temperature-range aria-label
✔ Day Detail: hourly precipitation probability renders as bars sharing the hour axis
✔ Day Detail: hovering a temperature point shows a tooltip with the actual temperature
✔ Day Detail: sunrise and sunset render in 12-hour AM/PM format
✔ Day Detail: hourly temperature °C values are converted to °F at the client boundary
ℹ tests 16  pass 16  fail 0
```

The charts are labeled inside the SVG itself (`Temperature` / `Precipitation`), so the tooltips carry only the value: hovering a temperature point shows `65°F`, hovering a precipitation bar shows `90%`. Both are revealed instantly via CSS `:hover`; the browser's delayed native `<title>` tooltip is not used. Generous invisible hit targets make both easy to hover, and a hover halo makes the hovered temperature point obvious.

Live check against Open-Meteo (real upstream, one cached fetch):

```text
aria-label="Hourly temperatures for 2026-12-17: 45°F to 66°F"
<dt>Sunrise</dt><dd>7:05 AM</dd>
<dt>Sunset</dt><dd>4:52 PM</dd>
```

## Merge Danger

**Door:** two-way

The upstream request gains parameters and the view gains a section, but the cache shape, 4-hour absolute expiry, single-flight dedupe, and stale-serve behaviour are unchanged. Rolling back reverts the branch cleanly.

**Blast Radius:** one upstream call and the Selected Day hero.