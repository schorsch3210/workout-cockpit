// Fertige Trainings als Ausgangspunkt für den Baukasten.
// Jede Intensität hat einen festen Wert in % FTP (Wunsch des Nutzers) und, wo sinnvoll, einen Bereich
// in % Schwellenpuls. Beim Puls bleibt es ein Bereich, weil er sich nicht genau halten lässt.
// Kurze, harte Intervalle gibt es nur nach Watt, weil der Puls dafür zu langsam reagiert.
import { convertUnit } from './edit.js';
import { ramp, repeat, step } from './model.js';

const MIN = 60;
const LEVELS = {
  recovery: { power: [50], hr: [65, 75] },
  pause: { power: [50], hr: [70, 80] },
  endurance: { power: [65], hr: [78, 85] },
  tempo: { power: [80], hr: [89, 93] },
  sweetspot: { power: [90], hr: [92, 96] },
  threshold: { power: [95], hr: [96, 100] },
  vo2max: { power: [110] },
  short: { power: [120] },
  sprint: { power: [180] },
};
const CADENCE = { cadence: { low: 85, high: 95 } };

// kind ist 'power' oder 'hr'
function tools(kind) {
  const at = (level, seconds, extra) => {
    const [low, high = low] = LEVELS[level][kind];
    return step(seconds, low, high, extra);
  };
  const hr = kind === 'hr';
  return {
    at,
    // to: Ende der Rampe in % FTP. Vor lockeren Trainings nur bis 65, vor harten bis 70.
    warmup: (min, to = 70) => ramp(min * MIN, hr ? 65 : 55, hr ? 80 : to, { label: 'Einfahren' }),
    cooldown: (min) => ramp(min * MIN, hr ? 80 : 65, hr ? 65 : 55, { label: 'Ausfahren' }),
    rest: (min) => at('pause', min * MIN, { label: 'Pause' }),
  };
}

const intervals = (level, label, extra) => (count, min, restMin) => ({
  label: `${count} × ${min} min`,
  build: (t) => [t.warmup(10, level === 'tempo' ? 65 : 70), repeat(count, t.at(level, min * MIN, { label, ...extra }), t.rest(restMin)), t.cooldown(10)],
});

const tempo = intervals('tempo', 'Tempo', CADENCE);
const sweetspot = intervals('sweetspot', 'Sweet Spot', CADENCE);
const threshold = intervals('threshold', 'Schwelle', CADENCE);
const vo2max = intervals('vo2max', 'Hart');

const shortIntervals = (sets, count) => ({
  label: `${sets} × ${count} × 30/30`,
  build: (t) => [t.warmup(15), repeat(sets, repeat(count, t.at('short', 30), t.at('pause', 30)), t.rest(5)), t.cooldown(10)],
});

const sprints = (count) => ({
  label: `${count} × 15 s`,
  build: (t) => [t.warmup(15), repeat(count, t.at('sprint', 15, { label: 'Sprint' }), t.at('pause', 225, { label: 'Pause' })), t.cooldown(10)],
});

export const TEMPLATES = [
  {
    name: 'Erholung',
    text: 'Sehr locker rollen, um dich von harten Tagen zu erholen.',
    hr: true,
    variants: [30, 45, 60].map((min) => ({ label: `${min} min`, build: (t) => [t.at('recovery', min * MIN, { label: 'Locker' })] })),
  },
  {
    name: 'Grundlage',
    text: 'Ruhiges, gleichmäßiges Fahren für die Ausdauer. Du kannst dich dabei gut unterhalten.',
    hr: true,
    variants: [60, 90, 120, 180].map((min) => ({
      label: `${min} min`,
      build: (t) => [t.warmup(10, 65), t.at('endurance', (min - 15) * MIN, { label: 'Grundlage', ...CADENCE }), t.cooldown(5)],
    })),
  },
  { name: 'Tempo', text: 'Zügig, aber kontrolliert. Für längere Belastungen am Stück.', hr: true, variants: [tempo(2, 15, 5), tempo(3, 15, 5), tempo(3, 20, 5)] },
  { name: 'Sweet Spot', text: 'Knapp unter der Schwelle: viel Trainingsreiz bei noch guter Erholung.', hr: true, variants: [sweetspot(3, 10, 5), sweetspot(3, 15, 5), sweetspot(3, 20, 5)] },
  { name: 'Schwelle', text: 'An deiner Dauerleistungsgrenze (FTP). Anstrengend, aber gleichmäßig fahrbar.', hr: true, variants: [threshold(4, 8, 4), threshold(3, 12, 5), threshold(2, 20, 8)] },
  { name: 'VO2max', text: 'Harte Intervalle für die maximale Sauerstoffaufnahme.', variants: [vo2max(5, 3, 3), vo2max(4, 4, 4), vo2max(5, 4, 4)] },
  { name: '30/30', text: '30 Sekunden hart, 30 Sekunden locker, in mehreren Serien.', variants: [shortIntervals(2, 8), shortIntervals(3, 8), shortIntervals(3, 10)] },
  { name: 'Sprints', text: 'Kurze, sehr harte Antritte mit langen Pausen. Der Trainer kann einige Sekunden brauchen, bis er die Watt erreicht.', variants: [sprints(6), sprints(8), sprints(10)] },
];

// Baut eine Vorlage passend zur gewählten Steuerung. Ohne Puls-Werte wird es ein Training nach % FTP.
export function buildTemplate(template, variant, { target, unit, ftp }) {
  const hr = target === 'HR' && Boolean(template.hr);
  const workout = {
    name: `${template.name} ${variant.label}`.replace('30/30 ', ''),
    target: hr ? 'HR' : 'POWER',
    unit: '%',
    blocks: variant.build(tools(hr ? 'hr' : 'power')),
  };
  return target === 'POWER' && unit === 'W' && ftp ? convertUnit(workout, 'W', ftp) : workout;
}
