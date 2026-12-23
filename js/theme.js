// Design (Glas oder Klassisch) und Ansicht (automatisch, hell, dunkel).
// Wie im Workout-Planer, aber mit eigenen Einträgen im Browser, da beide unter derselben Hauptadresse liegen.
// Wird vor dem Anzeigen der Seite geladen, damit nichts aufblitzt.
(() => {
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const OPTIONS = { design: ['glass', 'classic'], theme: ['dark', 'auto', 'light'] }; // jeweils zuerst der Standard
  const BAR = { glass: { light: '#b4cde4', dark: '#262c3b' }, classic: { light: '#f4f4fa', dark: '#141018' } };

  // Hält fest, was gerade wirklich zu sehen ist, und passt die Statusleiste am Handy an.
  function update() {
    const { theme, design } = root.dataset;
    const dark = theme === 'dark' || (theme === 'auto' && system.matches);
    root.dataset.mode = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = BAR[design][root.dataset.mode];
    document.getElementById('mode-toggle')?.setAttribute('aria-label', dark ? 'Zur hellen Ansicht wechseln' : 'Zur dunklen Ansicht wechseln');
    for (const input of document.querySelectorAll('input[name=design], input[name=theme]')) {
      input.checked = root.dataset[input.name] === input.value;
    }
  }

  function choose(name, value) {
    root.dataset[name] = value;
    localStorage.setItem(`cockpit-${name}`, value);
    update();
  }

  for (const [name, values] of Object.entries(OPTIONS)) {
    const saved = localStorage.getItem(`cockpit-${name}`);
    root.dataset[name] = values.includes(saved) ? saved : values[0];
  }
  update();
  system.addEventListener('change', update);

  document.addEventListener('DOMContentLoaded', () => {
    update();
    document.getElementById('mode-toggle').addEventListener('click', () => choose('theme', root.dataset.mode === 'dark' ? 'light' : 'dark'));
    for (const input of document.querySelectorAll('input[name=design], input[name=theme]')) {
      input.addEventListener('change', () => choose(input.name, input.value));
    }
  });
})();
