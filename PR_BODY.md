## Summary

Tailwind CLI build step producing one purged CSS file, plus a polished design across the hero, the ten forecast rows, the cache banner, and the error card. No browser CDN.

```text
package.json
├── build:css   tailwindcss -i ./src/tailwind.css -o ./public/styles.css --minify
├── css:watch   same, --watch
└── start       node src/server.js

src/tailwind.css        # @import "tailwindcss", @theme brand palette,
                        # @utility component classes (hero, forecast-row,
                        # cache-banner, error-card, …)
public/styles.css       # compiled output, served as /styles.css
```

The semantic class names used by the views (and asserted by the tests — `cache-banner`, `error-card`) are Tailwind `@utility` definitions, so the compiled file stays purged: only classes referenced by `views/*.ejs` (via `@source "../views"`) are emitted.

```diff
 views/index.ejs
-<main class="page">
+<body class="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-100 text-slate-ink antialiased">
+  <main class="page-container py-8">
   <section class="hero shadow-lg shadow-sky-900/10" aria-label="Current Conditions">
```

## Evidence

**Before:** `public/styles.css` was a 962-byte hand-written baseline ("Minimal baseline styling; polished Tailwind design is a later issue").

**After:** `npm run build:css` compiles to a single 12 KB purged file (minified), served as a static asset:

```text
Done in 164ms
$ head -c 60 public/styles.css
/*! tailwindcss v4.3.5 | MIT License | https://tailwindcss.com */
@layer properties{@supports (...
```

All seven HTTP-seam tests still pass:

```text
✔ renders current conditions and a ten-day forecast
✔ serves bundled icons as static files
✔ cache expiry is absolute: fresh cache avoids upstream, expired cache refetches
✔ single-flight: concurrent requests trigger exactly one upstream fetch
✔ upstream failure after cache expiry serves stale data with a cached-from banner
✔ fresh data is served without a cached-from banner
✔ upstream failure with no cached data renders an error card
7 pass, 0 fail
```

The app is running at `http://localhost:5090` with the finished design.

## Merge Danger

**Door:** two-way

Reverting restores the baseline `public/styles.css` and the plain views; nothing destructive or stateful is involved.

**Blast Radius:** visual only — no change to cache, fetch, or rendering behavior. The compiled CSS grows the served stylesheet from ~1 KB to ~12 KB (minified, gzips to ~3 KB).