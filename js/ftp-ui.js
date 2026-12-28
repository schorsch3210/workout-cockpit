// Oberfläche rund um den FTP: Schätzung vor der Fahrt, Vorschlag nach der Fahrt.
import { MIN_SECONDS, adjustFtp, estimateFtp, isEasyByDesign, validWeight } from './ftp.js';

const $ = (id) => document.getElementById(id);

export function initFtp({ getFtp, setFtp }) {
  let ask = null;      // Angaben zur Fahrt, solange die Frage offen ist
  let proposal = null;

  $('ftp-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const kg = Number($('weight').value.replace(',', '.'));
    const level = document.querySelector('input[name=level]:checked').value;
    if (!validWeight(kg)) {
      $('estimate').className = 'message bad';
      $('estimate').textContent = 'Bitte ein Gewicht zwischen 30 und 200 kg eingeben.';
      return;
    }
    const watts = estimateFtp(kg, level);
    setFtp(watts);
    $('estimate').className = 'message good';
    $('estimate').textContent = `Startwert ${watts} W ist eingetragen. Das ist eine grobe, vorsichtige Schätzung.`;
  });

  function show({ title, text, watts = null, choices = false }) {
    $('ftp-title').textContent = title;
    $('ftp-text').textContent = text;
    $('feel').hidden = !choices;
    proposal = watts;
    $('ftp-apply').hidden = watts === null;
    $('ftp-apply').textContent = `${watts} W als meinen FTP speichern`;
    $('ftp-after').hidden = false;
  }

  for (const button of document.querySelectorAll('#feel button')) {
    button.addEventListener('click', () => {
      const { ftp, intensity } = ask;
      const answer = button.dataset.feel;
      const next = adjustFtp({ ...ask, answer });
      const title = 'Danke!';
      if (next !== ftp) show({ title, text: `Dein FTP steht auf ${ftp} W. Mein Vorschlag für die nächsten Fahrten: ${next} W.`, watts: next });
      else if (answer === 'easy' && isEasyByDesign(intensity)) show({ title, text: `Dieses Training soll sich leicht anfühlen. Dein FTP bleibt bei ${ftp} W.` });
      else show({ title, text: `Dein FTP bleibt bei ${ftp} W.` });
    });
  }
  $('ftp-apply').addEventListener('click', () => {
    setFtp(proposal);
    show({ title: 'Erledigt', text: `Dein FTP steht jetzt auf ${proposal} W.` });
  });

  return {
    reset() { $('weight').value = ''; $('estimate').textContent = ''; $('ftp-help').open = false; },
    // Ergebnis eines Rampentests, direkt danach (fresh) oder später beim Öffnen der Fahrt
    showTest({ result, ftp: before }, fresh) {
      if (!result) return show({ title: 'Rampentest', text: 'Der Test war zu kurz für ein Ergebnis. Dein FTP bleibt unverändert.' });
      const current = getFtp();
      const text = [
        `Deine beste Minute: ${result.best} W. Daraus ergibt sich ein FTP von etwa ${result.ftp} W.`,
        `Beim Test waren ${before} W eingetragen${current && current !== before && current !== result.ftp ? `, jetzt sind es ${current} W` : ''}.`,
        current === result.ftp && 'Das Ergebnis ist bereits dein FTP.',
        result.complete && 'Du hast alle Stufen geschafft. Mach den Test an einem anderen Tag mit dem neuen Wert noch einmal.',
        fresh && 'Rolle jetzt noch ein paar Minuten locker aus.',
      ];
      return show({ title: 'Ergebnis vom Rampentest', text: text.filter(Boolean).join(' '), watts: current === result.ftp ? null : result.ftp });
    },
    // Direkt nach einer gewöhnlichen Fahrt aufrufen
    afterRide({ points, ftp, factor, intensity }) {
      if (points.length < MIN_SECONDS) return undefined;
      ask = { ftp, factor, intensity };
      return show({ title: 'Wie war das Training?', text: 'Damit passe ich auf Wunsch deinen FTP an.', choices: true });
    },
  };
}
