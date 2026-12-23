// Anmeldung bei Intervals.icu über deren eigene Seite (OAuth mit PKCE). Das Cockpit sieht nie ein Passwort.
// Die Client-ID ist öffentlich und kommt aus der Registrierung der App bei Intervals.icu.
// Solange sie leer ist, bleibt der Anmeldeknopf verborgen. Das „Client Secret“ gehört nie hierher.
export const CLIENT_ID = '';

const PENDING = 'cockpit-login'; // merkt sich den Beginn der Anmeldung bis zur Rückkehr
const MAX_AGE = 10 * 60 * 1000;
const FAILED = 'Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.';

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const challengeOf = async (verifier) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

// Bereitet die Anmeldung vor und liefert die Adresse der Anmeldeseite.
export async function beginLogin({ clientId = CLIENT_ID, returnTo, storage = localStorage }) {
  const pending = { state: random(), verifier: random(), at: Date.now() };
  storage.setItem(PENDING, JSON.stringify(pending));
  return `https://intervals.icu/oauth/authorize?${new URLSearchParams({
    client_id: clientId, redirect_uri: returnTo, scope: 'ACTIVITY:WRITE', state: pending.state,
    code_challenge: await challengeOf(pending.verifier), code_challenge_method: 'S256',
  })}`;
}

// Wertet die Rückkehr von der Anmeldeseite aus. Liefert { token, name } oder null, wenn es keine Rückkehr war.
export async function finishLogin({ clientId = CLIENT_ID, search, storage = localStorage, fetcher = fetch }) {
  const params = new URLSearchParams(search);
  if (!params.has('state') || !(params.has('code') || params.has('error'))) return null;
  const pending = JSON.parse(storage.getItem(PENDING) ?? 'null');
  storage.removeItem(PENDING);
  // Nur Antworten annehmen, die zu einer hier begonnenen Anmeldung gehören.
  if (!pending || pending.state !== params.get('state') || Date.now() - pending.at > MAX_AGE) throw new Error(FAILED);
  if (params.has('error')) throw new Error('Die Anmeldung wurde abgebrochen.');
  let res;
  try {
    res = await fetcher('https://intervals.icu/api/oauth/token', {
      method: 'POST', credentials: 'omit',
      body: new URLSearchParams({ client_id: clientId, code: params.get('code'), code_verifier: pending.verifier }),
    });
  } catch {
    throw new Error('Intervals.icu ist nicht erreichbar. Bitte prüfe deine Internetverbindung.');
  }
  const answer = res.ok ? await res.json() : null;
  if (!answer?.access_token) throw new Error(FAILED);
  return { token: answer.access_token, name: answer.athlete?.name ?? '' };
}
