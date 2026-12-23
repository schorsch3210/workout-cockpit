// Trainingsmodell: reine Logik ohne Oberfläche.
//
// Training:     { name, target: 'POWER' | 'HR', unit: '%' | 'W', blocks: [...], carbs?: Gramm pro Stunde }
// Block:        { type: 'step', seconds, low, high, cadence?: { low, high }, label? }
// Rampe:        { type: 'ramp', seconds, from, to, cadence?, label? }
// Wiederholung: { type: 'repeat', times, blocks: [...] }  (höchstens zwei Ebenen)
//
// '%' heisst bei Watt "Prozent vom FTP" und bei Puls "Prozent vom Schwellenpuls".

export const step = (seconds, low, high = low, extra = {}) => ({ type: 'step', seconds, low, high, ...extra });
export const ramp = (seconds, from, to, extra = {}) => ({ type: 'ramp', seconds, from, to, ...extra });
export const repeat = (times, ...blocks) => ({ type: 'repeat', times, blocks });

const LIMITS = {
  'POWER%': [20, 300, '% FTP'],
  POWERW: [20, 2000, 'Watt'],
  'HR%': [40, 120, '% Schwellenpuls'],
};
const MAX_SECONDS = 12 * 3600;

// --- Prüfen -----------------------------------------------------------------

// Liefert eine Liste verständlicher Fehlermeldungen. Leer bedeutet: alles gut.
export function validate(workout) {
  const errors = [];
  const limit = LIMITS[workout.target + workout.unit];
  if (!limit) return ['Puls-Trainings brauchen Werte in Prozent vom Schwellenpuls.'];
  const [min, max, unit] = limit;
  const between = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

  const check = (block, where, depth) => {
    if (block.type === 'repeat') {
      if (depth > 1) errors.push(`${where}: Wiederholungen dürfen höchstens zweimal ineinander stecken.`);
      if (!Number.isInteger(block.times) || !between(block.times, 2, 50)) errors.push(`${where}: Die Anzahl Wiederholungen muss zwischen 2 und 50 liegen.`);
      if (!block.blocks.length) errors.push(`${where}: Die Wiederholung ist leer.`);
      block.blocks.forEach((b, i) => check(b, `${where}.${i + 1}`, depth + 1));
      return;
    }
    const isRamp = block.type === 'ramp';
    const shortest = isRamp ? 20 : 5;
    if (!Number.isInteger(block.seconds) || block.seconds < shortest) errors.push(`${where}: Die Dauer muss mindestens ${shortest} Sekunden sein.`);
    const [a, b] = isRamp ? [block.from, block.to] : [block.low, block.high];
    if (!between(a, min, max) || !between(b, min, max)) errors.push(`${where}: Das Ziel muss zwischen ${min} und ${max} ${unit} liegen.`);
    else if (!isRamp && a > b) errors.push(`${where}: Der untere Wert ist höher als der obere.`);
    const c = block.cadence;
    if (c && !(between(c.low, 30, 180) && between(c.high, 30, 180) && c.low <= c.high)) errors.push(`${where}: Die Trittfrequenz muss zwischen 30 und 180 U/min liegen.`);
  };

  if (!workout.name?.trim()) errors.push('Das Training braucht einen Namen.');
  if (workout.carbs !== undefined && !between(workout.carbs, 0, 120)) errors.push('Die Kohlenhydrate müssen zwischen 0 und 120 g pro Stunde liegen.');
  if (!workout.blocks.length) errors.push('Das Training enthält noch keine Blöcke.');
  workout.blocks.forEach((b, i) => check(b, `Block ${i + 1}`, 0));
  if (!errors.length && totalSeconds(workout) > MAX_SECONDS) errors.push('Das Training ist länger als 12 Stunden.');
  return errors;
}

// --- Dauer und Belastung ----------------------------------------------------

const blockSeconds = (b) => (b.type === 'repeat' ? b.times * sum(b.blocks.map(blockSeconds)) : b.seconds);
const sum = (list) => list.reduce((a, b) => a + b, 0);

export const totalSeconds = (workout) => sum(workout.blocks.map(blockSeconds));

// Wahoo kennt offenbar keine Rampen. Daraus werden etwa minutenlange Stufen,
// von genau "from" bis genau "to", mit unveränderter Gesamtdauer.
export function rampToSteps(block) {
  const count = Math.min(10, Math.max(2, Math.round(block.seconds / 60)));
  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((block.seconds * i) / count);
    const end = Math.round((block.seconds * (i + 1)) / count);
    const value = Math.round(block.from + ((block.to - block.from) * i) / (count - 1));
    const { cadence, label } = block;
    return step(end - start, value, value, { cadence, label: i === 0 ? label : undefined });
  });
}

// Löst alle Wiederholungen und Rampen in einzelne Blöcke auf, so wie sie gefahren werden.
export function flatten(blocks) {
  return blocks.flatMap((b) => {
    if (b.type === 'ramp') return rampToSteps(b);
    if (b.type !== 'repeat') return [b];
    const inner = flatten(b.blocks);
    return Array.from({ length: b.times }, () => inner).flat();
  });
}

// Geschätzte Belastung. Watt: Normalized Power mit gleitendem 30-Sekunden-Mittel.
// Puls: nur grobe Schätzung. Der Puls sinkt bei lockerem Fahren viel weniger als die Leistung
// (z. B. 84 % Schwellenpuls bei etwa 70 % FTP), deshalb wird er erst umgerechnet.
// Liefert null, wenn für Watt-Angaben der FTP fehlt.
export function estimateLoad(workout, ftp) {
  if (workout.unit === 'W' && !ftp) return null;
  const scale = workout.unit === 'W' ? ftp : 100;
  const values = [];
  for (const s of flatten(workout.blocks)) {
    const middle = (s.low + s.high) / 2 / scale;
    const value = workout.target === 'HR' ? Math.max(0.3, 1 - (1 - middle) * 1.75) : middle;
    for (let i = 0; i < s.seconds; i++) values.push(value);
  }
  if (!values.length) return { tss: 0, intensity: 0 };

  let window = 0;
  let total = 0;
  values.forEach((v, k) => {
    window += v;
    if (k >= 30) window -= values[k - 30];
    total += (window / Math.min(k + 1, 30)) ** 4;
  });
  const intensity = (total / values.length) ** 0.25;
  return {
    tss: Math.round((values.length / 3600) * intensity ** 2 * 100),
    intensity: Math.round(intensity * 100),
  };
}

// --- Übersetzung für Intervals.icu -------------------------------------------

function durationText(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (!m) return `${s}s`;
  return s ? `${m}m${s}` : `${m}m`;
}

// Zahlen und Schlüsselwörter im Namen eines Blocks könnte Intervals.icu als Vorgabe missverstehen.
export function safeLabel(label = '') {
  return label
    .replace(/[^\p{L}\s,.!?()-]/gu, ' ')
    .replace(/\b(ramp|hr|lthr|pace|ftp|rpm|freeride|maxeffort)\b/giu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s-]+/, '')
    .trim();
}

function stepText(s, workout) {
  const range = (low, high) => (low === high ? `${low}` : `${low}-${high}`);
  const unit = workout.target === 'HR' ? '% LTHR' : workout.unit === 'W' ? 'w' : '%';
  return [
    '-',
    safeLabel(s.label),
    durationText(s.seconds),
    range(s.low, s.high) + unit,
    s.cadence && `${range(s.cadence.low, s.cadence.high)}rpm`,
  ].filter(Boolean).join(' ');
}

export function toText(workout) {
  const groups = []; // durch Leerzeilen getrennte Abschnitte
  let open = null;
  const addSteps = (steps) => {
    if (!open) groups.push(open = []);
    open.push(...steps.map((s) => stepText(s, workout)));
  };
  const add = (block) => {
    if (block.type !== 'repeat') return addSteps(flatten([block]));
    if (block.blocks.some((b) => b.type === 'repeat')) {
      // Das Textformat kennt keine verschachtelten Wiederholungen: die äussere wird ausgeschrieben.
      for (let i = 0; i < block.times; i++) block.blocks.forEach(add);
      return undefined;
    }
    groups.push([`${block.times}x`, ...flatten(block.blocks).map((s) => stepText(s, workout))]);
    open = null;
    return undefined;
  };
  workout.blocks.forEach(add);
  return groups.map((g) => g.join('\n')).join('\n\n');
}

// Kalendereintrag für Intervals.icu. date: JJJJ-MM-TT
export function toEvent(workout, date) {
  const errors = validate(workout);
  if (errors.length) throw new Error(errors.join(' '));
  return {
    category: 'WORKOUT',
    type: 'Ride',
    start_date_local: `${date}T00:00:00`,
    name: workout.name.trim(),
    target: workout.target,
    description: toText(workout),
  };
}
