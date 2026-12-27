// Kennzahlen einer Fahrt für Fortgeschrittene. Reine Rechenlogik, points wie in record.js.
import { zoneBounds, zoneOf } from './edit.js';

export const SHORT = 20 * 60; // Sekunden, darunter sagen NP, IF, TSS und VI wenig aus

// Rechnet wie die Vorschau in model.js, damit „geplant“ und „gefahren“ vergleichbar sind.
export function analyze(points, ftp) {
  const watts = points.map((p) => p[1]).filter((w) => w !== null);
  if (!watts.length) return null;
  let window = 0;
  let total = 0;
  let sum = 0;
  watts.forEach((w, i) => {
    sum += w;
    window += w;
    if (i >= 30) window -= watts[i - 30];
    total += (window / Math.min(i + 1, 30)) ** 4;
  });
  const normalized = (total / watts.length) ** 0.25;
  const mean = sum / watts.length;
  const result = { energy: Math.round(sum / 1000), normalized: Math.round(normalized), variability: mean > 0 ? normalized / mean : null, tss: null, intensity: null, zones: [] };
  if (!ftp) return result;
  const intensity = normalized / ftp;
  const bounds = zoneBounds('POWER');
  const times = new Map();
  for (const w of watts) {
    const zone = zoneOf((w / ftp) * 100, bounds);
    times.set(zone, (times.get(zone) ?? 0) + 1);
  }
  return {
    ...result,
    intensity: Math.round(intensity * 100),
    tss: Math.round((watts.length / 3600) * intensity ** 2 * 100),
    zones: [...times].sort((a, b) => a[0] - b[0]).map(([zone, seconds]) => ({ zone, seconds })),
  };
}

// Fasst die Messpunkte für die Grafik zu höchstens count Abschnitten zusammen.
export function condense(points, count) {
  const size = Math.max(1, Math.ceil(points.length / count));
  const mean = (part, index) => {
    const values = part.map((p) => p[index]).filter((v) => v !== null && v !== undefined);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const result = [];
  for (let start = 0; start < points.length; start += size) {
    const part = points.slice(start, start + size);
    result.push({ start, seconds: part.length, watts: mean(part, 1), goal: mean(part, 2), heart: mean(part, 4) });
  }
  return result;
}
