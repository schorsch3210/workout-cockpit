// Erzeugt aus dem Workout-Planer mit scripts/planer.mjs. Nicht hier ändern, sondern im Planer.
// Baukasten: zeigt ein Training an und lässt es bearbeiten.
import { h } from './dom.js';
import * as edit from './edit.js';
import { estimateLoad, ramp, repeat, step, totalSeconds, validate } from './model.js';
import { drawProfile } from './profile.js';
import { TEMPLATES, buildTemplate } from './templates.js';

const newUid = () => crypto.randomUUID();
const START_WORKOUT = { name: '', target: 'POWER', unit: '%', blocks: [] };

const DRAFT = 'cockpit-draft';
const $ = (id) => document.getElementById(id);
const same = (a, b) => a.join('.') === b?.join('.');

let onChange = () => {};
let workout = loadDraft();
let ride = null;
let open = null; // Pfad des geöffneten Blocks
let undo = [];
let lastKey = null;
let profile = [];

export const getWorkout = () => workout;

export function loadWorkout(next, note) {
  change(next, { path: null, note });
}

// Danach gilt das Training als neu, der bisherige Kalendereintrag bleibt unverändert.
export function renewUid() {
  workout = { ...workout, uid: newUid() };
  localStorage.setItem(DRAFT, JSON.stringify(workout));
}

// Merkt sich, zu welchem Eintrag in „Eigene Trainings“ das Training gehört.
// Gilt auch für ältere Stände, damit „Rückgängig“ die Zuordnung nicht verliert.
export function setLibraryId(uid, libraryId) {
  const mark = (w) => (w.uid === uid ? { ...w, libraryId } : w);
  undo = undo.map(mark);
  workout = mark(workout);
  localStorage.setItem(DRAFT, JSON.stringify(workout));
  onChange();
}

// Eigener Wert in Gramm pro Stunde, undefined heisst: Empfehlung verwenden.
export function setCarbs(carbs) {
  const { carbs: old, ...rest } = workout;
  change(carbs === undefined ? rest : { ...rest, carbs }, { key: 'carbs' });
}

export function setRide(value) {
  ride = value;
  render();
}

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT));
    validate(draft); // wirft einen Fehler, wenn der Aufbau nicht stimmt
    return { uid: newUid(), ...draft };
  } catch {
    return { ...structuredClone(START_WORKOUT), uid: newUid() };
  }
}

// --- Änderungen -------------------------------------------------------------

// key fasst Tippen im selben Feld zu einem einzigen Rückgängig-Schritt zusammen.
function change(next, { key = null, path = open, focus, note = '' } = {}) {
  if (key === null || key !== lastKey) undo = [...undo.slice(-49), workout];
  lastKey = key;
  workout = next;
  localStorage.setItem(DRAFT, JSON.stringify(workout));
  $('builder-note').textContent = note;
  if (key !== null) {
    refresh();
    return;
  }
  open = path;
  render(focus);
}

const setBlocks = (blocks, options) => change({ ...workout, blocks }, options);

function updateBlock(path, block, field) {
  setBlocks(edit.replaceAt(workout.blocks, path, block), { key: field && `${path}/${field}` });
}

// Vorgaben sind in % FTP notiert und werden passend zur gewählten Steuerung umgerechnet.
function preset(block) {
  let w = { target: 'POWER', unit: '%', blocks: [block] };
  if (workout.target === 'HR') w = edit.convertTarget(w, 'HR');
  else if (workout.unit === 'W') w = edit.convertUnit(w, 'W', ride?.ftp ?? 200);
  return w.blocks[0];
}

const PRESETS = {
  warmup: () => ramp(600, 45, 70, { label: 'Einfahren' }),
  block: () => step(300, 75),
  intervals: () => repeat(4, step(240, 100), step(180, 50, 50, { label: 'Pause' })),
  cooldown: () => ramp(600, 65, 45, { label: 'Ausfahren' }),
};

function add(name, parent = []) {
  const list = parent.length ? edit.getAt(workout.blocks, parent).blocks : workout.blocks;
  const path = [...parent, list.length];
  setBlocks(edit.insertAt(workout.blocks, path, preset(PRESETS[name]())), { path, focus: 'toggle' });
}

const ACTIONS = {
  up: (path) => moveBlock(path, -1, 'up'),
  down: (path) => moveBlock(path, 1, 'down'),
  copy: (path) => {
    const next = [...path.slice(0, -1), path.at(-1) + 1];
    setBlocks(edit.duplicateAt(workout.blocks, path), { path: next, focus: 'copy' });
  },
  wrap: (path) => setBlocks(edit.wrapAt(workout.blocks, path), { path, focus: 'times' }),
  unwrap: (path) => setBlocks(edit.unwrapAt(workout.blocks, path), { path: null }),
  remove: (path) => setBlocks(edit.removeAt(workout.blocks, path), { path: null, note: 'Block gelöscht. Mit „Rückgängig“ holst du ihn zurück.' }),
};

function moveBlock(path, direction, focus) {
  const result = edit.move(workout.blocks, path, direction);
  if (!same(result.path, path)) setBlocks(result.blocks, { path: result.path, focus });
}

// --- Eingabefelder ----------------------------------------------------------

const toNumber = (text) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));
const shown = (value) => (Number.isFinite(value) ? String(value) : '');

function field(label, value, { unit = '', onchange, name, hint = '', wide = false, text = false }) {
  return h('label', { class: `field ${wide ? 'wide' : ''}` },
    h('span', {}, label),
    h('span', { class: 'input' },
      h('input', { type: 'text', inputmode: text ? 'text' : 'numeric', name, placeholder: hint, value, autocomplete: 'off', oninput: onchange, maxlength: text ? 40 : 5 }),
      unit && h('span', { class: 'unit' }, unit)));
}

function editor(path, block) {
  const isRamp = block.type === 'ramp';
  const unit = workout.target === 'HR' || workout.unit === '%' ? '%' : 'W';
  const current = () => edit.getAt(workout.blocks, path);
  const form = h('div', { class: 'editor' });
  const text = (name) => form.querySelector(`[name="${name}"]`).value;

  const setDuration = (e) => {
    const [min, sec] = [text('min'), text('sec')].map((t) => (t.trim() ? toNumber(t) : 0));
    updateBlock(path, { ...current(), seconds: min * 60 + sec }, e.target.name);
  };
  const setTarget = (e) => {
    const from = toNumber(text('from'));
    const to = toNumber(text('to'));
    updateBlock(path, isRamp
      ? { ...current(), from, to }
      : { ...current(), low: from, high: text('to').trim() ? to : from }, e.target.name);
  };
  const setCadence = (e) => {
    const { cadence, ...rest } = current();
    const [low, high] = [text('cad-low'), text('cad-high')];
    updateBlock(path, low.trim() || high.trim()
      ? { ...rest, cadence: { low: toNumber(low), high: high.trim() ? toNumber(high) : toNumber(low) } }
      : rest, e.target.name);
  };
  const setType = (e) => {
    const { type, seconds, low, high, from, to, ...extra } = current();
    if (e.target.value === 'ramp') updateBlock(path, ramp(seconds, low, high > low ? high : low + (unit === 'W' ? 50 : 20), extra));
    else updateBlock(path, step(seconds, Math.round((from + to) / 2), undefined, extra));
  };

  const [from, to] = isRamp ? [block.from, block.to] : [block.low, block.high === block.low ? NaN : block.high];
  const c = block.cadence;
  form.append(
    h('label', { class: 'field wide' }, h('span', {}, 'Verlauf'),
      h('select', { onchange: setType, name: 'type' },
        h('option', { value: 'step', selected: !isRamp }, 'Gleichmässig'),
        h('option', { value: 'ramp', selected: isRamp }, 'Rampe (in Stufen)'))),
    field('Dauer', shown(Math.floor(block.seconds / 60)), { unit: 'min', name: 'min', onchange: setDuration }),
    field('und', shown(block.seconds % 60), { unit: 's', name: 'sec', onchange: setDuration }),
    field(isRamp ? 'Ziel von' : 'Ziel', shown(from), { unit, name: 'from', onchange: setTarget }),
    field(isRamp ? 'Ziel bis' : 'bis (freiwillig)', shown(to), { unit, name: 'to', onchange: setTarget }),
    field('Trittfrequenz (freiwillig)', shown(c?.low), { unit: 'U/min', name: 'cad-low', onchange: setCadence }),
    field('bis (freiwillig)', c?.high === c?.low ? '' : shown(c?.high), { unit: 'U/min', name: 'cad-high', onchange: setCadence }),
    field('Bezeichnung (freiwillig)', block.label ?? '', {
      name: 'label', wide: true, text: true,
      onchange: (e) => updateBlock(path, { ...current(), label: e.target.value || undefined }, 'label'),
    }),
  );
  return form;
}

// --- Liste ------------------------------------------------------------------

function actionButtons(path, block) {
  const isRepeat = block.type === 'repeat';
  const button = (action, label, disabled = false) => h('button', {
    type: 'button', class: 'small', 'data-action': action, disabled, onclick: () => ACTIONS[action](path),
  }, label);
  const top = path.length === 1;
  return h('div', { class: 'actions' },
    button('up', '↑ Hoch', top && path[0] === 0),
    button('down', '↓ Runter', top && path[0] === workout.blocks.length - 1),
    button('copy', 'Kopieren'),
    edit.canWrap(workout.blocks, path) && button('wrap', 'Wiederholen'),
    isRepeat && button('unwrap', 'Auflösen'),
    button('remove', 'Löschen'));
}

function blockItem(block, path) {
  const isOpen = same(path, open);
  const number = path.map((i) => i + 1).join('.');
  const toggle = h('button', {
    type: 'button', class: 'summary', 'data-action': 'toggle', 'aria-expanded': String(isOpen),
    onclick: () => { open = isOpen ? null : path; lastKey = null; render('toggle', path); },
  });
  const item = h('li', { class: `block ${block.type} ${isOpen ? 'open' : ''}`, 'data-path': path.join('.') }, toggle);

  if (block.type === 'repeat') {
    toggle.append(h('span', { class: 'number' }, number), h('span', { class: 'what' }), h('span', { class: 'time glass' }));
    if (isOpen) {
      item.append(
        h('div', { class: 'editor' }, field('Anzahl Wiederholungen', shown(block.times), {
          name: 'times', unit: 'mal',
          onchange: (e) => updateBlock(path, { ...edit.getAt(workout.blocks, path), times: toNumber(e.target.value) }, 'times'),
        })),
        actionButtons(path, block));
    }
    item.append(
      h('ol', { class: 'blocks' }, block.blocks.map((b, i) => blockItem(b, [...path, i]))),
      h('button', { type: 'button', class: 'small add-inside', onclick: () => add('block', path) }, '+ Block in dieser Wiederholung'));
  } else {
    toggle.append(h('span', { class: 'number' }, number), h('span', { class: 'chip' }), h('span', { class: 'what' }), h('span', { class: 'time glass' }));
    if (isOpen) item.append(editor(path, block), actionButtons(path, block));
  }
  return item;
}

// --- Vorlagen ---------------------------------------------------------------

function applyTemplate(template, variant) {
  const next = { ...buildTemplate(template, variant, { target: workout.target, unit: workout.unit, ftp: ride?.ftp }), uid: newUid() };
  const switched = next.target !== workout.target ? ' Sie wird nach % vom FTP gesteuert, weil der Puls für kurze Intervalle zu langsam reagiert.' : '';
  $('templates').open = false;
  change(next, { path: null, note: `Vorlage „${next.name}“ geladen.${switched} Mit „Rückgängig“ holst du das vorherige Training zurück.` });
  $('templates').querySelector('summary').focus();
}

function renderTemplates() {
  const steering = { target: workout.target, unit: workout.unit, ftp: ride?.ftp };
  $('template-list').replaceChildren(...TEMPLATES.map((t) => h('li', {},
    h('h3', {}, t.name),
    h('p', { class: 'note' }, t.text, workout.target === 'HR' && !t.hr && ' Nur nach Watt.'),
    h('div', { class: 'row' }, t.variants.map((v) => {
      const w = buildTemplate(t, v, steering);
      const load = estimateLoad(w, ride?.ftp);
      return h('button', { type: 'button', class: 'small variant', onclick: () => applyTemplate(t, v) },
        h('strong', {}, v.label),
        h('span', {}, `${edit.formatDuration(totalSeconds(w))}${load ? ` · ${load.tss} TSS` : ''}`));
    })))));
}

// --- Anzeige ----------------------------------------------------------------

function render(focus, focusPath = open) {
  $('name').value = workout.name;
  for (const input of document.querySelectorAll('[name=steering]')) {
    input.checked = input.value === (workout.target === 'HR' ? 'HR' : workout.unit);
    if (input.value === 'W') input.disabled = !ride?.ftp;
  }
  $('blocks').replaceChildren(...workout.blocks.map((b, i) => blockItem(b, [i])));
  refresh();
  if (focus && focusPath) {
    const item = document.querySelector(`#blocks [data-path="${focusPath.join('.')}"]`);
    let target = item?.querySelector(focus === 'times' ? '[name=times]' : `[data-action="${focus}"]`);
    if (target?.disabled) target = item.querySelector('[data-action="toggle"]');
    target?.focus();
  }
}

// Aktualisiert alles ausser den Eingabefeldern, damit beim Tippen nichts verloren geht.
function refresh() {
  $('undo').disabled = !undo.length;
  if ($('templates').open) renderTemplates();
  $('empty').hidden = workout.blocks.length > 0;

  const errors = validate(workout);
  $('errors').replaceChildren(...errors.map((text) => h('li', {}, text)));

  const bounds = edit.zoneBounds(workout.target, ride);
  const needsFtp = workout.unit === 'W' && !ride?.ftp;
  for (const item of document.querySelectorAll('#blocks [data-path]')) {
    const block = edit.getAt(workout.blocks, item.dataset.path.split('.').map(Number));
    const what = item.querySelector(':scope > .summary .what');
    const seconds = totalSeconds({ blocks: [block] });
    item.querySelector(':scope > .summary .time').textContent = seconds > 0 ? edit.formatDuration(seconds) : '–';
    if (block.type === 'repeat') {
      what.replaceChildren(h('strong', {}, `${shown(block.times) || '?'} × wiederholen`));
      continue;
    }
    const isRamp = block.type === 'ramp';
    const middle = isRamp ? (block.from + block.to) / 2 : (block.low + block.high) / 2;
    const known = !needsFtp && Number.isFinite(middle);
    const zone = !known ? 1 : edit.zoneOf(edit.toPercent(middle, workout, ride?.ftp), bounds);
    item.querySelector(':scope > .summary .chip').className = `chip zone-${zone}`;
    const goal = edit.describeTarget(block, workout, ride).replace(/ (?=%|W|bpm)/g, '\u00a0');
    // Beide Designs zeigen dasselbe, nur anders angeordnet.
    what.replaceChildren(
      h('strong', { class: 'glass' }, block.label || (known ? `Zone ${zone}` : 'Block')),
      h('span', { class: 'glass' }, [goal, known && block.label && `Zone ${zone}`, edit.describeCadence(block)].filter(Boolean).join(' · ')),
      h('strong', { class: 'classic' }, `${edit.formatDuration(block.seconds)} · ${goal}`),
      h('span', { class: 'classic' }, [known && `Zone ${zone}`, block.label, edit.describeCadence(block)].filter(Boolean).join(' · ')));
  }

  const load = errors.length ? null : estimateLoad(workout, ride?.ftp);
  $('duration').textContent = errors.length ? '–' : edit.formatDuration(totalSeconds(workout));
  $('tss').textContent = load ? `${workout.target === 'HR' ? '~' : ''}${load.tss}` : '–';
  $('intensity').textContent = load ? `${load.intensity} %` : '–';

  // Bei Fehlern bleibt die letzte gültige Grafik blass stehen.
  if (!errors.length && !needsFtp) profile = edit.segments(workout, ride);
  if (!workout.blocks.length || needsFtp) profile = [];
  $('profile').classList.toggle('stale', errors.length > 0);
  drawChart();
  onChange();
}

function drawChart() {
  $('chart').hidden = !profile.length; // zuerst einblenden, versteckt wäre die Breite 0
  const width = Math.floor($('profile').clientWidth);
  if (!profile.length || !width) {
    $('profile').replaceChildren();
    $('zones').replaceChildren();
    return;
  }
  const isHr = workout.target === 'HR';
  const base = isHr ? ride?.lthr : ride?.ftp;
  $('profile').replaceChildren(drawProfile(profile, {
    width,
    target: workout.target,
    reference: base && `${base} ${isHr ? 'bpm' : 'W'}`,
    onHover: showSegment,
    onSelect: (s) => {
      open = s.path;
      lastKey = null;
      render('toggle', s.path);
      showSegment(s);
    },
  }));
  $('hover').textContent = 'Tippe auf einen Abschnitt, um ihn zu bearbeiten.';
  $('zones').replaceChildren(...edit.zoneTimes(profile).map(({ zone, seconds }) => h('li', {},
    h('span', { class: `chip zone-${zone}` }), `Zone ${zone}: ${edit.formatDuration(seconds)}`)));
}

// Werte zum angetippten Balken: das Ziel gross und fett, der Rest klein daneben (wie im Workout-Cockpit).
function showSegment(s) {
  const target = edit.describeTarget({ type: 'step', low: s.low, high: s.high }, { ...workout, unit: '%' }, ride);
  const [, main, percent] = target.match(/^(.*?)(?: \((.*)\))?$/);
  $('hover').replaceChildren(
    h('strong', {}, main),
    h('span', {}, [edit.formatDuration(s.seconds), `Zone ${s.zone}`, percent, `ab ${s.start ? edit.formatDuration(s.start) : 'Start'}`].filter(Boolean).map((t) => t.replaceAll(' ', '\u00a0')).join(' · ')));
}

// --- Start ------------------------------------------------------------------

export function initBuilder(changed) {
  onChange = changed;
  localStorage.setItem(DRAFT, JSON.stringify(workout)); // Kennung merken, auch ohne Änderung
  $('name').addEventListener('input', (e) => change({ ...workout, name: e.target.value }, { key: 'name' }));
  for (const button of document.querySelectorAll('[data-add]')) button.addEventListener('click', () => add(button.dataset.add));
  for (const input of document.querySelectorAll('[name=steering]')) {
    input.addEventListener('change', () => {
      const target = input.value === 'HR' ? 'HR' : 'POWER';
      let next = edit.convertTarget(workout, target, ride?.ftp);
      if (target === 'POWER') next = edit.convertUnit(next, input.value, ride?.ftp);
      change(next, { note: target !== workout.target ? 'Die Ziele wurden grob umgerechnet. Bitte prüfe sie.' : '' });
    });
  }
  $('undo').addEventListener('click', () => {
    workout = undo.at(-1);
    undo = undo.slice(0, -1);
    lastKey = null;
    open = null;
    localStorage.setItem(DRAFT, JSON.stringify(workout));
    $('builder-note').textContent = '';
    render();
  });
  $('new').addEventListener('click', () => change({ uid: newUid(), name: 'Neues Training', target: workout.target, unit: workout.unit, blocks: [] }, {
    path: null, note: 'Leeres Training. Mit „Rückgängig“ holst du das vorherige zurück.',
  }));
  $('templates').addEventListener('toggle', () => { if ($('templates').open) renderTemplates(); });
  let width = 0;
  new ResizeObserver(([entry]) => {
    const now = Math.floor(entry.contentRect.width);
    if (now !== width) { width = now; drawChart(); }
  }).observe($('chart').parentElement);
  render();
}

// --- Zusatz für das Cockpit -------------------------------------------------

// Öffnet ein Training ohne Verlauf: „Rückgängig“ führt nie vor das geöffnete Training zurück.
export function startWith(next) {
  $('templates').open = false;
  change({ ...structuredClone(next), uid: newUid() }, { path: null });
  undo = [];
  refresh();
}
