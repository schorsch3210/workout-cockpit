// Auswertung in der Zusammenfassung: Tabelle, Verlauf und „Mehr Werte“.
import { h, svg } from './dom.js';
import { zoneBounds, zoneOf } from './edit.js';
import { summarize } from './record.js';
import { clock } from './ride.js';
import { SHORT, analyze, condense } from './stats.js';
import { loadMore, saveMore } from './store.js';

const $ = (id) => document.getElementById(id);
const HEIGHT = 150;
const BOTTOM = 18; // Platz für die Zeiten
const format = (number, digits = 0) => number.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function drawCourse(points, ftp, width) {
  const base = HEIGHT - BOTTOM;
  const parts = condense(points, Math.floor(width / 2));
  const top = Math.max(50, ...parts.map((p) => Math.max(p.watts ?? 0, p.goal ?? 0))) * 1.08;
  const beats = parts.map((p) => p.heart).filter((v) => v !== null);
  const low = Math.min(...beats) - 10;
  const high = Math.max(...beats) + 10;
  const x = (seconds) => (seconds / points.length) * width;
  const y = (watts) => base - (Math.max(watts, 0) / top) * base;
  const bounds = zoneBounds('POWER');
  // Fehlen Werte, wird die Linie unterbrochen.
  const path = (key, place) => {
    let open = false;
    return parts.map((p) => {
      if (p[key] === null) { open = false; return ''; }
      const at = `${open ? 'L' : 'M'}${x(p.start).toFixed(1)} ${place(p[key]).toFixed(1)}H${x(p.start + p.seconds).toFixed(1)}`;
      open = true;
      return at;
    }).join('');
  };
  const times = [0, points.length / 2, points.length].map((t, i) => svg('text', { class: 'tick', x: x(t), y: HEIGHT - 3, 'text-anchor': ['start', 'middle', 'end'][i] }, clock(Math.round(t))));
  return svg('svg', { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img', 'aria-label': 'Verlauf von Watt, Vorgabe und Puls' },
    parts.map((p) => p.watts > 0 && svg('rect', {
      class: `course zone-${ftp ? zoneOf((p.watts / ftp) * 100, bounds) : 1}`,
      x: x(p.start), y: y(p.watts), width: x(p.seconds), height: base - y(p.watts),
    })),
    svg('path', { class: 'course-goal', d: path('goal', y) }),
    beats.length > 0 && svg('path', { class: 'course-heart', d: path('heart', (v) => base - ((v - low) / (high - low)) * base) }),
    times);
}

function showTable(sum) {
  const rows = [
    ['Watt', sum.power, sum.maxPower, 'W'],
    ['Puls', sum.heart, sum.maxHeart, 'bpm'],
    ['Trittfrequenz', sum.cadence, sum.maxCadence, 'U/min'],
    ['Tempo', sum.speed, sum.maxSpeed, 'km/h'],
  ].filter(([name, mean]) => mean !== null || name === 'Watt');
  // Zahl und Einheit in eigenen Spalten, damit die Einerstellen untereinander stehen
  const cell = (number, unit) => h('td', {}, h('span', { class: 'cell' }, h('span', {}, number === null ? '–' : format(number)), number !== null && [' ', h('small', {}, unit)]));
  $('sum-table').replaceChildren(...rows.map(([name, mean, max, unit]) => h('tr', {}, h('th', { scope: 'row' }, name), cell(mean, unit), cell(max, unit))));
}

function showMore(ride, stats, seconds) {
  const { plan, ftp } = ride;
  const items = [
    stats.tss !== null && ['Belastung (TSS)', stats.tss, `${plan ? `Geplant: ${plan.tss}. ` : ''}Dauer und Anstrengung zusammen. 100 entspricht einer Stunde Vollgas.`],
    stats.intensity !== null && ['Intensität (IF)', `${stats.intensity} %`, `${plan ? `Geplant: ${plan.intensity} %. ` : ''}Anstrengung im Verhältnis zum FTP von ${ftp} W.`],
    ['Gewichtete Leistung (NP)', `${stats.normalized} W`, 'Durchschnitt, bei dem harte Abschnitte stärker zählen.'],
    stats.variability !== null && ['Gleichmässigkeit (VI)', format(stats.variability, 2), '1,00 ist ganz gleichmässig. Bei Intervallen ist der Wert höher.'],
  ].filter(Boolean);
  $('more-short').hidden = seconds >= SHORT;
  $('more-values').replaceChildren(...items.map(([name, number, text]) => h('div', {}, h('dt', {}, name), h('dd', {}, String(number)), h('dd', { class: 'note' }, text))));
  const most = Math.max(...stats.zones.map((z) => z.seconds));
  $('more-zones').replaceChildren(...stats.zones.map(({ zone, seconds: time }) => {
    const bar = h('i', { class: `zone-${zone}` });
    bar.style.width = `${(time / most) * 100}%`;
    return h('li', {}, h('span', {}, `Zone ${zone}`), h('span', {}, bar), h('span', {}, clock(time)));
  }));
}

export function initStats() {
  let shown = null;
  const draw = () => {
    const width = Math.floor($('course').clientWidth);
    if (shown && width) $('course').replaceChildren(drawCourse(shown.points, shown.ride.ftp, width));
  };
  window.addEventListener('resize', draw);
  $('more').addEventListener('toggle', () => { if (shown) saveMore($('more').open); });

  return {
    // Vor dem Anzeigen füllen, die Grafik braucht danach draw(), weil sie erst dann eine Breite hat.
    fill(ride, points) {
      shown = null; // das Auf- oder Zuklappen hier ist keine Wahl des Nutzers
      const sum = points.length ? summarize(points) : { ...summarize([]), seconds: ride.seconds, power: ride.power };
      const stats = analyze(points, ride.ftp);
      $('sum-time').textContent = clock(sum.seconds);
      $('sum-distance').parentElement.hidden = sum.distance === null;
      $('sum-distance').textContent = sum.distance === null ? '' : `${format(sum.distance / 1000, 1)} km`;
      showTable(sum);
      $('sum-energy').textContent = stats ? `Energie: ${stats.energy} kJ, das sind ungefähr ${stats.energy} verbrauchte kcal.` : '';
      $('sum-speed-note').hidden = sum.distance === null;
      $('course-section').hidden = !stats;
      $('course-heart').hidden = sum.heart === null;
      $('more-section').hidden = !stats;
      if (stats) showMore(ride, stats, sum.seconds);
      $('more').open = loadMore();
      if (points.length) setTimeout(() => { shown = { ride, points }; draw(); });
    },
    draw,
  };
}
