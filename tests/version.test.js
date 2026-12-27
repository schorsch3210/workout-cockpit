import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION, VERSIONS } from '../js/version.js';

test('Version stimmt mit package.json überein, jede hat Datum und Neuerungen', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION.split('.').length === 2 ? `${VERSION}.0` : VERSION, version);
  assert.equal(new Set(VERSIONS.map((v) => v.version)).size, VERSIONS.length);
  for (const v of VERSIONS) {
    assert.match(v.date, /^\d{1,2}\.\d{1,2}\.\d{4}$/);
    assert.ok(v.news.length);
  }
});
