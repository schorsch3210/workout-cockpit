// „Training bearbeiten“: Der Editor selbst (builder.js) stammt aus dem Workout-Planer.
// Hier steht, was im Cockpit anders ist: öffnen, auf dem Gerät speichern, zurück zur Auswahl.
import { getWorkout, initBuilder, loadWorkout, setLibraryId, setRide, startWith } from './builder.js';
import { h } from './dom.js';
import { formatDuration } from './edit.js';
import { estimateLoad, totalSeconds } from './model.js';
import { listOwn, removeOwn, renameOwn, saveOwn } from './own.js';

const $ = (id) => document.getElementById(id);

// Fragt nach und löscht ein eigenes Training. Gibt zurück, ob es gelöscht wurde.
export function confirmDelete({ id, name }) {
  if (!confirm(`„${name}“ endgültig aus „Eigene Trainings“ löschen? Gefahrene Fahrten bleiben erhalten.`)) return false;
  removeOwn(id);
  return true;
}

// onDone(id, text): zurück zur Auswahl. id gehört zum gespeicherten Training, ohne Speichern fehlt sie.
export function initEditor({ onDone, onList }) {
  let ftp = null;
  let before = '';
  let openedId; // das eigene Training, mit dem der Editor geöffnet wurde
  let active = false;
  const content = ({ name, unit, blocks }) => JSON.stringify({ name, unit, blocks });
  const changed = () => active && content(getWorkout()) !== before;
  const linked = () => listOwn().find((w) => w.id === getWorkout().libraryId);

  function say(id, text, kind = '') {
    $(id).textContent = text;
    $(id).className = `message ${kind}`;
  }

  function update() {
    const entry = linked();
    $('library-update').hidden = !entry;
    $('library-create').textContent = entry ? 'Als neues Training speichern' : 'In „Eigene Trainings“ speichern';
    $('library-linked').textContent = entry ? `Gehört zu „${entry.name}“ in „Eigene Trainings“. Für eine zweite Fassung ändere oben den Namen.` : '';
  }

  function renderList() {
    const list = listOwn();
    $('own-note').textContent = list.length ? '' : 'Noch keine. Baue ein Training und speichere es unter den Blöcken.';
    $('own-list').replaceChildren(...list.map(row));
  }

  function row(w) {
    const load = estimateLoad(w, ftp);
    const details = [formatDuration(totalSeconds(w)), load && `${load.tss} TSS`].filter(Boolean).join(' · ');
    const item = h('li', {},
      h('button', { type: 'button', class: 'small variant', onclick: () => pick(w) }, h('strong', {}, w.name), h('span', {}, details)),
      h('button', { type: 'button', class: 'small', 'aria-label': `„${w.name}“ umbenennen`, onclick: () => item.replaceWith(renameRow(w)) }, 'Umbenennen'),
      h('button', { type: 'button', class: 'small', 'aria-label': `„${w.name}“ löschen`, onclick: () => remove(w) }, 'Löschen'));
    return item;
  }

  // Zeile mit Eingabefeld wie im Planer. Eingabetaste speichert, Escape bricht ab.
  function renameRow(w) {
    const input = h('input', { type: 'text', value: w.name, maxlength: 80, autocomplete: 'off', 'aria-label': 'Neuer Name' });
    const cancel = () => {
      say('own-message', '');
      const item = row(w);
      form.parentElement.replaceWith(item);
      item.querySelector('[aria-label$="umbenennen"]').focus();
    };
    const form = h('form', {
      class: 'rename',
      onsubmit: (e) => { e.preventDefault(); rename(w, input.value); },
      onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } },
    }, input, h('button', { type: 'submit', class: 'small' }, 'Speichern'), h('button', { type: 'button', class: 'small', onclick: cancel }, 'Abbrechen'));
    queueMicrotask(() => { input.focus(); input.select(); });
    return h('li', { class: 'renaming' }, form);
  }

  function rename({ id, name: old }, value) {
    const name = value.trim();
    if (name === old) { say('own-message', ''); renderList(); return; }
    try {
      renameOwn(id, name);
    } catch (e) {
      say('own-message', e.message, 'bad');
      return;
    }
    // Der neue Name ist gespeichert und zählt deshalb nicht als offene Änderung.
    const start = JSON.parse(before);
    if (openedId === id && start.name === old) before = content({ ...start, name });
    // Ist das Training gerade offen, bekommt es denselben Namen. Einen selbst geänderten Namen lassen wir stehen.
    const opened = getWorkout();
    if (opened.libraryId === id && opened.name.trim() === old) {
      $('name').value = name;
      $('name').dispatchEvent(new Event('input', { bubbles: true }));
    }
    say('own-message', `„${old}“ heißt jetzt „${name}“.`, 'good');
    renderList();
    update();
    onList();
  }

  function pick({ id, ...workout }) {
    $('templates').open = false;
    say('library-message', '');
    loadWorkout({ ...workout, uid: crypto.randomUUID(), libraryId: id }, `„${workout.name}“ geladen. Mit „Rückgängig“ holst du das vorherige Training zurück.`);
    $('templates').querySelector('summary').focus();
  }

  function remove(w) {
    try {
      if (!confirmDelete(w)) return;
      say('own-message', `„${w.name}“ gelöscht.`, 'good');
    } catch (e) {
      say('own-message', e.message, 'bad');
    }
    renderList();
    update();
    onList();
  }

  function save(asNew) {
    try {
      const workout = getWorkout();
      const existing = asNew ? null : linked();
      const id = saveOwn(workout, existing?.id);
      setLibraryId(workout.uid, id);
      close(id, `„${workout.name.trim()}“ ${existing ? 'geändert' : 'gespeichert'}. Du findest es in der Liste unter „Eigene Trainings“.`);
    } catch (e) {
      say('library-message', e.message, 'bad');
    }
  }
  function close(id, text) {
    active = false;
    onDone(id, text);
  }

  $('library-update').addEventListener('click', () => save(false));
  $('library-create').addEventListener('click', () => save(true));
  $('edit-back').addEventListener('click', () => {
    if (!changed() || confirm('Zurück, ohne zu speichern? Deine Änderungen gehen verloren.')) close();
  });
  initBuilder(update);

  return {
    changed,
    // Vorlagen werden als Kopie geöffnet, eigene Trainings lassen sich direkt ändern.
    open({ id, ...workout }, riderFtp) {
      ftp = riderFtp;
      openedId = id;
      say('library-message', '');
      say('own-message', '');
      setRide(ftp ? { ftp } : null);
      startWith({ ...workout, ...(id && { libraryId: id }) });
      renderList();
      before = content(getWorkout());
      active = true;
    },
  };
}
