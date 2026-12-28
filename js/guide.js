// Anleitung „So funktioniert’s“: erscheint beim ersten Öffnen auf diesem Gerät, danach auf Wunsch.
const SEEN = 'cockpit-guide-seen';
const dialog = document.getElementById('guide');

const open = () => {
  for (const part of dialog.querySelectorAll('details')) part.open = false;
  dialog.showModal();
  dialog.scrollTop = 0;
};
for (const id of ['guide-open', 'people-guide']) document.getElementById(id).addEventListener('click', open);
document.getElementById('guide-close').addEventListener('click', () => dialog.close());

// next: was danach kommt, zum Beispiel die Frage „Wer fährt?“
export function guideAtStart(next) {
  if (localStorage.getItem(SEEN)) return next();
  dialog.addEventListener('close', () => { localStorage.setItem(SEEN, 'ja'); next(); }, { once: true });
  return open();
}
