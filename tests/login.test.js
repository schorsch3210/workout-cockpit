import test from 'node:test';
import assert from 'node:assert/strict';
import { beginLogin, challengeOf, finishLogin } from '../js/login.js';

function memory() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
}
const never = async () => { throw new Error('darf nicht aufgerufen werden'); };
const begin = async (storage) => new URL(await beginLogin({ clientId: '7', returnTo: 'https://a.test/app/', storage })).searchParams;

test('Prüfwert entspricht dem Beispiel aus dem Standard RFC 7636', async () => {
  assert.equal(await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});
test('meldet an und schickt den passenden Nachweis mit', async () => {
  const storage = memory();
  const asked = await begin(storage);
  assert.deepEqual([asked.get('client_id'), asked.get('redirect_uri'), asked.get('scope'), asked.get('code_challenge_method')], ['7', 'https://a.test/app/', 'ACTIVITY:WRITE', 'S256']);
  let sent;
  const fetcher = async (url, { body }) => { sent = body; return { ok: true, json: async () => ({ access_token: 'T', athlete: { name: 'Anna' } }) }; };
  assert.deepEqual(await finishLogin({ clientId: '7', search: `?code=C&state=${asked.get('state')}`, storage, fetcher }), { token: 'T', name: 'Anna' });
  assert.equal(sent.get('code'), 'C');
  assert.equal(await challengeOf(sent.get('code_verifier')), asked.get('code_challenge'));
  await assert.rejects(finishLogin({ search: `?code=C&state=${asked.get('state')}`, storage, fetcher: never }), /nicht geklappt/); // nur einmal gültig
});
test('fremde, abgebrochene und fehlgeschlagene Rückkehr', async () => {
  assert.equal(await finishLogin({ search: '', storage: memory(), fetcher: never }), null);
  await assert.rejects(finishLogin({ search: '?code=C&state=fremd', storage: memory(), fetcher: never }), /nicht geklappt/);
  let storage = memory();
  await begin(storage);
  await assert.rejects(finishLogin({ search: '?code=C&state=falsch', storage, fetcher: never }), /nicht geklappt/);
  storage = memory();
  let state = (await begin(storage)).get('state');
  await assert.rejects(finishLogin({ search: `?error=access_denied&state=${state}`, storage, fetcher: never }), /abgebrochen/);
  state = (await begin(storage)).get('state');
  await assert.rejects(finishLogin({ search: `?code=C&state=${state}`, storage, fetcher: async () => ({ ok: false }) }), /nicht geklappt/);
});
