# Plan: Workout-Cockpit

Stand: 23.12.2026. Ziel: öffnen, Training wählen, losfahren. Ohne Radcomputer, auf Wunsch ohne Konto.

## Schritte

- [x] **1. Testseite:** Kickr verbinden, Watt und Trittfrequenz anzeigen, Watt vorgeben.
  Gebaut und mit nachgestelltem Trainer geprüft. Dazu freiwillig ein Pulsgurt als Anzeige.
  Test am 23.12.2026 mit dem echten Kickr Core (1. Generation, Edge oder Chrome, Windows): Werte und Watt-Vorgabe klappen.
  Offen: Der Polar H10 verbindet sich, sendet aber nichts und trennt nach 19 bis 20 s. Wahrscheinlich der sichere
  Modus neuer Polar-Firmware (ab 4.1.10). Lösung laut Berichten: Firmware 4.3.2, dann in Polar Flow ausschalten.
- [ ] **2. Trainingsansicht:** Start, Pause, aktueller Block, Restzeit, Soll- und Ist-Watt, nächster Block.
  Gebaut und mit nachgestelltem Trainer geprüft. Zuerst „Kurztest 5 min“ am echten Kickr fahren. Dabei prüfen:
  Bleibt die Zeit stehen, wenn man nicht tritt? Lässt sich danach leicht wieder antreten? Passt das Tempo der Wechsel?
  Regeln: Die Zeit läuft nur beim Treten. Steht sie, gibt die App 50 W vor. Rampen steigen fliessend.
- [ ] **3. Aufzeichnung:** Fahrt auf dem Gerät speichern, auch nach einem Abbruch.
- [ ] **4. Export (freiwillig):** Datei für Strava, Garmin Connect oder Intervals.icu.
- [ ] **Später: Pulsgurt.** Polar H10 mit Firmware 4.3.2 und ausgeschaltetem sicheren Modus noch einmal testen.
- [ ] **5. Trainings aus dem Workout-Planer übernehmen.**

Schritt 2 erst beginnen, wenn die Testseite am echten Kickr zuverlässig läuft.

## Entscheidungen

- Eigenes Projekt, der Workout-Planer bleibt unberührt. Später eventuell zusammenführen.
- Intervals.icu ist freiwillig. FTP und Pulswerte lassen sich in der App eintragen.
- Nur Watt-Trainings. Dazu eventuell der ungefähre Pulsbereich als Orientierung, nicht bei kurzen Blöcken.
- Hinweis in der App: während der Fahrt offen lassen.
- Echte App für Android oder iPhone erst später, falls genug Interesse da ist.
