// Oberfläche für Fahrerprofile: „Wer fährt?“, anlegen, umbenennen, löschen.
import { deleteRide, listRides } from './db.js';
import { h } from './dom.js';
import { forgetOwn } from './own.js';
import { removeAccess } from './intervals.js';
import { activeProfile, addProfile, listProfiles, ownerOf, removeProfile, renameProfile, setActive } from './profiles.js';
import { forgetFtp, forgetMore } from './store.js';

const $ = (id) => document.getElementById(id);
const CHOSEN = 'cockpit-chosen'; // nach dem Neuladen im selben Fenster nicht noch einmal fragen

export function initProfiles({ onSwitch, log }) {
  let deleteAsked = 0;

  function say(id, text, kind = '') {
    $(id).textContent = text;
    $(id).className = `message ${kind}`;
  }
  function show() {
    const { id, name } = activeProfile();
    const list = listProfiles();
    $('who-name').textContent = name;
    $('who').setAttribute('aria-label', `Fahrerprofil ${name}, wechseln`);
    $('profile-name').value = name;
    $('profile-delete').hidden = list.length < 2;
    $('profile-delete').textContent = 'Profil löschen';
    deleteAsked = 0;
    $('people').replaceChildren(...list.map((p) => h('li', {}, h('button', {
      type: 'button', class: p.id === id ? '' : 'secondary', 'aria-current': p.id === id && 'true', onclick: () => choose(p.id),
    }, p.name))));
  }
  function choose(id) {
    sessionStorage.setItem(CHOSEN, 'ja');
    const changed = id !== activeProfile().id;
    setActive(id);
    $('people-dialog').close();
    if (!changed) return;
    say('profile-message', '');
    show();
    onSwitch();
  }
  function ask() {
    $('person').value = '';
    say('person-message', '');
    show();
    $('people-dialog').showModal();
  }

  $('who').addEventListener('click', ask);
  $('people-close').addEventListener('click', () => $('people-dialog').close());
  $('person-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      choose(addProfile($('person').value));
    } catch (error) {
      say('person-message', error.message, 'bad');
    }
  });
  $('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      renameProfile(activeProfile().id, $('profile-name').value);
      say('profile-message', 'Gespeichert.', 'good');
      show();
      onSwitch();
    } catch (error) {
      say('profile-message', error.message, 'bad');
    }
  });
  $('profile-delete').addEventListener('click', async () => {
    const { id, name } = activeProfile();
    try {
      const own = (await listRides()).filter((r) => ownerOf(r) === id);
      if (Date.now() - deleteAsked > 6000) {
        deleteAsked = Date.now();
        $('profile-delete').textContent = 'Wirklich löschen?';
        say('profile-message', `„${name}“ und ${own.length === 1 ? '1 Fahrt' : `${own.length} Fahrten`} sowie die eigenen Trainings auf diesem Gerät werden endgültig gelöscht. Tippe zum Bestätigen noch einmal.`, 'bad');
        return;
      }
      for (const ride of own) await deleteRide(ride.id);
      removeAccess(id);
      forgetFtp(id);
      forgetMore(id);
      forgetOwn(id);
      removeProfile(id);
      say('profile-message', `„${name}“ ist gelöscht.`, 'good');
      show();
      onSwitch();
      if (listProfiles().length > 1) ask();
    } catch (e) {
      log(`Profil löschen: ${e.message}`);
      say('profile-message', e.message, 'bad');
    }
  });

  show();
  return {
    // Beim Öffnen fragen, wenn sich mehrere Personen das Gerät teilen.
    askAtStart() { if (listProfiles().length > 1 && !sessionStorage.getItem(CHOSEN)) ask(); },
  };
}
