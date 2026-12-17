/**
 * SVG chart builders for the Day Detail view (hourly temperatures sparkline
 * and hourly precipitation-probability bars). Both charts share the same
 * hour axis so the bars line up with the temperature points.
 */

const CHART_WIDTH = 600;
const PADDING = 40; // keep edge labels inside the viewBox
const TOP_OFFSET = 14; // space above the line so tooltips aren't clipped
const TEMPERATURE_CHART_HEIGHT = 60;
const PRECIPITATION_CHART_HEIGHT = 30;
// Extra vertical room so the "Precipitation" title sits clear of the bars
// and the tooltips on tall bars. Sized so even a 100% bar's tooltip
// (band ≈ [y-8, y]) stays well below the title's glyph band.
const PRECIPITATION_TITLE_GAP = 22;

function hourLabel(hour) {
  const suffix = hour < 12 ? "AM" : "PM";
  const hour12 = ((hour + 11) % 12) + 1; // 0 -> 12, 13 -> 1, ...
  return `${hour12} ${suffix}`;
}

function xFor(index) {
  // 24 hourly points span the padded width, in hour order.
  return PADDING + (index * (CHART_WIDTH - 2 * PADDING)) / 23;
}

/**
 * Hourly temperatures as an SVG sparkline. Carries `role="img"` and an
 * `aria-label` describing the day's temperature range so screen readers
 * get the data. Hour labels every 3 hours; line spans all 24 hours.
 */
export function temperatureSparkline(day) {
  const points = day.hourly ?? [];
  const temps = points.map((p) => p.temperatureF).filter((t) => t !== null);
  if (temps.length === 0) return "";

  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = max - min || 1;
  const yFor = (t) =>
    TOP_OFFSET + TEMPERATURE_CHART_HEIGHT - ((t - min) / span) * (TEMPERATURE_CHART_HEIGHT - 10) - 5;

  const coords = [];
  const circles = [];
  points.forEach((p, i) => {
    if (p.temperatureF === null) return; // skip missing hours
    const cx = xFor(i).toFixed(1);
    const cy = yFor(p.temperatureF).toFixed(1);
    coords.push(`${cx},${cy}`);
    circles.push(
      `<g class="hour-point">` +
      `<circle cx="${cx}" cy="${cy}" r="7" fill="transparent"/>` + // generous invisible hit target
      `<circle class="hour-dot" cx="${cx}" cy="${cy}" r="2.5" fill="#0369a1"/>` +
      `<text class="hour-tip" x="${cx}" y="${(Number(cy) - 9).toFixed(1)}" text-anchor="middle" font-size="11" fill="#0f172a">${p.temperatureF}\u00b0F</text>` +
      `</g>`
    );
  });

  // Hour labels every 3 hours (0, 3, 6, ..., 21).
  const labels = [];
  for (let hour = 0; hour <= 21; hour += 3) {
    labels.push(
      `<text x="${xFor(hour).toFixed(1)}" y="${76 + TOP_OFFSET}" text-anchor="middle" font-size="10" fill="#64748b">${hourLabel(hour)}</text>`
    );
  }

  const ariaLabel = `Hourly temperatures for ${day.date}: ${min}\u00b0F to ${max}\u00b0F`;

  return `<svg class="hourly-chart" viewBox="0 0 ${CHART_WIDTH} ${84 + TOP_OFFSET}" role="img" aria-label="${ariaLabel}">
<text class="chart-title" x="${CHART_WIDTH - 4}" y="11" text-anchor="end" font-size="11" font-weight="700" fill="#0f172a">Temperature</text>
<polyline points="${coords.join(" ")}" fill="none" stroke="#0369a1" stroke-width="2"/>
${circles.join(" ")}
${labels.join("\n")}
</svg>`;
}

/**
 * Hourly precipitation probability as small bars under the temperature
 * chart, sharing the same hour axis — showing when rain is likely, not
 * just that it might be.
 */
export function precipitationBars(day) {
  const points = day.hourly ?? [];
  if (points.every((p) => p.precipitationProbability === null)) return "";

  const bars = points
    .map((p, i) => {
      if (p.precipitationProbability === null) return "";
      const cx = xFor(i).toFixed(1);
      const barHeight = Math.max((p.precipitationProbability / 100) * PRECIPITATION_CHART_HEIGHT, 1);
      const barTop = (TOP_OFFSET + PRECIPITATION_CHART_HEIGHT + PRECIPITATION_TITLE_GAP - barHeight).toFixed(1);
      return `<g class="hour-point">` +
        `<rect x="${(Number(cx) - 8).toFixed(1)}" y="${TOP_OFFSET + PRECIPITATION_TITLE_GAP}" width="16" height="${PRECIPITATION_CHART_HEIGHT}" fill="transparent"/>` + // generous invisible hit target
        `<rect x="${(Number(cx) - 6).toFixed(1)}" y="${barTop}" width="12" height="${barHeight.toFixed(1)}" fill="#0369a1" opacity="0.6"/>` +
        `<text class="hour-tip" x="${cx}" y="${Math.max(Number(barTop) - 9, 10).toFixed(1)}" text-anchor="middle" font-size="11" fill="#0f172a">${p.precipitationProbability}%</text>` +
        `</g>`;
    })
    .filter(Boolean)
    .join("");

  return `<svg class="hourly-chart" viewBox="0 0 ${CHART_WIDTH} ${PRECIPITATION_CHART_HEIGHT + TOP_OFFSET + PRECIPITATION_TITLE_GAP}" role="img" aria-label="Hourly precipitation probability for ${day.date}">
<text class="chart-title" x="${CHART_WIDTH - 4}" y="11" text-anchor="end" font-size="11" font-weight="700" fill="#0f172a">Precipitation</text>${bars}</svg>`;
}