// Versionen vom Cockpit, neueste zuerst. Steht in der App unter „Mehr“ und am Anfang vom Protokoll.
// Bis 1.0 mit 0.9.1, 0.9.2 und so weiter. Danach neue Funktion: zweite Stelle erhöhen (1.1). Kleine Korrektur: dritte Stelle (1.0.1). Auch in package.json ändern.
export const VERSIONS = [
  { version: '0.9.4', date: '28.12.2026', news: ['Abstand zwischen den Knöpfen bei „Wer fährt?“ korrigiert'] },
  {
    version: '0.9.3',
    date: '28.12.2026',
    news: ['Fertige Trainings angepasst: „Grundlage“ mit 65 % statt 70 % vom FTP, dazu Einfahren und Ausfahren mit neuen Werten'],
  },
  {
    version: '0.9.2',
    date: '28.12.2026',
    news: [
      'Verlauf mit Skalen für Watt und Puls. Berühre die Grafik, um die Werte zu sehen',
      'Der Stufentest heißt jetzt „Rampentest (FTP-Test)“. Das Ergebnis steht auch später bei der Fahrt und lässt sich dort übernehmen',
      'Eigene Trainings lassen sich direkt bei der Auswahl löschen',
      'Anleitung „So funktioniert’s“',
    ],
  },
  { version: '0.9.1', date: '27.12.2026', news: ['Texte in österreichischer Schreibweise mit „ß“'] },
  {
    version: '0.9',
    date: '27.12.2026',
    news: [
      'Auswertung mit Ø und max., Strecke, Tempo, Energie und Verlauf',
      'Mehr Werte für Fortgeschrittene: TSS, IF, NP, VI und Zeit in den Zonen',
      'Fahren am iPhone und iPad mit dem Browser „Bluefy“ (noch in Erprobung)',
      'Versionsanzeige und „Was ist neu?“',
    ],
  },
];
export const { version: VERSION, date: VERSION_DATE } = VERSIONS[0];
