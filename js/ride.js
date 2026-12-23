// Ablauf eines Trainings: welcher Block läuft, wie lange noch, wie viele Watt. Reine Logik ohne Oberfläche.
import { formatDuration, toPercent, zoneBounds, zoneOf } from './edit.js';

export const EASY_WATTS = 50; // solange die Zeit steht
const COAST_LIMIT = 4000;     // so lange (ms) darf man nicht treten, bevor die Zeit stehen bleibt
const MAX_STEP = 5000;        // längere Lücken (z. B. PC im Ruhezustand) zählen nicht als gefahren

// Alle Abschnitte in der Reihenfolge, wie sie gefahren werden. Rampen bleiben fliessend.
export function rideParts(workout, ftp) {
  const bounds = zoneBounds('POWER');
  const parts = [];
  let start = 0;
  const walk = (blocks, round) => {
    for (const b of blocks) {
      if (b.type === 'repeat') {
        for (let n = 1; n <= b.times; n++) walk(b.blocks, `${n} von ${b.times}`);
        continue;
      }
      const ends = b.type === 'ramp' ? [b.from, b.to] : [(b.low + b.high) / 2, (b.low + b.high) / 2];
      const [from, to] = ends.map((v) => (toPercent(v, workout, ftp) * ftp) / 100);
      const zone = zoneOf(((from + to) / 2 / ftp) * 100, bounds);
      parts.push({ label: b.label || `Zone ${zone}`, round, zone, start, seconds: b.seconds, from, to, cadence: b.cadence });
      start += b.seconds;
    }
  };
  walk(workout.blocks, '');
  return parts;
}

// Restzeit wie auf einer Stoppuhr: 4:05 oder 1:02:09
export function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const pad = (n) => String(n).padStart(2, '0');
  const rest = `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest.replace(/^0/, '');
}

export function describeWatts(p, factor = 1) {
  const [a, b] = [p.from, p.to].map((w) => Math.round(w * factor));
  return `${a === b ? a : `${a} → ${b}`} W`;
}
export const describePart = (p, factor) => `${p.label} · ${formatDuration(p.seconds)} · ${describeWatts(p, factor)}`;

// state: 'waiting' (wartet aufs Treten) | 'running' | 'paused' | 'lost' (Trainer weg) | 'done'
export function createRide(parts) {
  const total = parts.at(-1).start + parts.at(-1).seconds;
  let elapsed = 0;
  let factor = 1;
  let paused = false;
  let state = 'waiting';
  let last = null;
  let asked = 0;   // Watt-Sekunden nach Vorgabe, mit und ohne eingestellte Intensität
  let planned = 0;

  const indexAt = (t) => {
    const i = parts.findIndex((p) => t < p.start + p.seconds);
    return i < 0 ? parts.length - 1 : i;
  };

  function snapshot() {
    const index = indexAt(elapsed);
    const part = parts[index];
    const share = Math.min(1, (elapsed - part.start) / part.seconds);
    const goal = Math.round((part.from + (part.to - part.from) * share) * factor);
    return {
      state, elapsed, total, index, part, factor, goal,
      next: parts[index + 1] ?? null,
      partLeft: part.start + part.seconds - elapsed,
      left: total - elapsed,
      command: state === 'done' ? null : state === 'running' ? goal : Math.min(EASY_WATTS, goal),
    };
  }

  return {
    parts,
    total,
    // now und lastPedal in Millisekunden. lastPedal: wann zuletzt getreten wurde.
    update({ now, lastPedal, connected }) {
      if (state === 'running' && last !== null) {
        const seconds = Math.min(now - last, MAX_STEP) / 1000;
        const { goal } = snapshot();
        asked += goal * seconds;
        planned += (goal / factor) * seconds;
        elapsed = Math.min(total, elapsed + seconds);
      }
      last = now;
      if (elapsed >= total) state = 'done';
      else if (!connected) state = 'lost';
      else if (paused) state = 'paused';
      else state = now - lastPedal < COAST_LIMIT ? 'running' : 'waiting';
      return snapshot();
    },
    snapshot,
    setPaused(value) { paused = value; if (value && state === 'running') state = 'paused'; },
    get meanFactor() { return planned ? asked / planned : 1; }, // durchschnittlich gefahrene Intensität
    get paused() { return paused; },
    skip() {
      const part = parts[indexAt(elapsed)];
      elapsed = part.start + part.seconds;
      if (elapsed >= total) state = 'done';
    },
    changeFactor(by) { factor = Math.min(1.3, Math.max(0.5, Math.round((factor + by) * 100) / 100)); },
  };
}
