import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { outputs, planerExists, read as readText } from '../scripts/planer.mjs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');

test('alle Dateien der App sind für den Start ohne Internet vorgemerkt', () => {
  const listed = read('sw.js').match(/FILES = \[([\s\S]*?)\]/)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
  const needed = ['./', 'manifest.webmanifest', ...['css', 'fonts', 'icons', 'images', 'js'].flatMap((dir) => readdirSync(new URL(dir, root)).map((f) => `${dir}/${f}`))];
  assert.deepEqual([...listed].sort(), needed.sort());
});

test('Symbole im Manifest gibt es in der angegebenen Grösse', () => {
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) {
    assert.ok(existsSync(new URL(icon.src, root)));
    const data = readFileSync(new URL(icon.src, root));
    assert.equal(`${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, icon.sizes);
  }
});

test('App-Kennung und Zwischenspeicher sind vom Workout-Planer getrennt', () => {
  assert.equal(JSON.parse(read('manifest.webmanifest')).id, '/workout-cockpit/');
  assert.match(read('sw.js'), /CACHE = 'cockpit'/);
});

test('Editor und Trainingsformat sind auf dem Stand des Workout-Planers', { skip: !planerExists && 'Planer-Ordner fehlt' }, () => {
  for (const [file, text] of Object.entries(outputs())) assert.ok(readText(file) === text, `${file} ist veraltet: node scripts/planer.mjs`);
});

test('Der Editor benutzt nicht den Entwurf des Planers', () => {
  const builder = read('js/builder.js');
  assert.match(builder, /DRAFT = 'cockpit-draft'/);
  assert.doesNotMatch(builder, /'draft'/);
});
