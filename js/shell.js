// Verhalten als Handy-App wie im Workout-Planer: untere Leiste mit Bereichen, Installation, Start ohne Internet.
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

  // Chrome und Edge melden, wenn die App installiert werden kann.
  const install = document.getElementById('install');
  let prompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    install.hidden = false;
  });
  install.addEventListener('click', () => {
    prompt?.prompt();
    prompt = null;
    install.hidden = true;
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; });

  navigator.serviceWorker?.register('sw.js').catch(() => {}); // Ohne geht alles, nur nicht offline.
}
