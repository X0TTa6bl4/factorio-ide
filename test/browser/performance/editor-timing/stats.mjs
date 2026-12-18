/** Сводки времени для серии замеров редактора. */

export function round(value) {
  return Math.round(value * 10) / 10;
}

export function quantile(values, q) {
  if (values.length === 0) return Number.NaN;
  const ordered = [...values].sort((left, right) => left - right);
  return ordered[Math.ceil(ordered.length * q) - 1];
}

export function median(values) {
  return round(quantile(values, 0.5));
}

export function p95(values) {
  return round(quantile(values, 0.95));
}

export function timings(values) {
  if (values.length === 0) return { m: Number.NaN, max: Number.NaN };
  return { m: median(values), max: round(Math.max(...values)) };
}

export function medianColumns(rows) {
  return rows[0].map((_, index) => median(rows.map((row) => row[index])));
}

export function summary(values) {
  if (values.length === 0) return null;
  return {
    n: values.length,
    median: medianColumns(values),
    max: values[0].map((_, index) => round(Math.max(...values.map((row) => row[index])))),
  };
}