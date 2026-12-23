// Als App installieren und ohne Internet starten.
export function initInstall(button) {
  // Chrome und Edge melden, wenn die App installiert werden kann.
  let prompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    button.hidden = false;
  });
  button.addEventListener('click', () => {
    prompt?.prompt();
    prompt = null;
    button.hidden = true;
  });
  window.addEventListener('appinstalled', () => { button.hidden = true; });

  navigator.serviceWorker?.register('sw.js').catch(() => {}); // Ohne geht alles, nur nicht offline.
}
