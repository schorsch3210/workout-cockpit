// Verbindung zu Intervals.icu. Athlet "0" bedeutet: der Besitzer des Schlüssels.
const BASE = 'https://intervals.icu/api/v1/athlete/0';
const KEY = 'cockpit-intervals-key';
const AUTO = 'cockpit-auto-send';

export const loadKey = () => localStorage.getItem(KEY);
export const saveKey = (key) => localStorage.setItem(KEY, key);
export const removeKey = () => { localStorage.removeItem(KEY); localStorage.removeItem(AUTO); };
export const loadAuto = () => localStorage.getItem(AUTO) === 'ja';
export const saveAuto = (on) => (on ? localStorage.setItem(AUTO, 'ja') : localStorage.removeItem(AUTO));

export function errorText(status) {
  if (status === 401 || status === 403) return 'Der Schlüssel wurde nicht akzeptiert. Bitte prüfe ihn in den Intervals.icu-Einstellungen.';
  if (status === 429) return 'Zu viele Anfragen. Bitte warte kurz und versuche es erneut.';
  return `Intervals.icu hat mit Fehler ${status} geantwortet.`;
}

async function request(key, path, options = {}) {
  let res;
  try {
    res = await fetch(BASE + path, { ...options, headers: { Authorization: `Basic ${btoa(`API_KEY:${key}`)}` }, credentials: 'omit' });
  } catch {
    throw new Error('Intervals.icu ist nicht erreichbar. Bitte prüfe deine Internetverbindung.');
  }
  if (!res.ok) throw new Error(errorText(res.status));
  return res.json();
}

export const checkKey = (key) => request(key, '');

// Dieselbe Datei erkennt Intervals.icu wieder und legt sie nicht doppelt an.
export async function uploadRide(key, { name, bytes, fileName }) {
  const body = new FormData();
  body.append('file', new Blob([bytes]), fileName);
  const answer = await request(key, `/activities?${new URLSearchParams({ name })}`, { method: 'POST', body });
  return answer.activities?.[0]?.id ?? answer.id ?? null;
}
