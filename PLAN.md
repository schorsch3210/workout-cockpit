# Plan: Workout-Cockpit

Stand: 23.12.2026. Ziel: öffnen, Training wählen, losfahren. Ohne Radcomputer, auf Wunsch ohne Konto.

## Schritte

- [x] **1. Testseite:** Kickr verbinden, Watt und Trittfrequenz anzeigen, Watt vorgeben.
  Gebaut und mit nachgestelltem Trainer geprüft. Dazu freiwillig ein Pulsgurt als Anzeige.
  Test am 23.12.2026 mit dem echten Kickr Core (1. Generation, Edge oder Chrome, Windows): Werte und Watt-Vorgabe klappen.
  Offen: Der Polar H10 verbindet sich, sendet aber nichts und trennt nach 19 bis 20 s. Wahrscheinlich der sichere
  Modus neuer Polar-Firmware (ab 4.1.10). Lösung laut Berichten: Firmware 4.3.2, dann in Polar Flow ausschalten.
- [x] **2. Trainingsansicht:** Start, Pause, aktueller Block, Restzeit, Soll- und Ist-Watt, nächster Block.
  Am echten Kickr Core getestet, laut Nutzer „super“ (23.12.2026).
  Regeln: Die Zeit läuft nur beim Treten. Steht sie, gibt die App 50 W vor. Rampen steigen fließend.
- [x] **3. Aufzeichnung:** Fahrt auf dem Gerät speichern, auch nach einem Abbruch. Zusammenfassung und Liste „Meine Fahrten“.
  Am echten Kickr getestet, auch am Android-Handy (zwei Fahrten, laut Nutzer „super funktioniert“, gemeldet am 26.12.2026).
  Regeln: Ein Messpunkt pro gefahrener Sekunde, gespeichert alle 5 s. Pausen zählen nicht, Rollen zählt als 0 W.
- [x] **Auswertung:** Ø und max. für Watt, Puls, Trittfrequenz und Tempo, Strecke, Energie, Verlauf. Für Fortgeschrittene zum Ausklappen
  TSS, IF, NP, VI und Zeit in den Zonen (Wunsch des Nutzers, 27.12.2026). Alles aus den Messpunkten berechnet, gilt also auch für alte
  Fahrten. Tempo und Strecke erst ab dem 27.12.2026, es sind Richtwerte vom Trainer. Sie stehen auch in der FIT-Datei.
- [x] **Anleitung „So funktioniert’s“:** beim ersten Öffnen, danach unter „Mehr“ und bei „Wer fährt?“ (28.12.2026).
- [x] **4. Export (freiwillig):** Senden an Intervals.icu und FIT-Datei für Garmin Connect, Strava und andere.
  FIT-Datei mit dem Garmin-SDK geprüft, echtes Senden an Intervals.icu klappt (26.12.2026).
  Kein direktes Senden an Garmin (Zugang nur für Firmen), Wahoo oder Suunto (bräuchte Anmeldung über einen eigenen Server oder Partnerzugang).
- [ ] **Später:** abgebrochenes Training an derselben Stelle fortsetzen.
- [ ] **Später: App bei Intervals.icu registrieren** (https://intervals.icu/oauth/apply), als „public client“ mit der Rücksprungadresse
  https://schorsch3210.github.io/workout-cockpit/ . Dann Client-ID eintragen und die Anmeldung echt testen.
- [ ] **iPhone und iPad:** Dort fehlt Web Bluetooth, deshalb mit dem kostenlosen Browser „Bluefy“ (mindestens iOS 17.5).
  Angepasst und mit nachgestelltem Bluefy geprüft (26.12.2026), Test am echten iPhone steht aus. Genügt es nicht: echte App.
- [x] **FTP unbekannt:** Startwert aus Gewicht und Trainingsstand (1,5 / 2 / 2,5 W pro kg), Frage nach Fahrten ab 10 min
  (höchstens 15 % Änderung, nur mit Zustimmung) und Rampentest (bis 0.9.1 „Stufentest“, jede Minute 6 % mehr, FTP = 75 % der besten Minute).
  Am echten Kickr getestet (26.12.2026). Das Ergebnis bleibt bei der Fahrt gespeichert und lässt sich später übernehmen.
- [x] **Fahrerprofile:** Mehrere Personen teilen sich ein Gerät. Eigener FTP, eigene Fahrten, eigenes Intervals.icu (freiwillig).
  Frage „Wer fährt?“ beim Öffnen, Fahrten lassen sich umhängen. Profile ordnen nur, sie sind kein Zugriffsschutz.
- [x] **Pulsgurt:** Der Polar H10 funktioniert (26.12.2026).
- [x] **5. Eigene Trainings:** „Training bearbeiten“ mit dem Editor aus dem Planer, gespeichert auf dem Gerät je Fahrerprofil.
  Ersetzt „Trainings aus dem Planer übernehmen“: Wer einen Radcomputer hat, braucht das Cockpit nicht (Entscheidung des Nutzers).

Schritt 2 erst beginnen, wenn die Testseite am echten Kickr zuverlässig läuft.

## Entscheidungen

- Eigenes Projekt, der Workout-Planer bleibt unberührt. Später eventuell zusammenführen.
- Intervals.icu ist freiwillig. FTP und Pulswerte lassen sich in der App eintragen.
- Nur Watt-Trainings. Dazu eventuell der ungefähre Pulsbereich als Orientierung, nicht bei kurzen Blöcken.
- Design und Ansicht wie im Workout-Planer wählbar, Standard ist Glas und dunkel (Wunsch des Nutzers). Bereiche am Handy: Training, Fahrten, Mehr.
- Automatisches Senden an Intervals.icu ist wählbar und zuerst aus, weil ein Radcomputer dieselbe Fahrt aufzeichnen könnte.
- Intervals.icu „entweder oder“: Anmeldung (OAuth mit PKCE als „public client“, ohne eigenen Server) oder API-Schlüssel. Ohne Konto geht alles außer dem Senden.
  Der Anmeldeknopf ist gebaut, aber verborgen, bis `CLIENT_ID` in `js/login.js` eingetragen ist.
- Hinweis in der App: während der Fahrt offen lassen.
- Echte App für Android oder iPhone erst später, falls genug Interesse da ist.
