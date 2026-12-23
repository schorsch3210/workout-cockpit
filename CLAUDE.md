# Workout-Cockpit

Web-App, um Radtrainings direkt auf dem Smarttrainer zu fahren (Bluetooth, ohne Radcomputer).
Schwesterprojekt vom Workout-Planer (Nachbarordner `APP_Intervals.icu_Training`). Der Planer bleibt
unberührt. Schritte und Entscheidungen: `PLAN.md`.

## Zusammenarbeit

- Der Nutzer ist Anfänger: auf Deutsch antworten, einfach erklären. Oberfläche auf Deutsch (Schweizer „ss“).
- Nach jedem funktionierenden Schritt testen und committen, Nachrichten auf Deutsch.
- Vor dem Veröffentlichen fragen. Keine Schlüssel oder persönlichen Daten einchecken.

## Technik

- Reines HTML, CSS, JavaScript (ES-Module). Kein Framework, kein Build-Schritt, kein Server.
- `js/ftms.js` (Bluetooth-Daten umrechnen, rein), `js/trainer.js` (Verbindung und Befehle), `js/heart.js` (Pulsgurt, nur Anzeige),
  `js/timing.js` (Warten), `js/ride.js` (Ablauf des Trainings, rein), `js/ticker.js` (Taktgeber),
  `js/store.js` (FTP, Trainingsauswahl), `js/app.js` (Oberfläche),
  `js/record.js` (Aufzeichnung, rein), `js/db.js` (Speicher im Browser), `js/fit.js` (FIT-Datei, rein), `js/intervals.js` (Senden an Intervals.icu),
  `js/rides-ui.js` (Liste, Zusammenfassung, Export), `js/theme.js` (dunkel als Standard, hell).
- Der Intervals.icu-Schlüssel liegt nur im `localStorage`, nie in Code, Commits, Protokoll oder Adressen.
- `js/model.js`, `edit.js`, `templates.js`, `profile.js` und `dom.js` stammen unverändert aus dem Workout-Planer,
  damit beide dieselben Trainings verstehen. Dort zuerst ändern, dann kopieren.
- `tests/fake.js` stellt Trainer und Pulsgurt nach. Web Bluetooth braucht `localhost` oder https sowie Chrome oder Edge, auf iPhone geht es nicht.
- Als App installierbar: `manifest.webmanifest`, `js/install.js` (Knopf), `sw.js` (Start ohne Internet; neue Dateien dort in `FILES` eintragen, ein Test prüft das).
  Planer und Cockpit liegen online unter derselben Hauptadresse. Deshalb brauchen `id` im Manifest, der Zwischenspeicher
  und Einträge im Browser eigene Namen (`/workout-cockpit/`, `cockpit`, `cockpit-…`).
- Vorgaben nur in Watt (ERG-Modus). Puls ist höchstens eine Anzeige.
- Beim Fahren muss die App offen und sichtbar sein, darauf in der App hinweisen.

## Befehle

- Starten: `start.bat` oder `node scripts/server.mjs`, dann http://localhost:5174
- Tests: `node --test`
- Veröffentlichen: nach Rückfrage `git push`, GitHub Pages stellt `main` online: https://schorsch3210.github.io/workout-cockpit/
