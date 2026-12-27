import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLoad } from '../js/model.js';
import { createRecording, summarize } from '../js/record.js';
import { analyze, condense } from '../js/stats.js';

const ride = (blocks) => blocks.flatMap(([seconds, watts]) => Array(seconds).fill(watts)).map((w, i) => [i + 1, w, w, 90, 130]);

test('eine Stunde genau am FTP: TSS 100, Intensität 100 %, VI 1', () => {
  const s = analyze(ride([[3600, 200]]), 200);
  assert.deepEqual([s.tss, s.intensity, s.normalized, s.variability, s.energy], [100, 100, 200, 1, 720]);
  assert.deepEqual(s.zones, [{ zone: 4, seconds: 3600 }]);
});
test('genau nach Plan gefahren ergibt die geplante Belastung', () => {
  const blocks = [[600, 110], [600, 180], [300, 110], [600, 180], [600, 100]];
  const plan = estimateLoad({ target: 'POWER', unit: 'W', blocks: blocks.map(([seconds, w]) => ({ type: 'steady', seconds, low: w, high: w })) }, 200);
  const s = analyze(ride(blocks), 200);
  assert.deepEqual({ tss: s.tss, intensity: s.intensity }, plan);
  assert.ok(s.variability > 1);
});
test('fehlende Werte: ohne Watt keine Auswertung, ohne FTP kein TSS', () => {
  assert.equal(analyze([[1, null, 100, null, null]], 200), null);
  assert.equal(analyze([], 200), null);
  const s = analyze([[1, 100, 100, 90, null], [2, null, 100, 90, null]], null);
  assert.deepEqual([s.tss, s.intensity, s.normalized, s.zones.length], [null, null, 100, 0]);
  assert.equal(analyze(ride([[60, 0]]), 200).variability, null);
});
test('Strecke und Tempo aus den Messpunkten', () => {
  const s = summarize([[1, 100, 1, 90, null, 36], [2, 100, 1, 90, null, 18], [3, 100, 1, 90, null, null]]);
  assert.deepEqual([s.distance, Math.round(s.speed), s.maxSpeed], [15, 27, 36]);
});
test('die Aufzeichnung merkt sich Tempo und Plan', async () => {
  const written = [];
  const rec = createRecording({ name: 'T', ftp: 200, plan: { tss: 5, intensity: 70 }, write: async (r) => { written.push(r); } });
  for (let i = 0; i <= 3; i++) rec.update({ now: 1e12 + i * 1000, riding: true, goal: 100, speed: 30.5 });
  await rec.finish('fertig');
  assert.equal(rec.points[0][5], 30.5);
  assert.deepEqual(written.at(-1).plan, { tss: 5, intensity: 70 });
});
test('Verlauf wird zusammengefasst, Lücken bleiben Lücken', () => {
  const parts = condense([...ride([[10, 100]]), [11, null, 100, null, null], [12, null, 100, null, null]], 6);
  assert.equal(parts.length, 6);
  assert.deepEqual([parts[0].watts, parts[5].watts, parts[5].heart, parts[5].goal], [100, null, null, 100]);
});
