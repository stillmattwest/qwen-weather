# PR: Day Detail charts — fix tooltip/title overlap

## Summary

The Day Detail charts had no fixed height, so the SVGs rendered shorter
than their container's content. The hover tooltips for temperature (`54°F`)
and precipitation (`%`) collided with the "Temperature" / "Precipitation"
title labels that sit at the top-right of each chart.

```diff
 views/index.ejs
   <section class="day-detail ...">
-    <div class="day-detail-charts">
+    <div class="day-detail-charts min-h-[164.09px]">
       temperatureChart / precipitationChart SVGs

 src/charts.js (precipitationBars)
+  const PRECIPITATION_TITLE_GAP = 22;  // extra vertical room
   barTop = TOP_OFFSET + PRECIP + GAP - barHeight   // bars pushed down 22px
   hit-rect y = TOP_OFFSET + GAP
-  viewBox = 0 0 600 (PRECIP + TOP_OFFSET)
+  viewBox = 0 0 600 (PRECIP + TOP_OFFSET + GAP)     // height 44 → 66
```

The Tailwind `min-h-[164.09px]` utility gives the charts container 1rem
more room than its rendered height (148.09px) without changing the SVG
geometry itself; the gap constant moves the bars and hit targets down so
even the tallest (100%) bar's tooltip stays well clear of the title.

## Evidence

**Before:** tooltip on a tall bar sat at y≈10–21 with the title glyph band
at [3, 11] — the "Precipitation" title (including the "p" descender, ~y13)
touched or overlapped the tooltip text.

**After:** the tallest bar's tooltip now clears the title by ~6px:

| Bar | Tooltip glyph band | Clearance below title |
|---|---|---|
| 69% | [28.3, 36.3] | 15.3px |
| 90% | [22.0, 30.0] | 9.0px |
| 99% | [19.3, 27.3] | 6.3px |
| 100% | [19.0, 27.0] | 6.0px |

Rendered page confirms the new geometry (`viewBox="0 0 600 66"`) and all
32 tests pass:

```text
ℹ pass 32
ℹ fail 0
```

## Merge Danger

**Door:** two-way

The change is a pure CSS/class + chart-geometry tweak. Reverting is a
single `git revert` with no data or migration impact.

**Blast Radius:** charts-only

Only the Day Detail charts are affected: container height and the
precipitation chart's viewBox/bar positions. No API, cache, or routing
changes.