// Speicher für Fahrten im Browser (IndexedDB). Übersicht und Messpunkte getrennt, damit jedes Speichern klein bleibt.
let opening = null;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('cockpit', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('rides', { keyPath: 'id' });
      request.result.createObjectStore('points', { keyPath: ['ride', 'from'] });
    };
    request.onsuccess = () => {
      request.result.onclose = () => { opening = null; };
      resolve(request.result);
    };
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

async function use(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['rides', 'points'], mode, { durability: 'strict' });
    const request = action(tx.objectStore('rides'), tx.objectStore('points'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const pointsOf = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);

export const writeRide = (ride, from, points) => use('readwrite', (rides, all) => {
  rides.put(ride);
  if (points.length) all.put({ ride: ride.id, from, points });
});
export const updateRide = (ride) => use('readwrite', (rides) => { rides.put(ride); });
export const getRide = (id) => use('readonly', (rides) => rides.get(id));
export const listRides = async () => (await use('readonly', (rides) => rides.getAll())).reverse(); // neueste zuerst
export const readPoints = async (id) => (await use('readonly', (_, all) => all.getAll(pointsOf(id)))).flatMap((part) => part.points);
export const deleteRide = (id) => use('readwrite', (rides, all) => { rides.delete(id); all.delete(pointsOf(id)); });
