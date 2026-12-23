// Oberfläche für gespeicherte Fahrten: Liste, Zusammenfassung, Export und Schlüssel für Intervals.icu.
import { deleteRide, getRide, listRides, readPoints, updateRide } from './db.js';
import { h } from './dom.js';
import { encodeFit } from './fit.js';
import { checkKey, loadAccess, loadAuto, removeAccess, saveAccess, saveAuto, uploadRide } from './intervals.js';
import { CLIENT_ID, beginLogin, finishLogin } from './login.js';
import { clock } from './ride.js';

const $ = (id) => document.getElementById(id);
const AUTO_MIN = 60; // Sekunden, kürzere Fahrten sind meist nur Versuche
const STATUS = { offen: 'Abgebrochen', fertig: 'Ganz gefahren', beendet: 'Vorzeitig beendet' };
const date = (id) => new Date(id).toLocaleString('de-CH', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const value = (number, unit) => (number === null ? '–' : `${number} ${unit}`);

function fileName(id) {
  const d = new Date(id);
  const two = (n) => String(n).padStart(2, '0');
  return `cockpit-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.fit`;
}

export function initRides({ setView, onBack, onLogin, log }) {
  let ride = null;
  let deleteAsked = 0;
  let sending = false;

  function say(id, text, kind = '') {
    $(id).textContent = text;
    $(id).className = `message ${kind}`;
  }

  async function refresh() {
    try {
      const rides = await listRides();
      $('rides').replaceChildren(...rides.map((r) => h('li', {}, h('button', { type: 'button', class: 'secondary ride-item', onclick: () => open(r.id) },
        h('strong', {}, r.name),
        h('span', {}, `${date(r.id)} · ${clock(r.seconds)} · ${value(r.power, 'W')}${r.status === 'offen' ? ' · abgebrochen' : ''}`)))));
      $('rides-empty').hidden = rides.length > 0;
    } catch (e) {
      log(`Fahrten laden: ${e.message}`);
      $('rides-empty').hidden = false;
      $('rides-empty').textContent = 'Die gespeicherten Fahrten lassen sich nicht laden.';
    }
  }

  function showSend() {
    const access = loadAccess();
    $('send').disabled = sending || !access || Boolean(ride.intervalsId);
    $('send').textContent = sending ? 'Sende …' : ride.intervalsId ? 'Ist in Intervals.icu' : 'An Intervals.icu senden';
    $('send-hint').hidden = Boolean(access) || Boolean(ride.intervalsId);
  }

  async function open(id) {
    ride = await getRide(id);
    if (!ride) return back();
    deleteAsked = 0;
    $('ftp-after').hidden = true; // die Frage kommt nur direkt nach der Fahrt
    $('sum-name').textContent = ride.name;
    $('sum-date').textContent = `${date(ride.id)} · ${STATUS[ride.status]}`;
    $('sum-time').textContent = clock(ride.seconds);
    $('sum-power').textContent = value(ride.power, 'W');
    $('sum-cadence').textContent = value(ride.cadence, 'U/min');
    $('sum-heart').textContent = value(ride.heart, 'bpm');
    $('sum-heart').parentElement.hidden = ride.heart === null;
    $('delete').textContent = 'Fahrt löschen';
    say('sum-message', '');
    showSend();
    setView('summary');
  }
  function back() {
    ride = null;
    setView('setup');
    onBack();
    return refresh();
  }

  const makeFile = async (r) => encodeFit({ points: await readPoints(r.id), ftp: r.ftp, zoneOffset: -new Date(r.id).getTimezoneOffset() });

  async function attempt(action) {
    try {
      await action();
    } catch (e) {
      log(`Fahrt: ${e.message}`);
      say('sum-message', e.message, 'bad');
    }
  }

  $('back').addEventListener('click', back);
  $('save-file').addEventListener('click', () => attempt(async () => {
    const url = URL.createObjectURL(new Blob([await makeFile(ride)], { type: 'application/octet-stream' }));
    h('a', { href: url, download: fileName(ride.id) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say('sum-message', 'Die Datei liegt bei deinen Downloads.', 'good');
  }));
  const send = () => attempt(async () => {
    if (sending || !ride || ride.intervalsId) return;
    const sent = ride; // man kann währenddessen eine andere Fahrt öffnen
    sending = true;
    showSend();
    try {
      sent.intervalsId = (await uploadRide(loadAccess(), { name: sent.name, bytes: await makeFile(sent), fileName: fileName(sent.id) })) ?? 'ja';
      await updateRide(sent);
      if (ride === sent) say('sum-message', 'Die Fahrt ist in Intervals.icu.', 'good');
    } finally {
      sending = false;
      if (ride) showSend();
    }
  });
  $('send').addEventListener('click', send);
  $('delete').addEventListener('click', () => attempt(async () => {
    if (Date.now() - deleteAsked > 4000) {
      deleteAsked = Date.now();
      $('delete').textContent = 'Wirklich löschen?';
      setTimeout(() => { $('delete').textContent = 'Fahrt löschen'; }, 4000);
      return;
    }
    await deleteRide(ride.id);
    await back();
  }));

  // --- Verbindung zu Intervals.icu: Anmeldung oder Schlüssel ---

  function showAccess() {
    const access = loadAccess();
    $('access-choice').hidden = Boolean(access);
    $('key-options').hidden = !access;
    $('key-state').hidden = !access;
    $('key-state').textContent = access?.name ? `Angemeldet als ${access.name}` : 'Verbunden';
    $('key-remove').textContent = access?.token ? 'Abmelden' : 'Schlüssel entfernen';
    $('auto-send').checked = loadAuto();
  }
  async function useKey(key) {
    say('key-message', 'Prüfe den Schlüssel …');
    try {
      await checkKey(key);
      saveAccess({ key });
      $('key').value = '';
      say('key-message', '');
    } catch (e) {
      say('key-message', e.message, 'bad');
    }
    showAccess();
  }
  const here = location.origin + location.pathname;
  $('login').addEventListener('click', async () => {
    try {
      location.assign(await beginLogin({ returnTo: here }));
    } catch (e) {
      say('key-message', e.message, 'bad');
    }
  });
  // Rückkehr von der Anmeldeseite
  async function returnFromLogin() {
    const { search } = location;
    if (!CLIENT_ID || !search) return;
    history.replaceState(null, '', here); // der einmalige Code soll nicht in der Adresse stehen bleiben
    try {
      const login = await finishLogin({ search });
      if (!login) return;
      saveAccess(login);
      say('key-message', 'Die Anmeldung hat geklappt.', 'good');
    } catch (e) {
      say('key-message', e.message, 'bad');
    }
    showAccess();
    onLogin();
  }
  $('key-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const key = $('key').value.trim();
    if (key) useKey(key);
  });
  $('auto-send').addEventListener('change', () => saveAuto($('auto-send').checked));
  $('key-remove').addEventListener('click', () => { removeAccess(); say('key-message', ''); showAccess(); });

  // Ohne Registrierung der App gibt es nur den Schlüssel, dann ist er gleich zu sehen.
  $('login').hidden = !CLIENT_ID;
  $('key-details').open = !CLIENT_ID;
  showAccess();
  returnFromLogin();
  refresh();
  return {
    open,
    autoSend() { if (ride && loadAccess() && loadAuto() && ride.seconds >= AUTO_MIN) send(); },
  };
}
