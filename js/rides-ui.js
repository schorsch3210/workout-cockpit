// Oberfläche für gespeicherte Fahrten: Liste, Zusammenfassung, Export und Schlüssel für Intervals.icu.
import { deleteRide, getRide, listRides, readPoints, updateRide } from './db.js';
import { h } from './dom.js';
import { encodeFit } from './fit.js';
import { isTest, rideName, testResult } from './ftp.js';
import { checkKey, loadAccess, loadAuto, removeAccess, saveAccess, saveAuto, uploadRide } from './intervals.js';
import { CLIENT_ID, beginLogin, finishLogin } from './login.js';
import { isIos } from './bluetooth.js';
import { activeProfile, listProfiles, ownerOf } from './profiles.js';
import { clock } from './ride.js';
import { initStats } from './stats-ui.js';

const $ = (id) => document.getElementById(id);
const AUTO_MIN = 60; // Sekunden, kürzere Fahrten sind meist nur Versuche
const STATUS = { offen: 'Abgebrochen', fertig: 'Ganz gefahren', beendet: 'Vorzeitig beendet' };
const date = (id) => new Date(id).toLocaleString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const value = (number, unit) => (number === null ? '–' : `${number} ${unit}`);

const nameOf = (id) => listProfiles().find((p) => p.id === id)?.name ?? '';

function fileName({ id, ...ride }) {
  const d = new Date(id);
  const person = listProfiles().length > 1 ? nameOf(ownerOf(ride)).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') : '';
  const two = (n) => String(n).padStart(2, '0');
  return `cockpit-${person && `${person}-`}${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.fit`;
}

export function initRides({ setView, onBack, onLogin, onTest, log }) {
  let ride = null;
  const stats = initStats();
  let deleteAsked = 0;
  let sending = false;

  function say(id, text, kind = '') {
    $(id).textContent = text;
    $(id).className = `message ${kind}`;
  }

  // Das Ergebnis wird einmal berechnet und bei der Fahrt gespeichert, auch bei älteren Tests.
  async function keepResult(test, points) {
    if (test.result !== undefined || !points.length) return;
    test.result = testResult(points);
    await updateRide(test);
  }
  async function addResults(rides) {
    for (const r of rides.filter((one) => isTest(one) && one.result === undefined)) {
      const points = await readPoints(r.id);
      const latest = await getRide(r.id); // könnte sich inzwischen geändert haben
      if (!latest) continue;
      await keepResult(latest, points);
      r.result = latest.result;
    }
  }

  async function refresh() {
    try {
      const profile = activeProfile().id;
      const rides = (await listRides()).filter((r) => ownerOf(r) === profile);
      await addResults(rides).catch((e) => log(`Testergebnis: ${e.message}`));
      if (profile !== activeProfile().id) return; // inzwischen gewechselt
      $('rides').replaceChildren(...rides.map((r) => h('li', {}, h('button', { type: 'button', class: 'secondary ride-item', onclick: () => open(r.id) },
        h('strong', {}, rideName(r)),
        h('span', {}, `${date(r.id)} · ${clock(r.seconds)} · ${value(r.power, 'W')}${r.status === 'offen' ? ' · abgebrochen' : ''}`, r.result && [' · ', h('b', {}, `FTP ${r.result.ftp} W`)])))));
      $('rides-empty').hidden = rides.length > 0;
    } catch (e) {
      log(`Fahrten laden: ${e.message}`);
      $('rides-empty').hidden = false;
      $('rides-empty').textContent = 'Die gespeicherten Fahrten lassen sich nicht laden.';
    }
  }

  function showSend() {
    const access = loadAccess(ownerOf(ride));
    $('owner').disabled = sending;
    $('send').disabled = sending || !access || Boolean(ride.intervalsId);
    $('send').textContent = sending ? 'Sende …' : ride.intervalsId ? 'Ist in Intervals.icu' : 'An Intervals.icu senden';
    $('send-hint').hidden = Boolean(access) || Boolean(ride.intervalsId);
  }

  // fresh: direkt nach dem Fahren
  async function open(id, fresh = false) {
    ride = await getRide(id);
    if (!ride) return back();
    const points = await readPoints(id).catch((e) => { log(`Messwerte laden: ${e.message}`); return []; });
    deleteAsked = 0;
    $('ftp-after').hidden = true; // die Frage zum Training kommt nur direkt nach der Fahrt
    if (isTest(ride)) {
      await keepResult(ride, points).catch((e) => log(`Testergebnis: ${e.message}`));
      if (ride.result !== undefined) onTest(ride, fresh);
    }
    $('sum-name').textContent = rideName(ride);
    $('sum-date').textContent = `${date(ride.id)} · ${STATUS[ride.status]}`;
    stats.fill(ride, points);
    $('delete').textContent = 'Fahrt löschen';
    say('sum-message', '');
    const people = listProfiles();
    $('owner-section').hidden = people.length < 2;
    $('owner').replaceChildren(...people.map((p) => h('option', { value: p.id, selected: p.id === ownerOf(ride) }, p.name)));
    say('owner-message', '');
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
    const bytes = await makeFile(ride);
    if (isIos()) { // Bluefy kann nichts herunterladen, über „Teilen“ geht es
      const files = [new File([bytes], fileName(ride), { type: 'application/octet-stream' })];
      if (!navigator.canShare?.({ files })) throw new Error('Dieser Browser kann keine Dateien speichern. Sende die Fahrt an Intervals.icu.');
      try {
        await navigator.share({ files });
      } catch (e) {
        if (e?.name !== 'AbortError') throw new Error('Das Teilen hat nicht geklappt. Tippe noch einmal oder sende die Fahrt an Intervals.icu.');
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    h('a', { href: url, download: fileName(ride) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say('sum-message', 'Die Datei liegt bei deinen Downloads.', 'good');
  }));
  const send = () => attempt(async () => {
    if (sending || !ride || ride.intervalsId) return;
    const sent = ride; // man kann währenddessen eine andere Fahrt öffnen
    sending = true;
    showSend();
    try {
      sent.intervalsId = (await uploadRide(loadAccess(ownerOf(sent)), { name: rideName(sent), bytes: await makeFile(sent), fileName: fileName(sent) })) ?? 'ja';
      await updateRide(sent);
      if (ride === sent) say('sum-message', 'Die Fahrt ist in Intervals.icu.', 'good');
    } finally {
      sending = false;
      if (ride) showSend();
    }
  });
  $('send').addEventListener('click', send);
  $('owner').addEventListener('change', () => attempt(async () => {
    const before = nameOf(ownerOf(ride));
    const wasSent = Boolean(ride.intervalsId);
    ride.profile = Number($('owner').value);
    ride.intervalsId = undefined; // für die neue Person noch nicht gesendet
    await updateRide(ride);
    $('ftp-after').hidden = true; // der Vorschlag galt der falschen Person
    say('owner-message', `Die Fahrt gehört jetzt zu ${nameOf(ownerOf(ride))}.${wasSent ? ` In Intervals.icu steht sie weiterhin bei ${before}. Lösche sie dort bei Bedarf.` : ''}`, 'good');
    say('sum-message', '');
    showSend();
  }));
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
    const { id } = activeProfile(); // man könnte währenddessen wechseln
    say('key-message', 'Prüfe den Schlüssel …');
    try {
      await checkKey(key);
      saveAccess({ key }, id);
      if (id === activeProfile().id) { $('key').value = ''; say('key-message', ''); }
    } catch (e) {
      if (id === activeProfile().id) say('key-message', e.message, 'bad');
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
    const { id } = activeProfile();
    history.replaceState(null, '', here); // der einmalige Code soll nicht in der Adresse stehen bleiben
    try {
      const login = await finishLogin({ search });
      if (!login) return;
      saveAccess(login, id);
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
    // nach dem Wechsel der Person
    reload() { $('key').value = ''; say('key-message', ''); showAccess(); return refresh(); },
    autoSend() { if (ride && loadAccess(ownerOf(ride)) && loadAuto() && ride.seconds >= AUTO_MIN) send(); },
  };
}
