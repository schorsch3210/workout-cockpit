# Workout-Cockpit

Web-App, um Radtrainings direkt auf dem Smarttrainer zu fahren (Bluetooth, ohne Radcomputer).
Schwesterprojekt vom Workout-Planer (Nachbarordner `APP_Intervals.icu_Training`). Der Planer bleibt
unberührt. Schritte und Entscheidungen: `PLAN.md`.

## Zusammenarbeit

- Der Nutzer ist Anfänger: auf Deutsch antworten, einfach erklären. Oberfläche auf Deutsch, österreichische Schreibweise mit „ß“ (groß, heißt, gleichmäßig; aber dass, muss, lässt).
- Planer und Cockpit sollen gleich aussehen und sich gleich bedienen lassen (Wunsch des Nutzers): Wer eine App kennt, soll auch die andere
  bedienen können. Vor Änderungen an der Oberfläche nachsehen, wie der Planer es löst. Zwei Designs wie dort: „Klassisch“
  (`css/style.css`, Grundlage) und „Glas“ (`css/glass.css`, Ergänzungen). Beide in hell und dunkel prüfen.
- Nach jedem funktionierenden Schritt testen und committen, Nachrichten auf Deutsch.
- Vor dem Veröffentlichen fragen. Keine Schlüssel oder persönlichen Daten einchecken.

## Technik

- Reines HTML, CSS, JavaScript (ES-Module). Kein Framework, kein Build-Schritt, kein Server.
- `js/ftms.js` (Bluetooth-Daten umrechnen, rein), `js/trainer.js` (Verbindung und Befehle), `js/heart.js` (Pulsgurt, nur Anzeige),
  `js/timing.js` (Warten), `js/ride.js` (Ablauf des Trainings, rein), `js/ticker.js` (Taktgeber),
  `js/store.js` (FTP, Trainingsauswahl), `js/app.js` (Oberfläche),
  `js/record.js` (Aufzeichnung, rein), `js/db.js` (Speicher im Browser), `js/stats.js` (Kennzahlen, rein) und `js/stats-ui.js` (Auswertung einer Fahrt), `js/fit.js` (FIT-Datei, rein), `js/intervals.js` (Senden an Intervals.icu), `js/login.js` (Anmeldung dort),
  `js/profiles.js` und `js/profiles-ui.js` (Fahrerprofile; `js/profile.js` ist dagegen die Grafik), `js/rides-ui.js` (Liste, Zusammenfassung, Export), `js/ftp.js` (Schätzung, Anpassung, Rampentest, rein), `js/ftp-ui.js` (Oberfläche dazu), `js/guide.js` (Anleitung, Text in `index.html`; bei neuen Funktionen mitpflegen), `js/theme.js` (Design und Ansicht, Standard Glas und dunkel).
- Alles Persönliche hängt am Fahrerprofil: Einträge im Browser über `keyFor(…)`, Fahrten über `ownerOf(ride)`. Profil 1 benutzt die Namen ohne Zusatz.
- Der Zugang zu Intervals.icu (Anmeldung oder Schlüssel) liegt nur im `localStorage`, nie in Code, Commits, Protokoll oder Adressen.
- Aufteilung: Der Planer ist für Leute mit Radcomputer, das Cockpit für Leute ohne. Das Cockpit holt keine Trainings aus dem Planer.
- Ein Editor für beide Apps: `js/model.js`, `edit.js`, `templates.js`, `profile.js`, `builder.js` und `css/editor.css` kommen mit
  `node scripts/planer.mjs` aus dem Planer. Nie hier ändern, sondern im Planer (nur auf Wunsch des Nutzers), dann das Skript laufen lassen.
  Ein Test meldet, wenn der Planer neuer ist. Der Aufbau in `index.html` (`main.edit`) wird von Hand gleich gehalten, ohne Puls.
- `js/own.js` (Eigene Trainings auf dem Gerät, je Profil), `js/editor-ui.js` (Editor öffnen und speichern). `css/main.css` lädt alle Regeln in der richtigen Reihenfolge.
- `tests/fake.js` stellt Trainer und Pulsgurt nach. Web Bluetooth braucht `localhost` oder https sowie Chrome oder Edge. Auf iPhone und iPad geht es
  nur im Browser „Bluefy“, dessen Eigenheiten stehen in `js/bluetooth.js` und lassen sich mit `fakeTrainer({ bluefy: true })` nachstellen.
- Als App installierbar: `manifest.webmanifest`, `js/shell.js` (untere Leiste, Installieren-Knopf), `js/install.js` (merkt sich das Angebot des Browsers früh genug), `sw.js` (Start ohne Internet; neue Dateien dort in `FILES` eintragen, ein Test prüft das).
  Planer und Cockpit liegen online unter derselben Hauptadresse. Deshalb brauchen `id` im Manifest, der Zwischenspeicher
  und Einträge im Browser eigene Namen (`/workout-cockpit/`, `cockpit`, `cockpit-…`).
- Herkunft von Fotos und Schrift: `LIZENZEN.md`. Copyright der App (keine offene Lizenz, Wunsch des Nutzers): `COPYRIGHT.md`, wie im Planer.
- Vorgaben nur in Watt (ERG-Modus). Puls ist höchstens eine Anzeige.
- Beim Fahren muss die App offen und sichtbar sein, darauf in der App hinweisen.

## Version

- `js/version.js` enthält Nummer, Datum und „Was ist neu?“ (in der App unter „Mehr“). Vor jedem Veröffentlichen, das der Nutzer merkt:
  Nummer erhöhen und Neuerungen in einfachen Worten eintragen, auch in `package.json` (ein Test vergleicht beide). Bis 1.0 mit 0.9.1, 0.9.2 und so weiter,
  danach neue Funktion: 1.1, kleine Korrektur: 1.0.1.
- 1.0 wird es erst, wenn alles getestet ist und der Nutzer es sagt. Cockpit und Planer haben eigene Nummern.

## Befehle

- Starten: `start.bat` oder `node scripts/server.mjs`, dann http://localhost:5174
- Tests: `node --test`
- Veröffentlichen: nach Rückfrage `git push`, GitHub Pages stellt `main` online: https://schorsch3210.github.io/workout-cockpit/
