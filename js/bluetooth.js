// Unterschiede zwischen den Browsern beim Bluetooth. Auf iPhone und iPad geht es nur mit eigenen Browsern wie „Bluefy“.
// Laut Berichten anderer Projekte (Dezember 2026) ist dort anders:
// - Kennungen als Zahl werden abgelehnt, sie müssen ausgeschrieben sein.
// - Fehler kommen als blosse Zahl oder ganz ohne Text. „Abgebrochen“ und „abgelehnt“ sehen gleich aus.
// - startNotifications() meldet sich oft nie zurück, obwohl die Werte kommen.
import { withTimeout } from './timing.js';

export const uuid = (short) => `0000${short.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;

// iPads geben sich als Mac aus, haben aber einen Touchbildschirm.
export function isIos({ userAgent = '', maxTouchPoints = 0 } = globalThis.navigator ?? {}) {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function asError(e) {
  if (e && typeof e === 'object' && e.message) return e;
  return new Error(`Bluetooth meldet einen Fehler${e === undefined || e === null ? '' : ` (${e?.name ?? e})`}.`);
}

// Ein einzelner Schritt beim Verbinden, damit die App nie endlos wartet.
export const step = (promise, ms = 10000, text = 'Das Gerät antwortet nicht.') => withTimeout(promise, ms, text).catch((e) => { throw asError(e); });

export async function chooseDevice(bluetooth, options, log) {
  try {
    return await bluetooth.requestDevice(options);
  } catch (e) {
    if (e && typeof e === 'object' && e.message && e.name) throw e;
    log(`Auswahl: ${asError(e).message}`);
    throw Object.assign(asError(e), { name: 'NotFoundError' });
  }
}

// wait: so lange auf die Bestätigung warten und dann trotzdem weitermachen (iPhone). Ohne Angabe unbegrenzt.
export async function subscribe(point, handler, { wait, log }) {
  point.addEventListener('characteristicvaluechanged', handler);
  const started = Promise.resolve(point.startNotifications()).catch((e) => { throw asError(e); });
  if (!wait) return started;
  let timer;
  const limit = new Promise((resolve) => { timer = setTimeout(() => { log('Keine Bestätigung für die Messwerte, weiter ohne'); resolve(); }, wait); });
  return Promise.race([started, limit]).finally(() => clearTimeout(timer));
}
