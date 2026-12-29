// Partial dates keep their original labels. Only the horizontal axis uses a
// month or year start, always in UTC to avoid daylight-saving offsets.
export function labTime(date) {
  return Date.parse(date + "2000-01-01".slice(date.length) + "T00:00:00Z");
}

export function curveSegments(points, times) {
  // A shared, bounded tangent at each reading keeps the curve smooth and
  // prevents excursions beyond either endpoint, even for irregular intervals.
  const slopes = points.slice(1).map(([x, y], i) => {
    const dx = x - points[i][0];
    return dx > 0 ? (y - points[i][1]) / dx : 0;
  });
  const tangents = points.map((_, i) => {
    const a = slopes[i - 1],
      b = slopes[i];
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  return points.slice(1).map(([x, y], i) => {
    const [x0, y0] = points[i];
    const dx = (x - x0) / 3;
    const anniversary = new Date(times[i]);
    anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
    return {
      gap: times[i + 1] > anniversary.getTime(),
      d: `M${x0} ${y0} C${x0 + dx} ${y0 + dx * tangents[i]} ${x - dx} ${y - dx * tangents[i + 1]} ${x} ${y}`,
    };
  });
}

// Lab histories arrive newest first. Never interpolate a censored value.
export function labTrend(rows) {
  const ordered = [...rows].reverse();
  const values = ordered.map((r) => Number(r.value));
  if (values.length < 2 || !values.every(Number.isFinite)) return null;
  const times = ordered.map((r) => labTime(r.date));
  const span = times.at(-1) - times[0];
  if (!span) return null;
  const min = Math.min(...values),
    max = Math.max(...values);
  const points = values.map((value, i) => [
    8 + (484 * (times[i] - times[0])) / span,
    max === min ? 52 : 94 - (84 * (value - min)) / (max - min),
  ]);
  return {
    range:
      min === max
        ? "All readings " + min
        : "Recorded range " + min + " to " + max,
    points,
    segments: curveSegments(points, times),
    partial: ordered.some((r) => r.date.length < 10),
  };
}
