import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeFit } from '../js/fit.js';
import { createRecording, summarize } from '../js/record.js';

const T0 = 1_800_000_000_000;
function recorder(options = {}) {
  const written = [];
  const rec = createRecording({ name: 'T', ftp: 200, write: async (...args) => { written.push(structuredClone(args)); }, ...options });
  let now = T0;
  rec.update({ now, riding: false, goal: 100 });
  // Viertelsekunden wie der Taktgeber, ein Messwert pro Sekunde wie beim Trainer
  const go = (seconds, { riding = true, watts = 150, cadence = 90, heart = null } = {}) => {
    for (let i = 0; i < seconds * 4; i++) {
      now += 250;
      if (i % 4 === 3 && watts !== null) rec.measurePower(watts, now);
      rec.update({ now, riding, goal: 160, cadence, heart });
    }
  };
  return { rec, written, go, jump: (ms) => { now += ms; rec.update({ now, riding: true, goal: 160 }); } };
}

test('ein Messpunkt pro gefahrener Sekunde, Pausen fehlen', () => {
  const { rec, go } = recorder();
  go(10);
  go(30, { riding: false });
  go(5, { watts: 210 });
  assert.equal(rec.points.length, 15);
  assert.deepEqual(rec.points[0], [T0 / 1000 + 1, 150, 160, 90, null, null]);
  assert.equal(rec.points[10][0] - rec.points[9][0], 31);
  assert.equal(summarize(rec.points).power, 170);
});
test('Rollen zählt bei Watt als 0, nicht bei der Trittfrequenz', () => {
  const s = summarize([[1, 200, 1, 80, 140], [2, 0, 1, 0, 150], [3, null, 1, null, null]]);
  assert.deepEqual(s, { seconds: 3, power: 100, maxPower: 200, cadence: 80, maxCadence: 80, heart: 145, maxHeart: 150, speed: null, maxSpeed: null, distance: null });
  assert.equal(summarize([]).power, null);
});
test('ohne neue Messwerte bleibt der Wert leer, lange Lücken zählen höchstens fünf Sekunden', () => {
  const { rec, go, jump } = recorder();
  go(2);
  go(10, { watts: null });
  assert.equal(rec.points.at(-1)[1], null);
  jump(600_000);
  assert.equal(rec.points.length, 17);
  assert.ok(rec.points.every((p, i) => !i || p[0] > rec.points[i - 1][0]));
});
test('speichert alle fünf Sekunden nur die neuen Punkte und am Ende den Rest', async () => {
  const { rec, written, go } = recorder();
  for (let i = 0; i < 12; i++) { go(1); await new Promise(setImmediate); }
  await rec.finish('fertig');
  await rec.finish('beendet');
  assert.deepEqual(written.flatMap((w) => w[2]), rec.points);
  assert.deepEqual(written.map((w) => w[1]), [0, 1, 6, 11]);
  assert.deepEqual([written[0][0].status, written.at(-1)[0].status, written.at(-1)[0].seconds], ['offen', 'fertig', 12]);
});
test('nach einem Fehler beim Speichern geht nichts verloren', async () => {
  let broken = true;
  const saved = [];
  const errors = [];
  const { rec, go } = recorder({
    write: async (ride, from, points) => { if (broken) throw new Error('voll'); saved.push(...points); },
    onSaved: (e) => errors.push(e?.message ?? null),
  });
  go(6);
  await rec.flush();
  broken = false;
  await rec.finish('beendet');
  assert.deepEqual(saved, rec.points);
  assert.equal(errors[0], 'voll');
  assert.equal(errors.at(-1), null);
});
test('ohne gefahrene Sekunde wird nichts gespeichert', async () => {
  const { rec, written, go } = recorder();
  go(20, { riding: false });
  await rec.finish('beendet');
  assert.deepEqual([written.length, rec.id], [0, null]);
});
test('FIT-Datei hat richtigen Kopf, Länge und Prüfsumme', () => {
  const file = encodeFit({ points: [[1_800_000_000, 150, 160, 90, null], [1_800_000_001, null, 160, null, 120]], ftp: 200 });
  const view = new DataView(file.buffer);
  assert.equal(String.fromCharCode(...file.slice(8, 12)), '.FIT');
  assert.equal(view.getUint32(4, true), file.length - 16);
  // Über die ganze Datei samt Prüfsumme gerechnet muss 0 herauskommen.
  let crc = 0;
  for (const byte of file) { crc ^= byte; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1; }
  assert.equal(crc, 0);
  assert.throws(() => encodeFit({ points: [] }), /keine Messwerte/);
});
