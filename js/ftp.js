// FTP finden: grobe Schätzung, Anpassung nach einer Fahrt, Stufentest. Reine Rechenlogik.
import { ramp, step } from './model.js';

const LIMIT = { min: 50, max: 600 };
const within = (watts) => Math.min(LIMIT.max, Math.max(LIMIT.min, Math.round(watts)));

// Watt pro Kilogramm, bewusst vorsichtig. Zum Vergleich: Garmin nennt bis 2,2 (Männer) und 1,9 (Frauen) untrainiert.
export const LEVELS = { new: 1.5, some: 2, regular: 2.5 };
export const validWeight = (kg) => Number.isFinite(kg) && kg >= 30 && kg <= 200;
export const estimateFtp = (kg, level) => within(Math.floor((kg * LEVELS[level]) / 5) * 5);

export const MIN_SECONDS = 600; // kürzere Fahrten sagen zu wenig aus
const HARD = 73;                // ab dieser Intensität (%) sagt „zu leicht“ etwas über den FTP aus

// answer: 'easy' | 'right' | 'hard'. factor: durchschnittliche Intensität, die im Training eingestellt war.
// Liefert den Vorschlag. Er ist gleich dem bisherigen FTP, wenn sich nichts ändern soll.
export function adjustFtp({ ftp, answer, factor = 1, intensity }) {
  let next = ftp * factor * { easy: 1.05, right: 1, hard: 0.95 }[answer];
  if (answer === 'hard') next = Math.min(next, ftp);
  if (answer === 'easy') next = Math.max(next, ftp);
  if (intensity < HARD) next = Math.min(next, ftp);
  next = Math.min(ftp * 1.15, Math.max(ftp * 0.85, next));
  return Math.abs(next / ftp - 1) < 0.02 ? ftp : within(next);
}
export const isEasyByDesign = (intensity) => intensity < HARD;

// --- Stufentest ---
// 5 Minuten einfahren, dann jede Minute 6 % mehr. Der FTP ist etwa 75 % der besten Minute.
const FIRST = 46;
const RISE = 6;
const STEPS = 27; // bis 202 %, damit auch eine viel zu tiefe Schätzung reicht
export const RAMP_TEST = {
  name: 'Stufentest', test: true, target: 'POWER', unit: '%',
  blocks: [
    ramp(300, 40, FIRST, { label: 'Einfahren' }),
    ...Array.from({ length: STEPS }, (_, i) => step(60, FIRST + i * RISE, FIRST + i * RISE, { label: `Stufe ${i + 1}` })),
  ],
};
const MIN_PART = 4; // mindestens drei ganze Stufen

// points wie in record.js. Beste Minute am Stück oder null.
export function bestMinute(points) {
  let best = null;
  for (let i = 0; i + 60 <= points.length; i++) {
    if (points[i + 59][0] - points[i][0] > 62) continue; // dazwischen lag eine Pause
    const watts = points.slice(i, i + 60).map((p) => p[1]).filter((w) => w !== null);
    if (watts.length < 55) continue;
    const mean = watts.reduce((a, b) => a + b, 0) / watts.length;
    if (best === null || mean > best) best = mean;
  }
  return best;
}
// part: Nummer des Abschnitts, in dem der Test endete (0 = Einfahren)
export function testResult(points, part) {
  const best = part >= MIN_PART ? bestMinute(points) : null;
  return best === null ? null : { best: Math.round(best), ftp: within(best * 0.75) };
}
