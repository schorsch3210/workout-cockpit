// Fahrerprofile auf diesem Gerät: Jede Person hat eigenen FTP, eigene Fahrten und, wenn gewünscht, ihr eigenes Intervals.icu.
// Profil 1 benutzt die Einträge ohne Zusatz. So bleibt erhalten, was vor den Profilen gespeichert wurde.
const LIST = 'cockpit-profiles';
const CURRENT = 'cockpit-profile';
const MAX_NAME = 20;

export function listProfiles() {
  const saved = JSON.parse(localStorage.getItem(LIST) ?? 'null');
  return saved?.length ? saved : [{ id: 1, name: 'Profil 1' }];
}
const store = (list) => localStorage.setItem(LIST, JSON.stringify(list));

// Gilt nur für dieses Fenster. Ein zweites offenes Fenster kann ein anderes Profil benutzen.
let current = null;
export function activeProfile() {
  const list = listProfiles();
  current ??= Number(localStorage.getItem(CURRENT));
  return list.find((p) => p.id === current) ?? list[0];
}
export function setActive(id) {
  current = id;
  localStorage.setItem(CURRENT, String(id));
}

export const keyFor = (name, id = activeProfile().id) => (id === 1 ? name : `${name}-${id}`);
export const ownerOf = (ride) => ride.profile ?? 1;

// Prüft einen Namen. except: Profil, das gerade umbenannt wird
export function cleanName(text, except = null) {
  const name = text.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Bitte einen Namen eingeben.');
  if (name.length > MAX_NAME) throw new Error(`Der Name darf höchstens ${MAX_NAME} Zeichen haben.`);
  if (listProfiles().some((p) => p.id !== except && p.name.toLowerCase() === name.toLowerCase())) throw new Error(`„${name}“ gibt es schon.`);
  return name;
}
export function addProfile(text) {
  const name = cleanName(text);
  const list = listProfiles();
  const id = Math.max(...list.map((p) => p.id)) + 1;
  store([...list, { id, name }]);
  return id;
}
export function renameProfile(id, text) {
  const name = cleanName(text, id);
  store(listProfiles().map((p) => (p.id === id ? { ...p, name } : p)));
}
export function removeProfile(id) {
  const list = listProfiles();
  if (list.length < 2) throw new Error('Das letzte Profil lässt sich nicht löschen.');
  store(list.filter((p) => p.id !== id));
  if (activeProfile().id !== current) setActive(listProfiles()[0].id);
}
