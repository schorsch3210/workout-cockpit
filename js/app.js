// Oberfläche: Geräte verbinden, Training wählen, fahren.
import { isIos } from './bluetooth.js';
import { writeRide } from './db.js';
import { initFtp } from './ftp-ui.js';
import { confirmDelete, initEditor } from './editor-ui.js';
import { createHeart } from './heart.js';
import { h } from './dom.js';
import { guideAtStart } from './guide.js';
import { describeCadence, formatDuration, segments } from './edit.js';
import { estimateLoad, totalSeconds } from './model.js';
import { drawProfile } from './profile.js';
import { listOwn } from './own.js';
import { initProfiles } from './profiles-ui.js';
import { activeProfile, listProfiles } from './profiles.js';
import { createRecording } from './record.js';
import { clock, createRide, describePart, describeWatts, rideParts } from './ride.js';
import { initRides } from './rides-ui.js';
import { initShell, showTab } from './shell.js';
import { GROUPS, loadFtp, saveFtp, validFtp } from './store.js';
import { createTrainer } from './trainer.js';
import { VERSION, VERSIONS, VERSION_DATE } from './version.js';

const $ = (id) => document.getElementById(id);
const STATES = { getrennt: 'Nicht verbunden', verbindet: 'Verbinde …', verbunden: 'Verbunden', sucht: 'Verbindung weg, suche den Trainer …' };
const RIDE_STATES = {
  waiting: 'Tritt los, dann läuft die Zeit.',
  running: '',
  paused: 'Pause',
  lost: 'Trainer nicht verbunden. Die Zeit steht.',
  done: 'Geschafft!',
};
const lines = [];
const seen = {};
let state = 'getrennt';
let lastData = 0;
let lastPedal = -Infinity;
let recentPower = []; // Messwerte der letzten drei Sekunden, damit die Anzeige ruhiger ist
let lastHeart = 0;
let cadence = null;     // letzte Trittfrequenz mit Zeitpunkt
let speed = null;       // letztes Tempo mit Zeitpunkt
let bpm = null;         // letzter gültiger Puls
let recording = null;
let screenLock = null;
let ftp = loadFtp();
let ride = null;
let sent = null;     // zuletzt an den Trainer geschickte Watt
let sending = false;
let retryAt = 0;

// --- Meldungen --------------------------------------------------------------

function log(text) {
  lines.push(`${new Date().toLocaleTimeString('de-AT')}  ${text}`);
  if (lines.length > 500) lines.shift();
  $('log').textContent = lines.join('\n');
}
log(`Workout-Cockpit ${VERSION} vom ${VERSION_DATE}`);
$('version').textContent = `Version ${VERSION} vom ${VERSION_DATE}`;
$('news').replaceChildren(...VERSIONS.flatMap(({ version, date, news }, i) => [
  i > 0 && h('h3', {}, `Version ${version} vom ${date}`),
  h('ul', {}, news.map((text) => h('li', {}, text))),
].filter(Boolean)));
function message(text, kind = '') {
  $('message').textContent = text;
  $('message').className = `message ${kind}`;
}

// Der Bildschirm soll während der Fahrt anbleiben.
const ios = isIos();
async function keepScreenOn() {
  if (state !== 'getrennt' && !document.hidden) dimBluefy(true);
  if (state === 'getrennt' || screenLock || document.hidden || !navigator.wakeLock) return;
  try {
    screenLock = await navigator.wakeLock.request('screen');
    screenLock.addEventListener('release', () => { screenLock = null; });
  } catch (e) {
    log(`Bildschirm anlassen: ${e.message}`);
  }
}

// Bluefy am iPhone hat dafür eine eigene Funktion.
function dimBluefy(on) {
  try {
    navigator.bluetooth?.setScreenDimEnabled?.(on)?.catch?.(() => {});
  } catch (e) {
    log(`Bildschirm (Bluefy): ${e?.message ?? e}`);
  }
}
function releaseScreen() {
  screenLock?.release();
  dimBluefy(false);
}

// --- Trainer ----------------------------------------------------------------

function showState(next, text) {
  state = next;
  sent = null; // nach jeder Änderung die Vorgabe neu senden
  $('state').textContent = STATES[next];
  $('state').className = next === 'verbunden' ? 'good' : next === 'sucht' ? 'bad' : '';
  $('connect').hidden = next !== 'getrennt';
  $('disconnect').hidden = next === 'getrennt' || next === 'verbindet';
  if (next !== 'getrennt') keepScreenOn();
  else if (!ride) releaseScreen();
  if (text) message(text, 'bad');
  updateStart();
  if (ride) tick();
}

function showData(data) {
  const now = Date.now();
  lastData = now;
  if (data.power > 0 || data.cadence > 0) lastPedal = now;
  if (data.power !== undefined) {
    recording?.measurePower(data.power, now);
    recentPower = [...recentPower.filter((p) => now - p.at < 3000), { at: now, watts: data.power }];
    const mean = Math.round(recentPower.reduce((n, p) => n + p.watts, 0) / recentPower.length);
    $('power').textContent = mean;
    $('test-power').textContent = `${mean} W`;
  }
  if (data.speed !== undefined) speed = { value: data.speed, at: now };
  if (data.cadence !== undefined) {
    cadence = { value: data.cadence, at: now };
    $('cadence').textContent = Math.round(data.cadence);
  }
  for (const key of Object.keys(data)) {
    if (!seen[key]) { seen[key] = true; log(`Erster Messwert ${key}: ${data[key]}`); }
  }
}

const SILENT = 'Der Gurt ist verbunden, sendet aber keinen Puls. Bei Polar-Gurten: in der App Polar Flow die neueste Firmware installieren und dort den sicheren Modus (verschlüsseltes Bluetooth) ausschalten.';
let heartSilent = false;
function showHeartState(next, text = '') {
  $('heart-state').textContent = next === 'sucht' ? 'Verbindung weg, suche den Pulsgurt …' : STATES[next];
  $('heart-state').className = next === 'verbunden' ? 'good' : next === 'sucht' ? 'bad' : '';
  $('heart-connect').hidden = next !== 'getrennt';
  $('heart-disconnect').hidden = next === 'getrennt' || next === 'verbindet';
  if (next !== 'verbunden') showBpm('–');
  $('heart-message').textContent = text || (heartSilent ? SILENT : ''); // bleibt stehen, bis Werte kommen
}
function showBpm(text) {
  $('heart').textContent = text;
  $('heart-now').textContent = text === '–' ? '' : `${text} bpm`;
}
function showHeart({ bpm: beats, contact }) {
  lastHeart = Date.now();
  heartSilent = false;
  const valid = beats > 0 && contact !== false;
  bpm = valid ? beats : null;
  if (valid && !seen.heart) { seen.heart = true; log(`Erster Puls: ${beats}`); }
  showBpm(valid ? beats : '–');
  $('heart-message').textContent = valid ? '' : 'Kein Hautkontakt. Elektroden befeuchten und Gurt enger stellen.';
}

const subscribeWait = ios ? 2000 : undefined;
const heart = createHeart({ subscribeWait, bluetooth: navigator.bluetooth, onData: showHeart, onState: showHeartState, onSilent: () => { heartSilent = true; showHeartState('verbunden'); }, log });
const trainer = createTrainer({ subscribeWait, bluetooth: navigator.bluetooth, onData: showData, onState: showState, log });

// Am iPhone fehlen Geräte manchmal in der gefilterten Liste. Beim nächsten Versuch zeigt sie deshalb alle.
const ALL_HINT = ' Fehlte dein Gerät in der Liste? Weck es auf und tippe noch einmal, dann zeigt die Liste alle Geräte in der Nähe.';
let showAllTrainers = false;
let showAllHearts = false;
async function run(action) {
  try {
    await action();
  } catch (e) {
    if (e.name === 'NotFoundError') { showAllTrainers = ios; return message(`Kein Gerät ausgewählt.${ios ? ALL_HINT : ''}`); }
    log(`Fehler: ${e.name}: ${e.message}`);
    message(e.message, 'bad');
  }
}
const connect = () => run(async () => {
  message('');
  $('device').textContent = (await trainer.connect({ showAll: showAllTrainers })) || 'Trainer';
  showAllTrainers = false;
  message('Verbunden.', 'good');
});

// --- Training wählen --------------------------------------------------------

let all = []; // alles aus der Auswahlliste, eigene Trainings zuerst
const chosen = () => all[Number($('workout').value)];
// id: dieses eigene Training auswählen, sonst bleibt die Auswahl
function fillWorkouts(id = chosen()?.id) {
  const before = chosen();
  const own = listOwn();
  const groups = [...(own.length ? [{ name: 'Eigene Trainings', workouts: own }] : []), ...GROUPS];
  all = groups.flatMap((g) => g.workouts);
  $('workout').replaceChildren(...groups.map((g) => h('optgroup', { label: g.name },
    ...g.workouts.map((w) => h('option', { value: all.indexOf(w) }, w.name)))));
  const at = all.findIndex((w) => (id ? w.id === id : w === before));
  $('workout').value = at < 0 ? all.indexOf(GROUPS[0].workouts[0]) : at;
}
fillWorkouts();

// Zeigt die Werte zum angetippten Balken. Während der Fahrt verschwinden sie nach einigen Sekunden wieder.
const BAR_HINT = 'Tippe auf einen Balken, um die Watt zu sehen.';
let barTimer;
function showBar({ start: at }) {
  const parts = ride?.parts ?? (ftp ? rideParts(chosen(), ftp) : null);
  const target = $(ride ? 'ride-info' : 'preview-info');
  if (!parts) { target.textContent = 'Trage zuerst deinen FTP ein, dann erscheinen hier die Watt.'; return; }
  const part = parts.findLast((p) => p.start <= at);
  target.replaceChildren(
    h('strong', {}, describeWatts(part, ride?.snapshot().factor)),
    h('span', {}, [part.label, formatDuration(part.seconds), part.round && `Runde ${part.round}`, part.label !== `Zone ${part.zone}` && `Zone ${part.zone}`, describeCadence(part), `ab ${clock(part.start)}`].filter(Boolean).join(' · ')),
  );
  clearTimeout(barTimer);
  if (ride) barTimer = setTimeout(() => { target.textContent = BAR_HINT; }, 8000);
}

function draw(id, workout) {
  const width = Math.floor($(id).clientWidth);
  if (!width) return;
  if (workout.unit === 'W' && !ftp) { $(id).replaceChildren(); return; } // ohne FTP lassen sich die Zonen nicht zeigen
  const rider = { ftp };
  $(id).replaceChildren(drawProfile(segments(workout, rider), { width, target: 'POWER', reference: ftp ? `${ftp} W` : undefined, onHover: showBar, onSelect: showBar }));
}
function updateStart() {
  const why = !ftp ? 'Trage zuerst deinen FTP ein oder lass ihn schätzen.' : state !== 'verbunden' ? 'Verbinde zuerst den Trainer.' : '';
  $('start').disabled = Boolean(why);
  $('start').textContent = listProfiles().length > 1 ? `Training starten als ${activeProfile().name}` : 'Training starten';
  $('start-hint').textContent = why;
}
function showWorkout() {
  const workout = chosen();
  const load = estimateLoad(workout, ftp);
  $('test-note').hidden = !workout.test;
  $('edit').hidden = Boolean(workout.test); // sein Ablauf gehört zur Auswertung
  $('own-delete').hidden = !workout.id; // nur eigene Trainings
  $('facts').textContent = workout.test ? 'Dauer: meist 15 bis 25 min' : [formatDuration(totalSeconds(workout)), load && `Belastung ${load.tss} TSS`, load && `Intensität ${load.intensity} %`].filter(Boolean).join(' · ');
  $('preview-info').textContent = BAR_HINT;
  draw('preview', workout);
  updateStart();
}

// --- Fahren -----------------------------------------------------------------

// Läuft gerade eine Stufe im Rampentest? Dann genügt zum Beenden ein Tippen.
const isTesting = (now) => Boolean(chosen().test) && now.index > 0 && now.state !== 'done';

function showRide() {
  const now = ride.snapshot();
  const { part, next } = now;
  const done = now.state === 'done';
  const percent = Math.round(now.factor * 100);
  const testing = isTesting(now);
  $('ride-state').textContent = now.state === 'lost' && state === 'sucht' ? STATES.sucht : testing && now.state === 'waiting' ? 'Fertig? Dann tippe unten auf den Knopf.' : RIDE_STATES[now.state];
  $('ride-state').className = `ride-state ${now.state === 'lost' ? 'bad' : 'good'}`;
  $('part').textContent = done ? 'Training beendet' : part.round ? `${part.label} · ${part.round}` : part.label;
  $('part').className = `part zone-${part.zone}`;
  $('part-left').textContent = clock(done ? 0 : now.partLeft);
  $('goal').textContent = done ? '–' : now.goal;
  $('goal-label').textContent = `Soll-Watt (Zone ${part.zone})`;
  $('cadence-label').textContent = part.cadence && !done ? `Trittfrequenz (Ziel ${describeCadence(part)})` : 'Trittfrequenz (U/min)';
  $('next').textContent = done ? '' : next ? `Danach: ${describePart(next, now.factor)}` : 'Danach: fertig';
  $('total').textContent = chosen().test ? `Gefahren: ${clock(Math.floor(now.elapsed))}` : `${clock(Math.floor(now.elapsed))} von ${clock(now.total)} · noch ${clock(now.left)}`;
  $('progress').style.width = `${(now.elapsed / now.total) * 100}%`;
  $('factor').textContent = `${percent} %`;
  $('pause').textContent = ride.paused ? 'Weiter' : 'Pause';
  $('ride-buttons').hidden = done;
  for (const id of ['skip', 'change']) $(id).hidden = Boolean(chosen().test); // würde das Ergebnis verfälschen
  $('reconnect').hidden = state !== 'getrennt' || done;
  $('finish').textContent = done ? 'Zur Zusammenfassung' : testing ? 'Ich kann nicht mehr' : finishAsked() ? 'Wirklich beenden?' : 'Beenden';
}

// Schickt die Watt nur, wenn sie sich geändert haben, und nie zwei Befehle gleichzeitig.
async function sendGoal(watts) {
  if (sending || state !== 'verbunden' || watts === sent || Date.now() < retryAt) return;
  sending = true;
  sent = watts;
  try {
    if (watts === null) await trainer.release();
    else await trainer.setPower(watts);
  } catch (e) {
    log(`Vorgabe ${watts} W: ${e.message}`);
    sent = undefined; // gleich noch einmal versuchen
    retryAt = Date.now() + 2000;
  } finally {
    sending = false;
  }
}

function tick() {
  const now = Date.now();
  if (now - lastData > 4000) {
    for (const id of ['power', 'cadence']) $(id).textContent = '–';
    $('test-power').textContent = '–';
  }
  if (now - lastHeart > 6000) showBpm('–');
  if (!ride) return;
  const before = ride.snapshot().state;
  const { state: rideState, command, goal } = ride.update({ now, lastPedal, connected: state === 'verbunden' });
  recording.update({
    now, goal,
    riding: before === 'running',
    cadence: cadence && now - cadence.at < 4000 ? cadence.value : null,
    heart: now - lastHeart < 6000 ? bpm : null,
    speed: speed && now - speed.at < 4000 ? speed.value : null,
  });
  if (rideState === 'done') recording.finish('fertig');
  if (rideState !== before) log(`Training: ${RIDE_STATES[rideState] || 'läuft'}`);
  sendGoal(command);
  showRide();
}

let askedAt = 0;
const finishAsked = () => Date.now() - askedAt < 4000;

function setView(view) {
  document.body.dataset.view = view;
  window.scrollTo(0, 0);
}
function start() {
  const workout = chosen();
  ride = createRide(rideParts(workout, ftp));
  $('save-warning').hidden = true;
  recording = createRecording({
    name: workout.name, ftp, plan: workout.test ? undefined : estimateLoad(workout, ftp), test: workout.test, profile: activeProfile().id, write: writeRide,
    onSaved: (error) => {
      if (error) log(`Speichern: ${error.message}`);
      $('save-warning').hidden = !error;
    },
  });
  navigator.storage?.persist?.().catch(() => {}); // bittet den Browser, die Fahrten nicht von sich aus zu löschen
  sent = undefined;
  askedAt = 0;
  lastPedal = -Infinity; // erst mit dem nächsten Tritt geht es los
  message('');
  log(`Start: ${workout.name}, FTP ${ftp} W`);
  $('ride-name').textContent = workout.name;
  $('ride-info').textContent = BAR_HINT;
  setView('ride');
  draw('ride-profile', workout);
  tick();
}
async function finish() {
  if (!ride) return;
  const end = ride.snapshot();
  if (end.state !== 'done' && !isTesting(end) && !finishAsked()) { askedAt = Date.now(); showRide(); return; }
  const done = recording;
  const workout = chosen();
  const { meanFactor: factor } = ride;
  done.finish(isTesting(end) ? 'fertig' : 'beendet'); // eine ganz gefahrene Fahrt bleibt „fertig“
  ride = null;
  recording = null;
  askedAt = 0;
  await done.flush();
  if (done.id && $('save-warning').hidden) {
    await rides.open(done.id, true);
    if (!workout.test) fitness.afterRide({ points: done.points, ftp, factor, intensity: estimateLoad(workout, ftp).intensity });
    rides.autoSend();
  }
  else { setView('setup'); showWorkout(); }
  if (state === 'getrennt') releaseScreen();
  else await run(() => trainer.release());
  sent = null;
}

const editor = initEditor({
  onList: fillWorkouts,
  onDone: (id, text = '') => {
    fillWorkouts(id);
    setView('setup');
    showWorkout();
    $('own-saved').textContent = text;
    $('edit').scrollIntoView({ block: 'center' });
  },
});
$('edit').addEventListener('click', () => {
  $('own-saved').textContent = '';
  setView('edit'); // zuerst zeigen, sonst fehlt der Grafik die Breite
  editor.open(chosen(), ftp);
});
$('own-delete').addEventListener('click', () => {
  const { id, name } = chosen();
  try {
    if (!confirmDelete({ id, name })) return;
    fillWorkouts();
    showWorkout();
    $('own-saved').textContent = `„${name}“ gelöscht.`;
  } catch (e) {
    message(e.message, 'bad');
  }
});

const fitness = initFtp({
  getFtp: () => ftp,
  setFtp: (watts) => {
    ftp = watts;
    saveFtp(ftp);
    $('ftp').value = ftp;
    $('ftp-message').textContent = '';
    showWorkout();
  },
});
const rides = initRides({ onTest: fitness.showTest, setView, onBack: showWorkout, onLogin: () => showTab('more'), log });
window.addEventListener('pagehide', () => recording?.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) recording?.flush(); });

// --- Knöpfe -----------------------------------------------------------------

$('connect').addEventListener('click', connect);
$('reconnect').addEventListener('click', connect);
$('disconnect').addEventListener('click', () => run(async () => { await trainer.disconnect(); message('Getrennt.'); }));
$('heart-connect').addEventListener('click', async () => {
  heartSilent = false;
  $('heart-message').textContent = '';
  try {
    $('heart-device').textContent = (await heart.connect({ showAll: showAllHearts })) || 'Pulsgurt';
    showAllHearts = false;
  } catch (e) {
    if (e.name !== 'NotFoundError') log(`Pulsgurt: ${e.name}: ${e.message}`);
    else showAllHearts = ios;
    $('heart-message').textContent = e.name === 'NotFoundError' ? `Kein Gurt ausgewählt.${ios ? ALL_HINT : ''}` : e.message;
  }
});
$('heart-disconnect').addEventListener('click', () => { heartSilent = false; heart.disconnect(); });

const people = initProfiles({
  log,
  onSwitch: () => {
    ftp = loadFtp();
    $('ftp').value = ftp ?? '';
    $('ftp-message').textContent = '';
    fitness.reset();
    rides.reload();
    $('own-saved').textContent = '';
    fillWorkouts();
    showWorkout();
  },
});

$('ftp').value = ftp ?? '';
$('ftp').addEventListener('input', () => {
  const value = Number($('ftp').value);
  ftp = validFtp(value) ? value : null;
  if (ftp) saveFtp(ftp);
  $('ftp-message').textContent = ftp || !$('ftp').value ? '' : 'Bitte eine ganze Zahl zwischen 50 und 600 eingeben.';
  showWorkout();
});
$('workout').addEventListener('change', () => { $('own-saved').textContent = ''; showWorkout(); });
$('start').addEventListener('click', start);
$('pause').addEventListener('click', () => { ride.setPaused(!ride.paused); tick(); });
$('skip').addEventListener('click', () => { ride.skip(); tick(); });
$('easier').addEventListener('click', () => { ride.changeFactor(-0.05); tick(); });
$('harder').addEventListener('click', () => { ride.changeFactor(0.05); tick(); });
$('finish').addEventListener('click', finish);

$('copy').addEventListener('click', async () => {
  const note = $('copy-message');
  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    note.textContent = 'Protokoll kopiert.';
    note.className = 'message good';
  } catch {
    note.textContent = 'Kopieren hat nicht geklappt. Markiere den Text unten und kopiere ihn von Hand.';
    note.className = 'message bad';
  }
});

document.addEventListener('visibilitychange', keepScreenOn);
window.addEventListener('resize', () => draw(ride ? 'ride-profile' : 'preview', chosen()));
window.addEventListener('beforeunload', (e) => { if ((ride && ride.snapshot().state !== 'done') || editor.changed()) e.preventDefault(); });

if (!navigator.bluetooth) {
  $('connect').disabled = true;
  $('heart-connect').disabled = true;
  if (!ios) message('Dieser Browser kann kein Bluetooth. Bitte Chrome oder Edge am PC, Chrome auf Android oder Bluefy auf dem iPhone benutzen.', 'bad');
}
$('ios-help').hidden = !ios || Boolean(navigator.bluetooth);
$('ios-ride').hidden = !ios || !navigator.bluetooth;
$('ios-old').hidden = !ios || CSS.supports('color', 'light-dark(#fff, #000)');
$('ios-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname);
    $('ios-message').textContent = 'Adresse kopiert. Füge sie in Bluefy oben in die Adresszeile ein.';
  } catch {
    $('ios-message').textContent = `Gib diese Adresse in Bluefy ein: ${location.origin + location.pathname}`;
  }
});
initShell({ onShow: (tab) => { if (tab === 'training') draw('preview', chosen()); } }); // vorher war die Grafik verdeckt
showState('getrennt');
showHeartState('getrennt');
showWorkout();
guideAtStart(() => people.askAtStart());
new Worker('js/ticker.js').addEventListener('message', tick);
