// Verbindung zu Intervals.icu, entweder über eine Anmeldung ({ token, name }) oder einen API-Schlüssel ({ key }).
// Athlet "0" bedeutet: der Besitzer des Zugangs. Jedes Fahrerprofil hat seinen eigenen Zugang.
import { keyFor } from './profiles.js';

const API = 'https://intervals.icu/api/v1';
const BASE = `${API}/athlete/0`;
const KEY = 'cockpit-intervals-key';
const LOGIN = 'cockpit-intervals-login';
const AUTO = 'cockpit-auto-send';

export function loadAccess(profile) {
  const login = JSON.parse(localStorage.getItem(keyFor(LOGIN, profile)) ?? 'null');
  const key = localStorage.getItem(keyFor(KEY, profile));
  return login ?? (key ? { key } : null);
}
export function saveAccess(access, profile) {
  const [key, login] = [keyFor(KEY, profile), keyFor(LOGIN, profile)];
  if (access.token) { localStorage.setItem(login, JSON.stringify(access)); localStorage.removeItem(key); }
  else { localStorage.setItem(key, access.key); localStorage.removeItem(login); }
}
// Entfernt den Zugang hier und meldet eine Anmeldung auch bei Intervals.icu ab, soweit erreichbar.
export function removeAccess(profile) {
  const access = loadAccess(profile);
  for (const name of [KEY, LOGIN, AUTO]) localStorage.removeItem(keyFor(name, profile));
  if (access?.token) fetch(`${API}/disconnect-app`, { method: 'DELETE', headers: headers(access), credentials: 'omit' }).catch(() => {});
}
const headers = ({ token, key }) => ({ Authorization: token ? `Bearer ${token}` : `Basic ${btoa(`API_KEY:${key}`)}` });
export const loadAuto = () => localStorage.getItem(keyFor(AUTO)) === 'ja';
export const saveAuto = (on) => (on ? localStorage.setItem(keyFor(AUTO), 'ja') : localStorage.removeItem(keyFor(AUTO)));

export function errorText(status, access) {
  if (status === 401 || status === 403) return access?.token ? 'Die Anmeldung bei Intervals.icu gilt nicht mehr. Bitte trenne die Verbindung und melde dich neu an.' : 'Der Schlüssel wurde nicht akzeptiert. Bitte prüfe ihn in den Intervals.icu-Einstellungen.';
  if (status === 429) return 'Zu viele Anfragen. Bitte warte kurz und versuche es erneut.';
  return `Intervals.icu hat mit Fehler ${status} geantwortet.`;
}

async function request(access, path, options = {}) {
  let res;
  try {
    res = await fetch(BASE + path, { ...options, headers: headers(access), credentials: 'omit' });
  } catch {
    throw new Error('Intervals.icu ist nicht erreichbar. Bitte prüfe deine Internetverbindung.');
  }
  if (!res.ok) throw new Error(errorText(res.status, access));
  return res.json();
}

export const checkKey = (key) => request({ key }, '');

// Dieselbe Datei erkennt Intervals.icu wieder und legt sie nicht doppelt an.
export async function uploadRide(access, { name, bytes, fileName }) {
  const body = new FormData();
  body.append('file', new Blob([bytes]), fileName);
  const answer = await request(access, `/activities?${new URLSearchParams({ name })}`, { method: 'POST', body });
  return answer.activities?.[0]?.id ?? answer.id ?? null;
}
