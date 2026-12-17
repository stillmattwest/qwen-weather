## Summary

The final polish pass for the **Selected Day** feature: the selected **Forecast** row's highlight no longer relies on color alone, both Day Detail charts are asserted accessible through the HTTP seam, and the Day Detail view's typography matches the app's existing design language. No new data or behaviour — presentation and accessibility only.

```text
src/tailwind.css
  .forecast-link.selected   background tint + 2px solid outline + border-radius
                            (perceivable without color, rounded to the app's design)
  .day-detail-sun dt/dd     uppercase sky-deep labels, ink values — matches
                            the conditions-label / forecast-row typography
test/app.test.js
  selected-row highlight    outline asserted in the compiled stylesheet
  precipitation bars        role="img" asserted alongside the existing aria-label
```

```diff
 src/tailwind.css
   &.selected {
     background-color: var(--color-sky-hero);
+    border-radius: 0.75rem;
+    outline: 2px solid var(--color-sky-deep);
```

The sparkline and precipitation bars already carried `role="img"` and descriptive `aria-label`s from #8; this PR verifies them end-to-end and tightens the Day Detail typography (sunrise/sunset labels now use the same uppercase, letter-spaced style as the rest of the app).

## Evidence

**Before:** the selected **Forecast** row was highlighted only by a sky-toned background tint — invisible to users who rely on more than color. The precipitation chart's `role="img"` was unverified at the seam, and sunrise/sunset labels used plain ink styling.

**After:** rendered HTML for the Selected Day (transport stubbed, verified through the HTTP seam):

```html
<a class="forecast-link selected" href="/?day=2026-12-20" aria-current="true">
...
<svg class="hourly-chart" viewBox="0 0 600 98" role="img"
     aria-label="Hourly temperatures for 2026-12-20: 50°F to 57°F">
<svg class="hourly-chart" viewBox="0 0 600 44" role="img"
     aria-label="Hourly precipitation probability for 2026-12-20">
```

Compiled stylesheet now carries the non-color cue:

```css
.selected{background-color:var(--color-sky-hero);outline:2px solid var(--color-sky-deep);border-radius:.75rem}
```

All 17 HTTP-seam tests pass, including two new checks:

```text
✔ the selected Forecast row's highlight is perceivable without color alone
✔ Day Detail: hourly precipitation probability renders as bars sharing the hour axis (now asserting role="img")
ℹ tests 17  pass 17  fail 0
```

Live check against Open-Meteo (real upstream, one cached fetch):

```text
aria-label="Hourly temperatures for 2026-12-18: 50°F to 70°F"
```

## Merge Danger

**Door:** two-way

Purely presentational CSS and test assertions — no data, cache, or upstream changes. Rolling back reverts the branch cleanly.

**Blast Radius:** the selected **Forecast** row's highlight and the Day Detail chart labels.