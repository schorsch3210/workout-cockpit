// Oberfläche der Testseite.
import { createTrainer } from './trainer.js';

const $ = (id) => document.getElementById(id);
const STATES = { getrennt: 'Nicht verbunden', verbindet: 'Verbinde …', verbunden: 'Verbunden', sucht: 'Verbindung weg, suche den Trainer …' };
const LIMIT = { min: 50, max: 400 }; // Grenzen der Testseite, zum Schutz vor Tippfehlern
const lines = [];
let state = 'getrennt';
let lastData = 0;
let screenLock = null;

function log(text) {
  lines.push(`${new Date().toLocaleTimeString('de-CH')}  ${text}`);
  if (lines.length > 300) lines.shift();
  $('log').textContent = lines.join('\n');
}
function message(text, kind = '') {
  $('message').textContent = text;
  $('message').className = `message ${kind}`;
}
const showTarget = () => { $('target').textContent = trainer.target === null ? 'keine' : `${trainer.target} W`; };

// Der Bildschirm soll während der Fahrt anbleiben.
async function keepScreenOn() {
  if (state === 'getrennt' || screenLock || document.hidden || !navigator.wakeLock) return;
  try {
    screenLock = await navigator.wakeLock.request('screen');
    screenLock.addEventListener('release', () => { screenLock = null; });
  } catch (e) {
    log(`Bildschirm anlassen: ${e.message}`);
  }
}

function showState(next, text) {
  state = next;
  $('state').textContent = STATES[next];
  $('state').className = next === 'verbunden' ? 'good' : next === 'sucht' ? 'bad' : '';
  $('connect').hidden = next !== 'getrennt';
  $('disconnect').hidden = next === 'getrennt' || next === 'verbindet';
  $('control').disabled = next !== 'verbunden';
  if (next === 'getrennt') screenLock?.release();
  else keepScreenOn();
  if (text) message(text, 'bad');
  showTarget();
}

const seen = {};
function clearValues() {
  for (const id of ['power', 'cadence', 'speed']) $(id).textContent = '–';
}
function showData(data) {
  lastData = Date.now();
  for (const [key, digits] of [['power', 0], ['cadence', 0], ['speed', 1]]) {
    if (data[key] === undefined) continue;
    $(key).textContent = data[key].toFixed(digits);
    if (!seen[key]) { seen[key] = true; log(`Erster Messwert ${key}: ${data[key]}`); }
  }
}

const trainer = createTrainer({ bluetooth: navigator.bluetooth, onData: showData, onState: showState, log });

async function run(action) {
  try {
    await action();
  } catch (e) {
    if (e.name === 'NotFoundError') return message('Kein Gerät ausgewählt.');
    log(`Fehler: ${e.name}: ${e.message}`);
    message(e.message, 'bad');
  } finally {
    showTarget();
  }
}

async function send() {
  const watts = Number($('watts').value);
  if (!(watts >= LIMIT.min && watts <= LIMIT.max)) throw new Error(`Bitte ${LIMIT.min} bis ${LIMIT.max} Watt eingeben.`);
  const set = await trainer.setPower(watts);
  message(`Der Trainer hat ${set} W angenommen. Tritt weiter, die Watt sollten in ein paar Sekunden passen.`, 'good');
}
function step(by) {
  const now = Number($('watts').value) || 100;
  $('watts').value = Math.min(LIMIT.max, Math.max(LIMIT.min, now + by));
  if (trainer.target !== null) run(send);
}

$('connect').addEventListener('click', () => run(async () => {
  message('');
  const name = await trainer.connect();
  $('device').textContent = name || 'Trainer';
  message('Verbunden. Tritt locker los, dann erscheinen die Werte.', 'good');
}));
$('disconnect').addEventListener('click', () => run(async () => { await trainer.disconnect(); message('Getrennt.'); }));
$('power-form').addEventListener('submit', (e) => { e.preventDefault(); run(send); });
$('less').addEventListener('click', () => step(-10));
$('more').addEventListener('click', () => step(10));
$('release').addEventListener('click', () => run(async () => { await trainer.release(); message('Vorgabe beendet.'); }));
$('copy').addEventListener('click', () => run(async () => {
  await navigator.clipboard.writeText(lines.join('\n'));
  message('Protokoll kopiert.', 'good');
}));
document.addEventListener('visibilitychange', keepScreenOn);
setInterval(() => { if (Date.now() - lastData > 4000) clearValues(); }, 1000);

if (!navigator.bluetooth) {
  $('connect').disabled = true;
  message('Dieser Browser kann kein Bluetooth. Bitte Chrome oder Edge am PC oder Chrome auf Android benutzen. Auf dem iPhone geht es nicht.', 'bad');
}
showState('getrennt');
