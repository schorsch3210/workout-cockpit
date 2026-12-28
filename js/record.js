// Aufzeichnung einer Fahrt: ein Messpunkt pro gefahrener Sekunde. Reine Logik ohne Oberfläche.
const MAX_GAP = 5000;    // wie in ride.js: längere Lücken zählen nicht als gefahren
const SAVE_EVERY = 5;    // Sekunden

// Ein Messpunkt: [Zeitpunkt in Unix-Sekunden, Watt, Soll-Watt, Trittfrequenz, Puls, km/h]. Fehlende Werte sind null.
// Das Tempo fehlt bei Fahrten vor dem 27.12.2026.
const mean = (values) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);
const column = (points, index) => points.map((p) => p[index]).filter((v) => v !== null && v !== undefined);
const largest = (values) => (values.length ? values.reduce((a, b) => Math.max(a, b)) : null);

export function summarize(points) {
  const watts = column(points, 1);
  const rpm = column(points, 3);
  const beats = column(points, 4);
  const speeds = column(points, 5);
  const meters = speeds.reduce((sum, v) => sum + v / 3.6, 0);
  return {
    seconds: points.length,
    power: mean(watts),
    maxPower: largest(watts),
    cadence: mean(rpm.filter((v) => v > 0)), // nur solange getreten wird
    maxCadence: largest(rpm),
    heart: mean(beats),
    maxHeart: largest(beats),
    speed: speeds.length ? (meters / speeds.length) * 3.6 : null,
    maxSpeed: largest(speeds),
    distance: speeds.length ? Math.round(meters) : null, // Meter
  };
}

// test: ist es der Rampentest?
// plan: geplante Belastung { tss, intensity }, falls bekannt
// status: 'offen' (läuft noch oder wurde abgebrochen) | 'fertig' | 'beendet' (vorzeitig)
// write(ride, from, points) speichert die Übersicht und die neuen Punkte ab Nummer from.
export function createRecording({ name, ftp, plan, test, profile = 1, write, onSaved = () => {} }) {
  const points = [];
  let id = null;
  let status = 'offen';
  let last = null;
  let carry = 0;       // angefangene Sekunde in Millisekunden
  let measured = [];   // Watt-Werte seit dem letzten Messpunkt
  let latest = null;
  let saved = 0;
  let savedStatus = null;
  let queue = Promise.resolve();

  function flush() {
    queue = queue.then(async () => {
      if (!points.length || (saved === points.length && savedStatus === status)) return;
      const from = saved;
      const part = points.slice(from);
      const now = status;
      await write({ id, name, ftp, plan, test, profile, status: now, ...summarize(points.slice(0, from + part.length)) }, from, part);
      saved = from + part.length;
      savedStatus = now;
      onSaved(null);
    }).catch(onSaved); // nicht gespeicherte Punkte kommen beim nächsten Mal mit
    return queue;
  }

  return {
    points,
    get id() { return id; },
    measurePower(watts, now) {
      measured.push(watts);
      latest = { watts, now };
    },
    // riding: lief die Trainingszeit seit dem letzten Aufruf?
    update({ now, riding, goal, cadence = null, heart = null, speed = null }) {
      if (status !== 'offen') return;
      if (riding && last !== null) carry += Math.min(now - last, MAX_GAP);
      last = now;
      if (!riding) { measured = []; return; }
      const count = Math.floor(carry / 1000);
      if (!count) return;
      carry -= count * 1000;
      const watts = mean(measured) ?? (latest && now - latest.now < 4000 ? latest.watts : null);
      measured = [];
      id ??= now - count * 1000;
      const before = points.length;
      for (let i = count - 1; i >= 0; i--) {
        const at = Math.max(Math.round(now / 1000) - i, (points.at(-1)?.[0] ?? 0) + 1);
        points.push([at, watts, goal, cadence === null ? null : Math.round(cadence), heart, speed]);
      }
      if (before === 0 || points.length - saved >= SAVE_EVERY) flush();
    },
    finish(next) {
      if (status === 'offen') status = next;
      return flush();
    },
    flush,
  };
}
