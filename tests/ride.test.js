import test from 'node:test';
import assert from 'node:assert/strict';
import { ramp, repeat, step, totalSeconds } from '../js/model.js';
import { EASY_WATTS, clock, createRide, describePart, rideParts } from '../js/ride.js';
import { GROUPS } from '../js/store.js';

const workout = (unit, ...blocks) => ({ name: 'T', target: 'POWER', unit, blocks });
// Fährt in Vierteldsekunden, wie der Taktgeber der App.
function rider(ride) {
  let now = 1000;
  let last = ride.update({ now, lastPedal: now, connected: true });
  return (seconds, { pedal = true, connected = true } = {}) => {
    let lastPedal = now;
    for (let i = 0; i < seconds * 4; i++) {
      now += 250;
      if (pedal) lastPedal = now;
      last = ride.update({ now, lastPedal, connected });
    }
    return last;
  };
}

test('rechnet Prozent und Watt in Vorgaben um, mit Runden und Zonen', () => {
  const parts = rideParts(workout('%', ramp(60, 40, 60), repeat(2, step(30, 88, 92, { label: 'Hart' }), step(30, 50))), 200);
  assert.equal(parts.length, 5);
  assert.deepEqual([parts[0].from, parts[0].to], [80, 120]);
  assert.deepEqual([parts[1].from, parts[1].label, parts[1].round, parts[1].zone], [180, 'Hart', '1 von 2', 3]);
  assert.deepEqual([parts[4].start, parts[4].label], [150, 'Zone 1']);
  assert.equal(rideParts(workout('W', step(60, 150)), 200)[0].from, 150);
});
test('fährt Blöcke der Reihe nach, Rampen steigen fliessend', () => {
  const go = rider(createRide(rideParts(workout('W', ramp(60, 100, 160), step(30, 200)), 200)));
  assert.equal(go(30).goal, 130);
  const second = go(40);
  assert.deepEqual([second.index, second.command, second.partLeft, second.left], [1, 200, 20, 20]);
  const end = go(25);
  assert.deepEqual([end.state, end.command, end.left], ['done', null, 0]);
});
test('Zeit steht bei Pause, ohne Treten und ohne Trainer, mit leichter Vorgabe', () => {
  const ride = createRide(rideParts(workout('W', step(600, 200)), 200));
  assert.equal(ride.snapshot().state, 'waiting');
  const go = rider(ride);
  go(10);
  ride.setPaused(true);
  let s = go(20);
  assert.deepEqual([s.state, s.elapsed, s.command], ['paused', 10, EASY_WATTS]);
  ride.setPaused(false);
  s = go(20, { pedal: false });
  assert.equal(s.state, 'waiting');
  assert.ok(s.elapsed >= 13 && s.elapsed <= 14.5, `${s.elapsed}`);
  const before = s.elapsed;
  s = go(30, { connected: false });
  assert.deepEqual([s.state, s.elapsed], ['lost', before]);
  s = go(5);
  assert.deepEqual([s.state, s.command], ['running', 200]);
});
test('lange Lücken zählen höchstens fünf Sekunden', () => {
  const ride = createRide(rideParts(workout('W', step(600, 200)), 200));
  ride.update({ now: 1000, lastPedal: 1000, connected: true });
  assert.equal(ride.update({ now: 301000, lastPedal: 301000, connected: true }).elapsed, 5);
});
test('überspringen und Intensität', () => {
  const ride = createRide(rideParts(workout('W', step(60, 200), step(60, 100)), 200));
  const go = rider(ride);
  ride.changeFactor(-0.05);
  assert.equal(go(1).command, 190);
  ride.skip();
  assert.deepEqual([ride.snapshot().index, ride.snapshot().goal], [1, 95]);
  for (let i = 0; i < 40; i++) ride.changeFactor(0.05);
  assert.equal(ride.snapshot().factor, 1.3);
  ride.skip();
  assert.equal(ride.snapshot().state, 'done');
});
test('Uhr und Beschreibung', () => {
  assert.deepEqual([clock(245), clock(9.2), clock(3729), clock(0), clock(600)], ['4:05', '0:10', '1:02:09', '0:00', '10:00']);
  assert.equal(describePart({ label: 'Pause', seconds: 300, from: 100, to: 100 }), 'Pause · 5 min · 100 W');
});
test('alle Trainings der Auswahl lassen sich vollständig fahren', () => {
  for (const w of GROUPS.flatMap((g) => g.workouts)) {
    assert.equal(w.target, 'POWER');
    const parts = rideParts(w, 250);
    assert.equal(parts.at(-1).start + parts.at(-1).seconds, totalSeconds(w), w.name);
    assert.ok(parts.every((p) => p.from > 0 && p.to > 0), w.name);
  }
});
