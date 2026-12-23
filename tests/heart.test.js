import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeart, parseHeartRate } from '../js/heart.js';
import { fakeHeart } from './fake.js';

const view = (bytes) => new DataView(Uint8Array.from(bytes).buffer);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Wartet auf ein Ereignis statt auf eine feste Zeit, damit ein langsamer PC den Test nicht stört.
async function until(check) {
  for (let i = 0; i < 300 && !check(); i++) await wait(10);
}
function setup() {
  const fake = fakeHeart();
  const states = [];
  const beats = [];
  const heart = createHeart({ bluetooth: fake.bluetooth, onData: (d) => beats.push(d.bpm), onState: (s) => states.push(s), log: () => {}, retryDelays: [5, 5] });
  return { ...fake, states, beats, heart };
}

test('liest Puls und Hautkontakt', () => {
  assert.deepEqual(parseHeartRate(view([0x10, 142, 0, 3])), { bpm: 142, contact: null }); // mit Herzschlag-Abständen wie beim H10
  assert.deepEqual(parseHeartRate(view([0x06, 90])), { bpm: 90, contact: true });
  assert.deepEqual(parseHeartRate(view([0x04, 0])), { bpm: 0, contact: false });
  assert.equal(parseHeartRate(view([0x01, 0x2c, 1])).bpm, 300);
});
test('verbindet sich nach Abbruch neu und zählt jeden Wert nur einmal', async () => {
  const h = setup();
  await h.heart.connect();
  h.beat([0, 120]);
  h.device.failures = 1;
  h.device.gatt.disconnect();
  await until(() => h.states.length === 4);
  h.beat([0, 121]);
  assert.deepEqual(h.beats, [120, 121]);
  assert.deepEqual(h.states, ['verbindet', 'verbunden', 'sucht', 'verbunden']);
});
test('bleibt nach dem Trennen getrennt', async () => {
  const h = setup();
  await h.heart.connect();
  h.heart.disconnect();
  await wait(30);
  assert.equal(h.states.at(-1), 'getrennt');
  assert.equal(h.device.gatt.connected, false);
});
test('meldet, wenn der Gurt verbunden ist, aber keine Werte sendet', async () => {
  for (const sends of [false, true]) {
    const fake = fakeHeart();
    let silent = 0;
    const heart = createHeart({ bluetooth: fake.bluetooth, onData: () => {}, onState: () => {}, onSilent: () => { silent += 1; }, log: () => {}, silentAfter: 20 });
    await heart.connect();
    if (sends) fake.beat([0, 120]);
    await wait(50);
    assert.equal(silent, sends ? 0 : 1);
    heart.disconnect();
  }
});
