// Damit die App auch ohne Internet startet. Mit Internet kommt immer die neueste Fassung,
// ohne Internet die zuletzt geladene.
const CACHE = 'cockpit'; // eigener Name, der Workout-Planer liegt unter derselben Hauptadresse
const FILES = [
  './', 'manifest.webmanifest', 'css/main.css', 'css/style.css', 'css/glass.css', 'css/editor.css', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/manrope.woff2', 'images/berge-dunkel.jpg', 'images/berge-hell.jpg',
  'js/app.js', 'js/bluetooth.js', 'js/builder.js', 'js/editor-ui.js', 'js/own.js', 'js/db.js', 'js/dom.js', 'js/edit.js', 'js/fit.js', 'js/ftms.js', 'js/ftp.js', 'js/ftp-ui.js', 'js/guide.js', 'js/heart.js', 'js/install.js', 'js/shell.js', 'js/stats.js', 'js/stats-ui.js',
  'js/intervals.js', 'js/login.js', 'js/model.js', 'js/profile.js', 'js/profiles.js', 'js/profiles-ui.js', 'js/record.js', 'js/ride.js', 'js/rides-ui.js', 'js/store.js', 'js/templates.js',
  'js/theme.js', 'js/ticker.js', 'js/timing.js', 'js/trainer.js', 'js/version.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event; // gespeichert wird ohne den Teil nach „?“, dort kann ein Anmeldecode stehen
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request.url, { cache: 'no-cache' });
      if (response.ok) event.waitUntil(cache.put(request.url.split('?')[0], response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request.url, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
