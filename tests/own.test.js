import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const map = new Map();
globalThis.localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
const { forgetOwn, listOwn, removeOwn, renameOwn, saveOwn } = await import('../js/own.js');
const { addProfile, setActive } = await import('../js/profiles.js');
const { step } = await import('../js/model.js');
const workout = (name, more = {}) => ({ name, target: 'POWER', unit: '%', blocks: [step(300, 80)], ...more });
beforeEach(() => { map.clear(); setActive(1); });

test('Eigenes Training speichern, ändern und löschen', () => {
  const id = saveOwn(workout(' Runde 10 ', { uid: 'x', test: true }));
  saveOwn(workout('Runde 2'));
  assert.deepEqual(listOwn().map((w) => w.name), ['Runde 2', 'Runde 10']);
  assert.deepEqual(Object.keys(listOwn()[1]), ['id', 'name', 'target', 'unit', 'blocks']);
  assert.equal(saveOwn(workout('Runde 10', { blocks: [step(60, 90)] }), id), id);
  assert.equal(listOwn()[1].blocks[0].seconds, 60);
  removeOwn(id);
  assert.deepEqual(listOwn().map((w) => w.name), ['Runde 2']);
});
test('Doppelte Namen und fehlerhafte Trainings werden abgelehnt', () => {
  const id = saveOwn(workout('Runde'));
  assert.throws(() => saveOwn(workout('runde')), /gibt es in/);
  assert.throws(() => saveOwn(workout('')), /braucht einen Namen/);
  assert.throws(() => saveOwn(workout('Leer', { blocks: [] })), /keine Blöcke/);
  assert.equal(saveOwn(workout('Runde'), id), id);
  assert.equal(listOwn().length, 1);
});
test('Eigene Trainings sind je Person getrennt', () => {
  saveOwn(workout('Von Anna'));
  const eva = addProfile('Eva');
  setActive(eva);
  assert.deepEqual(listOwn(), []);
  saveOwn(workout('Von Eva'));
  forgetOwn(eva);
  assert.deepEqual(listOwn(), []);
  setActive(1);
  assert.equal(listOwn()[0].name, 'Von Anna');
});
test('Beschädigter Speicher verhindert den Start nicht', () => {
  map.set('cockpit-workouts', '{kaputt');
  assert.deepEqual(listOwn(), []);
  map.set('cockpit-workouts', JSON.stringify([workout('Gut'), workout('Leer', { blocks: [] })]));
  assert.deepEqual(listOwn().map((w) => w.name), ['Gut']);
});
test('Umbenennen ändert nur den Namen', () => {
  const id = saveOwn(workout('Alt'));
  saveOwn(workout('Andere'));
  renameOwn(id, '  Neu ');
  assert.deepEqual(listOwn().find((w) => w.id === id), { id, ...workout('Neu') });
  renameOwn(id, 'NEU');
  assert.throws(() => renameOwn(id, 'andere'), /gibt es in/);
  assert.throws(() => renameOwn(id, ' '), /Namen eingeben/);
  assert.throws(() => renameOwn('weg', 'X'), /nicht mehr/);
  assert.deepEqual(listOwn().map((w) => w.name), ['Andere', 'NEU']);
});
