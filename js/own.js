// „Eigene Trainings“: liegen auf diesem Gerät, jedes Fahrerprofil hat seine eigene Liste.
import { validate } from './model.js';
import { keyFor } from './profiles.js';

const KEY = 'cockpit-workouts';
const key = (name = '') => name.trim().toLocaleLowerCase('de');

export function listOwn(profile) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(KEY, profile)) ?? '[]').filter((w) => !validate(w).length);
  } catch {
    return [];
  }
}
function store(list) {
  list.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  localStorage.setItem(keyFor(KEY), JSON.stringify(list));
}

// Ändert den Eintrag mit dieser Kennung oder legt einen neuen an. Gibt die Kennung zurück.
export function saveOwn(workout, id) {
  const { name, target, unit, blocks } = structuredClone(workout);
  const errors = validate({ name, target, unit, blocks });
  if (errors.length) throw new Error(errors.join(' '));
  const list = listOwn();
  const existing = list.find((w) => w.id === id);
  if (list.some((w) => w !== existing && key(w.name) === key(name))) throw new Error(`„${name.trim()}“ gibt es in „Eigene Trainings“ schon. Bitte ändere oben den Namen.`);
  const entry = { id: existing?.id ?? crypto.randomUUID(), name: name.trim(), target, unit, blocks };
  store([...list.filter((w) => w !== existing), entry]);
  return entry.id;
}
// Ändert nur den Namen.
export function renameOwn(id, value) {
  const name = value.trim();
  if (!name) throw new Error('Bitte einen Namen eingeben.');
  const list = listOwn();
  if (!list.some((w) => w.id === id)) throw new Error('Das Training gibt es nicht mehr.');
  if (list.some((w) => w.id !== id && key(w.name) === key(name))) throw new Error(`„${name}“ gibt es in „Eigene Trainings“ schon. Bitte nimm einen anderen Namen.`);
  store(list.map((w) => (w.id === id ? { ...w, name } : w)));
}
export const removeOwn = (id) => store(listOwn().filter((w) => w.id !== id));
export const forgetOwn = (profile) => localStorage.removeItem(keyFor(KEY, profile));
