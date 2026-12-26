// Verhalten als Handy-App wie im Workout-Planer: untere Leiste mit Bereichen, Installation, Start ohne Internet.
import { isIos } from './bluetooth.js';

const buttons = [...document.querySelectorAll('#tabs button')];
const positions = {}; // jeder Bereich merkt sich, wie weit gescrollt war

let onShow = () => {};

export function showTab(name) {
  const before = document.body.dataset.tab;
  positions[before] = window.scrollY;
  document.body.dataset.tab = name;
  for (const b of buttons) {
    if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  onShow(name);
  window.scrollTo(0, before === name ? 0 : positions[name] ?? 0);
}

export function initShell(options) {
  ({ onShow } = options);
  for (const b of buttons) b.addEventListener('click', () => showTab(b.dataset.tab));

  // Der Knopf fehlt nur in der installierten App und in Browsern, mit denen das Cockpit nicht fahren kann.
  const install = document.getElementById('install');
  const hint = document.getElementById('install-hint');
  install.hidden = !navigator.bluetooth || isIos() || matchMedia('(display-mode: standalone)').matches;
  install.addEventListener('click', async () => {
    const offer = window.installOffer; // siehe install.js, gilt nur einmal
    window.installOffer = null;
    hint.textContent = '';
    if (offer) await offer.prompt();
    else hint.textContent = 'Der Browser bietet die Installation gerade nicht an. Vielleicht ist das Cockpit schon installiert. Sonst öffne das Menü des Browsers (drei Punkte oben rechts) und suche dort „installieren“.';
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; hint.textContent = ''; });

  navigator.serviceWorker?.register('sw.js').catch(() => {}); // Ohne geht alles, nur nicht offline.
}
