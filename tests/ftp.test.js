import test from 'node:test';
import assert from 'node:assert/strict';
import { RAMP_TEST, adjustFtp, bestMinute, estimateFtp, testResult, validWeight } from '../js/ftp.js';
import { totalSeconds, validate } from '../js/model.js';
import { createRide, rideParts } from '../js/ride.js';

const run = (watts, from = 1000) => watts.map((w, i) => [from + i, w, 100, 90, null]);

test('schätzt vorsichtig aus Gewicht und Trainingsstand', () => {
  assert.deepEqual(['new', 'some', 'regular'].map((l) => estimateFtp(73, l)), [105, 145, 180]);
  assert.equal(estimateFtp(30, 'new'), 50);
  assert.deepEqual([29, 30, 200, 201, NaN].map(validWeight), [false, true, true, false, false]);
});
test('passt den FTP nach der Rückmeldung an', () => {
  const next = (answer, factor, intensity = 80) => adjustFtp({ ftp: 200, answer, factor, intensity });
  assert.deepEqual([next('easy', 1), next('right', 1), next('hard', 1)], [210, 200, 190]);
  assert.deepEqual([next('right', 0.9), next('hard', 0.9), next('right', 1.05)], [180, 171, 210]);
  assert.deepEqual([next('hard', 1.1), next('easy', 0.9)], [200, 200]); // nie in die falsche Richtung
  assert.deepEqual([next('easy', 1.3), next('hard', 0.5)], [230, 170]); // höchstens 15 %
  assert.deepEqual([next('easy', 1, 52), next('right', 1.1, 66), next('hard', 1, 66)], [200, 200, 190]); // lockere Trainings heben ihn nicht
});
test('beste Minute, ohne Pausen dazwischen und mit einzelnen Lücken', () => {
  const steps = [...Array(60).fill(100), ...Array(60).fill(200), ...Array(30).fill(220)];
  assert.equal(bestMinute(run(steps)), 210);
  assert.equal(bestMinute(run(Array(59).fill(300))), null);
  assert.equal(bestMinute([...run(Array(30).fill(300)), ...run(Array(30).fill(300), 5000)]), null);
  assert.equal(bestMinute(run([...Array(58).fill(150), null, null])), 150);
});
test('Stufentest ist ein gültiges Training und liefert 75 % der besten Minute', () => {
  assert.deepEqual(validate(RAMP_TEST), []);
  assert.equal(totalSeconds(RAMP_TEST), 1920);
  assert.deepEqual(rideParts(RAMP_TEST, 200).slice(1, 4).map((p) => p.from), [92, 104, 116]);
  const points = run(Array(120).fill(240));
  assert.deepEqual(testResult(points, 9), { best: 240, ftp: 180 });
  assert.equal(testResult(points, 3), null);
});
test('durchschnittliche Intensität einer Fahrt', () => {
  const ride = createRide(rideParts({ target: 'POWER', unit: 'W', blocks: [{ type: 'step', seconds: 100, low: 200, high: 200 }] }, 200));
  let now = 0;
  const go = (s) => { for (let i = 0; i < s * 4; i++) { now += 250; ride.update({ now, lastPedal: now, connected: true }); } };
  assert.equal(ride.meanFactor, 1);
  go(20.25);
  ride.changeFactor(-0.1);
  go(20);
  assert.ok(Math.abs(ride.meanFactor - 0.95) < 0.001, `${ride.meanFactor}`);
});
