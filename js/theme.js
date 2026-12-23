// Ansicht: dunkel (Standard), hell oder wie das Gerät. Wird vor der Seite geladen, damit nichts aufblitzt.
(() => {
  const KEY = 'cockpit-theme';
  const VALUES = ['dark', 'light', 'auto'];
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const saved = localStorage.getItem(KEY);
  let theme = VALUES.includes(saved) ? saved : 'dark';

  function update() {
    root.dataset.mode = theme === 'auto' ? (system.matches ? 'dark' : 'light') : theme;
    document.querySelector('meta[name=theme-color]').content = root.dataset.mode === 'dark' ? '#141a26' : '#cfdeec';
  }
  update();
  system.addEventListener('change', update);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('theme');
    select.value = theme;
    select.addEventListener('change', () => {
      theme = select.value;
      localStorage.setItem(KEY, theme);
      update();
    });
  });
})();
