// Bearbeiten und Beschreiben von Trainings: reine Logik ohne Oberfläche.
// Ein "Pfad" ist die Position eines Blocks, z. B. [2, 0] = erster Block in der dritten Wiederholung.
// Alle Funktionen lassen das Original unverändert und liefern eine neue Fassung.
import { rampToSteps } from './model.js';

// --- Struktur ändern --------------------------------------------------------

export const getAt = (blocks, [i, ...rest]) => (rest.length ? getAt(blocks[i].blocks, rest) : blocks[i]);

// Wendet fn auf die Liste an, in der der Block liegt.
function editList(blocks, [i, ...rest], fn) {
  if (!rest.length) return fn(blocks, i);
  return blocks.map((b, k) => (k === i ? { ...b, blocks: editList(b.blocks, rest, fn) } : b));
}

const withoutEmpty = (blocks) => blocks
  .map((b) => (b.type === 'repeat' ? { ...b, blocks: withoutEmpty(b.blocks) } : b))
  .filter((b) => b.type !== 'repeat' || b.blocks.length);

export const replaceAt = (blocks, path, block) => editList(blocks, path, (list, i) => list.with(i, block));
export const insertAt = (blocks, path, ...added) => editList(blocks, path, (list, i) => list.toSpliced(i, 0, ...added));
export const removeAt = (blocks, path) => withoutEmpty(editList(blocks, path, (list, i) => list.toSpliced(i, 1)));
export const duplicateAt = (blocks, path) => insertAt(blocks, path, structuredClone(getAt(blocks, path)));

// Verschiebt einen Block um eins nach oben (-1) oder unten (+1). Einzelne Blöcke wandern dabei
// in eine benachbarte Wiederholung hinein und an deren Rand wieder heraus.
export function move(blocks, path, direction) {
  const parent = path.slice(0, -1);
  const i = path.at(-1);
  const block = getAt(blocks, path);
  const list = parent.length ? getAt(blocks, parent).blocks : blocks;
  const j = i + direction;

  let target;
  if (j >= 0 && j < list.length) {
    const neighbour = list[j];
    if (neighbour.type === 'repeat' && block.type !== 'repeat') {
      target = [...parent, direction > 0 ? i : j, direction > 0 ? 0 : neighbour.blocks.length];
    } else {
      target = [...parent, j];
    }
  } else if (parent.length) {
    const outer = parent.at(-1);
    const willVanish = list.length === 1;
    target = [...parent.slice(0, -1), direction > 0 && !willVanish ? outer + 1 : outer];
  } else {
    return { blocks, path };
  }
  return { blocks: insertAt(removeAt(blocks, path), target, block), path: target };
}

export function canWrap(blocks, path) {
  const block = getAt(blocks, path);
  if (block.type !== 'repeat') return path.length <= 2;
  return path.length === 1 && !block.blocks.some((b) => b.type === 'repeat');
}

export const wrapAt = (blocks, path, times = 2) => replaceAt(blocks, path, { type: 'repeat', times, blocks: [getAt(blocks, path)] });
export const unwrapAt = (blocks, path) => editList(blocks, path, (list, i) => list.toSpliced(i, 1, ...list[i].blocks));

// --- Watt, Prozent und Puls umrechnen ---------------------------------------

function mapValues(blocks, fn) {
  return blocks.map((b) => {
    if (b.type === 'repeat') return { ...b, blocks: mapValues(b.blocks, fn) };
    if (b.type === 'ramp') return { ...b, from: fn(b.from), to: fn(b.to) };
    return { ...b, low: fn(b.low), high: fn(b.high) };
  });
}

export function convertUnit(workout, unit, ftp) {
  if (unit === workout.unit) return workout;
  const factor = unit === 'W' ? ftp / 100 : 100 / ftp;
  return { ...workout, unit, blocks: mapValues(workout.blocks, (v) => Math.round(v * factor)) };
}

// Grobe Faustformel als Startwert (100 % FTP entspricht etwa 95 % Schwellenpuls), keine exakte Umrechnung.
export function convertTarget(workout, target, ftp) {
  if (target === workout.target) return workout;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v)));
  if (target === 'HR') {
    const percent = convertUnit(workout, '%', ftp);
    return { ...percent, target, blocks: mapValues(percent.blocks, (v) => clamp(45 + v / 2, 60, 105)) };
  }
  return { ...workout, target, blocks: mapValues(workout.blocks, (v) => clamp((v - 45) * 2, 40, 120)) };
}

// --- Zonen und Grafik -------------------------------------------------------

const POWER_ZONES = [55, 75, 90, 105, 120, 150];
const HR_ZONES = [81, 89, 93, 99, 102, 106];

// Obergrenzen der Zonen in Prozent, wenn möglich aus Intervals.icu.
export function zoneBounds(target, ride) {
  const own = target === 'HR'
    ? ride?.lthr && ride.hr_zones?.map((bpm) => (bpm / ride.lthr) * 100)
    : ride?.power_zones;
  const usable = own?.length >= 3 && own.every((v, i) => v > 20 && (i === 0 || v > own[i - 1]));
  return (usable ? own : target === 'HR' ? HR_ZONES : POWER_ZONES).slice(0, 6);
}

// Zone 1 bis höchstens 7
export function zoneOf(percent, bounds) {
  const i = bounds.findIndex((limit) => Math.round(percent) <= Math.round(limit));
  return (i < 0 ? bounds.length : i) + 1;
}

export const toPercent = (value, workout, ftp) => (workout.unit === 'W' ? (value / ftp) * 100 : value);

// Alle gefahrenen Abschnitte mit Startzeit und Herkunft (Pfad) für die Profilgrafik.
export function segments(workout, ride) {
  const bounds = zoneBounds(workout.target, ride);
  const result = [];
  let start = 0;
  const walk = (blocks, parent) => blocks.forEach((b, i) => {
    const path = [...parent, i];
    if (b.type === 'repeat') {
      for (let n = 0; n < b.times; n++) walk(b.blocks, path);
      return;
    }
    for (const s of b.type === 'ramp' ? rampToSteps(b) : [b]) {
      const low = toPercent(s.low, workout, ride?.ftp);
      const high = toPercent(s.high, workout, ride?.ftp);
      result.push({ path, start, seconds: s.seconds, low, high, zone: zoneOf((low + high) / 2, bounds) });
      start += s.seconds;
    }
  });
  walk(workout.blocks, []);
  return result;
}

export function zoneTimes(list) {
  const times = new Map();
  for (const s of list) times.set(s.zone, (times.get(s.zone) ?? 0) + s.seconds);
  return [...times].sort((a, b) => a[0] - b[0]).map(([zone, seconds]) => ({ zone, seconds }));
}

// --- Texte ------------------------------------------------------------------

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '?';
  const pad = (n) => String(n).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h}:${pad(m)}${s ? `:${pad(s)}` : ''} h`;
  if (!m) return `${s} s`;
  return s ? `${m}:${pad(s)} min` : `${m} min`;
}

const isNumber = (v) => Number.isFinite(v);

export function describeTarget(block, workout, ride) {
  const isRamp = block.type === 'ramp';
  const values = isRamp ? [block.from, block.to] : [block.low, block.high];
  if (!values.every(isNumber)) return 'Ziel fehlt';
  const text = (list, unit) => {
    const [a, b] = list.map(Math.round);
    return `${a === b ? a : `${a}${isRamp ? ' → ' : '–'}${b}`} ${unit}`;
  };
  if (workout.unit === 'W') {
    const main = text(values, 'W');
    return ride?.ftp ? `${main} (${text(values.map((v) => (v / ride.ftp) * 100), '%')})` : main;
  }
  const [base, unit] = workout.target === 'HR' ? [ride?.lthr, 'bpm'] : [ride?.ftp, 'W'];
  return base ? `${text(values.map((v) => (v / 100) * base), unit)} (${text(values, '%')})` : text(values, '%');
}

export function describeCadence({ cadence: c } = {}) {
  if (!c || !isNumber(c.low) || !isNumber(c.high)) return '';
  return `${c.low === c.high ? c.low : `${c.low}–${c.high}`} U/min`;
}
