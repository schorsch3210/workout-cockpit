import test from 'node:test';
import assert from 'node:assert/strict';
import { asError, isIos, uuid } from '../js/bluetooth.js';
import { createHeart } from '../js/heart.js';
import { createTrainer } from '../js/trainer.js';
import { fakeHeart, fakeTrainer } from './fake.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const trainerFor = (fake, more) => {
  const data = [];
  const states = [];
  const trainer = createTrainer({ bluetooth: fake.bluetooth, onData: (d) => data.push(d), onState: (s) => states.push(s), log: () => {}, retryDelays: [5, 5], subscribeWait: 10, ...more });
  return { trainer, data, states };
};

test('iPhone und iPad werden erkannt', () => {
  assert.ok(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' }));
  assert.ok(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }));
  assert.ok(!isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }));
  assert.ok(!isIos({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 }));
});
test('Kennungen sind ausgeschrieben, Fehler ohne Text werden lesbar', () => {
  assert.equal(uuid(0x1826), '00001826-0000-1000-8000-00805f9b34fb');
  assert.match(asError(2).message, /\(2\)/);
  assert.match(asError(undefined).message, /Fehler\./);
});
test('Trainer wie in Bluefy: verbinden, Werte lesen, Watt vorgeben, neu verbinden', async () => {
  const fake = fakeTrainer({ bluefy: true });
  const { trainer, data, states } = trainerFor(fake);
  await trainer.connect();
  fake.data([0x44, 0, 0, 0, 180, 0, 150, 0]);
  assert.equal(data[0].power, 150);
  await trainer.setPower(120);
  assert.deepEqual(fake.sent.at(-1), [5, 120, 0]);
  fake.device.gatt.disconnect();
  for (let i = 0; i < 200 && states.length < 4; i++) await wait(10); // auf einem langsamen PC dauert es länger
  await wait(20);
  assert.deepEqual(states, ['verbindet', 'verbunden', 'sucht', 'verbunden']);
  assert.deepEqual(fake.sent.at(-1), [5, 120, 0]);
});
test('Leere Absage gilt als „nichts ausgewählt“, danach lassen sich alle Geräte zeigen', async () => {
  const fake = fakeTrainer({ bluefy: true });
  const { trainer } = trainerFor(fake);
  fake.device.cancel = true;
  await assert.rejects(trainer.connect(), { name: 'NotFoundError' });
  await trainer.connect({ showAll: true });
  assert.equal(fake.asked[0].acceptAllDevices, undefined);
  assert.equal(fake.asked[1].acceptAllDevices, true);
  assert.equal(fake.asked[1].filters, undefined);
});
test('Pulsgurt wie in Bluefy', async () => {
  const fake = fakeHeart({ bluefy: true });
  const beats = [];
  const heart = createHeart({ bluetooth: fake.bluetooth, onData: (d) => beats.push(d.bpm), onState: () => {}, log: () => {}, subscribeWait: 10 });
  await heart.connect();
  fake.beat([0, 72]);
  assert.deepEqual(beats, [72]);
  heart.disconnect();
});
