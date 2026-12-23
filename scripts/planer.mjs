// Übernimmt Editor und Trainingsformat aus dem Workout-Planer, damit es nur eine gepflegte Fassung gibt.
// Aufruf: node scripts/planer.mjs   Der Planer wird dabei nur gelesen.
// Neues am Editor immer zuerst im Planer einbauen, dann dieses Skript laufen lassen.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PLANER = new URL('../../APP_Intervals.icu_Training/', import.meta.url);
const HERE = new URL('../', import.meta.url);
export const planerExists = existsSync(new URL('js/builder.js', PLANER));
export const read = (file, base = HERE) => readFileSync(new URL(file, base), 'utf8').replaceAll('\r\n', '\n');
const planer = (file) => read(file, PLANER);

// Passt eine Stelle im Planer nicht mehr, bricht der Abgleich ab, statt etwas Falsches zu schreiben.
function replace(text, pairs) {
  for (const [from, to] of pairs) {
    if (text.split(from).length !== 2) throw new Error(`Im Planer nicht genau einmal gefunden: ${from}`);
    text = text.replace(from, () => to);
  }
  return text;
}

const NOTE = 'Erzeugt aus dem Workout-Planer mit scripts/planer.mjs. Nicht hier ändern, sondern im Planer.';

function builder() {
  return `// ${NOTE}\n${replace(planer('js/builder.js'), [
    // Beide Apps liegen online unter derselben Hauptadresse: Der Entwurf braucht einen eigenen Namen.
    ["const DRAFT = 'draft';", "const DRAFT = 'cockpit-draft';"],
    ["import { newUid } from './plan.js';\n", ''],
    ["import { START_WORKOUT } from './workout.js';\n", "\nconst newUid = () => crypto.randomUUID();\nconst START_WORKOUT = { name: '', target: 'POWER', unit: '%', blocks: [] };\n"],
  ])}
// --- Zusatz für das Cockpit -------------------------------------------------

// Öffnet ein Training ohne Verlauf: „Rückgängig“ führt nie vor das geöffnete Training zurück.
export function startWith(next) {
  $('templates').open = false;
  change({ ...structuredClone(next), uid: newUid() }, { path: null });
  undo = [];
  refresh();
}
`;
}

// Das Aussehen des Planers gilt nur innerhalb von „main.edit“. „revert“ hebt dort zuerst die Regeln des Cockpits auf.
// „:where(:scope)“: Das Kennzeichen für das Design steht ausserhalb von „main.edit“.
const editorCss = () => `/* ${NOTE} */
@scope (main.edit) {
:where(*:not(svg, svg *)) { all: revert; }
${planer('css/style.css')}
${planer('css/glass.css').replace(/@font-face .*\n/, '').replace(/\[data-design=glass\] (?!\{)/g, '[data-design=glass] :where(:scope) ')}
}
`;

export function outputs() {
  return {
    ...Object.fromEntries(['model', 'edit', 'templates', 'profile'].map((name) => [`js/${name}.js`, planer(`js/${name}.js`)])),
    'js/builder.js': builder(),
    'css/editor.css': editorCss(),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!planerExists) throw new Error('Der Ordner APP_Intervals.icu_Training fehlt neben diesem Projekt.');
  for (const [file, text] of Object.entries(outputs())) {
    const same = existsSync(new URL(file, HERE)) && read(file) === text;
    if (!same) writeFileSync(new URL(file, HERE), text);
    console.log(`${same ? 'unverändert' : 'aktualisiert'}  ${file}`);
  }
}
