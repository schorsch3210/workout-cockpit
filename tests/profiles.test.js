import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const map = new Map();
globalThis.localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
const p = await import('../js/profiles.js');
const { loadFtp, saveFtp, forgetFtp } = await import('../js/store.js');
const { loadAccess, loadAuto, removeAccess, saveAccess, saveAuto } = await import('../js/intervals.js');
beforeEach(() => { map.clear(); p.setActive(1); });

test('Bisheriges gehört zum ersten Profil', () => {
  map.set('cockpit-ftp', '250');
  map.set('cockpit-intervals-key', 'A');
  assert.deepEqual(p.listProfiles(), [{ id: 1, name: 'Profil 1' }]);
  assert.equal(loadFtp(), 250);
  assert.deepEqual(loadAccess(), { key: 'A' });
  assert.equal(p.ownerOf({}), 1);
});
test('FTP, Zugang und automatisches Senden sind je Person getrennt', () => {
  saveFtp(250);
  saveAccess({ key: 'A' });
  saveAuto(true);
  const eva = p.addProfile('Eva');
  p.setActive(eva);
  assert.deepEqual([loadFtp(), loadAccess(), loadAuto()], [null, null, false]);
  saveFtp(140);
  saveAccess({ token: 'T', name: 'Eva' });
  assert.deepEqual(loadAccess(1), { key: 'A' });
  p.setActive(1);
  assert.deepEqual([loadFtp(), loadAccess(), loadAuto()], [250, { key: 'A' }, true]);
  assert.equal(loadAccess(eva).token, 'T');
});
test('Namen werden geprüft', () => {
  p.addProfile('  Eva   Maria ');
  assert.equal(p.listProfiles()[1].name, 'Eva Maria');
  assert.throws(() => p.addProfile('eva maria'), /gibt es schon/);
  assert.throws(() => p.addProfile('  '), /Namen eingeben/);
  assert.throws(() => p.addProfile('x'.repeat(21)), /höchstens/);
  p.renameProfile(2, 'EVA MARIA');
  assert.equal(p.listProfiles()[1].name, 'EVA MARIA');
});
test('Löschen entfernt nur die Angaben dieser Person', () => {
  saveFtp(250);
  assert.throws(() => p.removeProfile(1), /letzte/);
  const eva = p.addProfile('Eva');
  p.setActive(eva);
  saveFtp(140);
  saveAccess({ key: 'B' });
  removeAccess(eva);
  forgetFtp(eva);
  p.removeProfile(eva);
  assert.equal(p.activeProfile().id, 1);
  assert.equal(loadFtp(), 250);
  assert.ok(![...map.keys()].some((k) => k.endsWith('-2')));
});
