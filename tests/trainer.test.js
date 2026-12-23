import test from 'node:test';
import assert from 'node:assert/strict';
import { command, parseBikeData, parseResponse, OP } from '../js/ftms.js';
import { createTrainer } from '../js/trainer.js';
import { fakeTrainer } from './fake.js';

const view = (bytes) => new DataView(Uint8Array.from(bytes).buffer);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Wartet auf ein Ereignis statt auf eine feste Zeit, damit ein langsamer PC den Test nicht stört.
async function until(check) {
  for (let i = 0; i < 300 && !check(); i++) await wait(10);
}
function setup(options) {
  const fake = fakeTrainer(options);
  const states = [];
  const data = [];
  const trainer = createTrainer({ bluetooth: fake.bluetooth, onData: (d) => data.push(d), onState: (s) => states.push(s), log: () => {}, retryDelays: [5, 5, 5], answerTimeout: 40 });
  return { ...fake, states, values: data, trainer };
}

test('liest Tempo, Trittfrequenz und Watt', () => {
  assert.deepEqual(parseBikeData(view([0x44, 0, 0xb8, 0x0b, 0xb4, 0, 0xc8, 0])), { speed: 30, cadence: 90, power: 200 });
});
test('überspringt andere Werte richtig', () => {
  // ohne Tempo, mit Ø-Tempo, Trittfrequenz, Ø-Trittfrequenz, Strecke, Widerstand, Watt, Ø-Watt, Energie, Puls
  const bytes = [0xff, 0x03, 9, 9, 0xaa, 0, 9, 9, 9, 9, 9, 9, 9, 0xf6, 0xff, 9, 9, 9, 9, 9, 9, 9, 140];
  assert.deepEqual(parseBikeData(view(bytes)), { cadence: 85, power: -10, heartRate: 140 });
});
test('baut den Watt-Befehl und versteht Antworten', () => {
  assert.deepEqual([...command(OP.setPower, 300)], [5, 0x2c, 1]);
  assert.equal(parseResponse(view([0x80, 5, 1])).ok, true);
  assert.equal(parseResponse(view([0x80, 5, 5])).ok, false);
  assert.equal(parseResponse(view([1, 2, 3])), null);
});
test('übernimmt zuerst die Steuerung und gibt dann Watt vor', async () => {
  const t = setup();
  await t.trainer.connect();
  assert.equal(await t.trainer.setPower(150), 150);
  await t.trainer.setPower(160);
  assert.deepEqual(t.sent, [[0], [7], [5, 150, 0], [5, 160, 0]]);
  t.data([0x44, 0, 0, 0, 0xb4, 0, 0x96, 0]);
  assert.equal(t.values[0].power, 150);
  await t.trainer.disconnect();
  assert.deepEqual(t.sent.at(-1), [1]);
  assert.deepEqual(t.states, ['verbindet', 'verbunden', 'getrennt']);
});
test('hält den Wattbereich des Trainers ein', async () => {
  const t = setup();
  await t.trainer.connect();
  assert.equal(await t.trainer.setPower(9999), 1500);
});
test('verbindet sich nach Abbruch neu und setzt die Vorgabe wieder', async () => {
  const t = setup();
  await t.trainer.connect();
  await t.trainer.setPower(150);
  t.sent.length = 0;
  t.device.failures = 1;
  t.device.gatt.disconnect();
  await until(() => t.sent.length >= 3);
  assert.deepEqual(t.sent, [[0], [7], [5, 150, 0]]);
  assert.deepEqual(t.states.slice(-2), ['sucht', 'verbunden']);
});
test('gibt nach mehreren Versuchen auf und lässt sich neu verbinden', async () => {
  const t = setup();
  await t.trainer.connect();
  await t.trainer.setPower(150);
  t.device.failures = 3;
  t.device.gatt.disconnect();
  await until(() => t.states.at(-1) === 'getrennt');
  assert.equal(t.states.at(-1), 'getrennt');
  assert.equal(t.trainer.target, null);
  await t.trainer.connect();
  assert.equal(t.states.at(-1), 'verbunden');
});
test('meldet Ablehnung, Schweigen und fehlenden ERG-Modus', async () => {
  const no = setup({ refuse: [5] });
  await no.trainer.connect();
  await assert.rejects(no.trainer.setPower(150), /fehlgeschlagen/);
  const quiet = setup({ silent: true });
  await quiet.trainer.connect();
  await assert.rejects(quiet.trainer.setPower(150), /antwortet nicht/);
  const old = setup({ power: false });
  await assert.rejects(old.trainer.connect(), /keine Watt-Vorgaben/);
  assert.equal(old.states.at(-1), 'getrennt');
});
