// Auswertung in der Zusammenfassung: Tabelle, Verlauf und „Mehr Werte“.
import { h, svg } from './dom.js';
import { zoneBounds, zoneOf } from './edit.js';
import { summarize } from './record.js';
import { clock } from './ride.js';
import { SHORT, analyze, condense } from './stats.js';
import { loadMore, saveMore } from './store.js';

const $ = (id) => document.getElementById(id);
const LEFT = 32;      // Platz für die Skala
const WATTS = 150;    // Höhe der Watt-Grafik
const BEATS = 80;     // Höhe der Puls-Grafik
const GAP = 34;       // dazwischen, mit Überschrift
const HEAD = 18;      // Platz für die obere Überschrift
const FOOT = 18;      // Platz für die Zeiten
const format = (number, digits = 0) => number.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Skala mit höchstens vier Schritten
const stepFor = (range) => [5, 10, 20, 50, 100, 200, 500].find((s) => range / s <= 4.5) ?? 1000;
const marks = (from, to) => {
  const size = stepFor(to - from);
  const list = [];
  for (let v = Math.ceil(from / size) * size; v <= to; v += size) list.push(v);
  return list;
};

// Oben Watt und Vorgabe, darunter der Puls mit eigener Skala. Gibt die Grafik und mark(Sekunde) zurück.
function drawCourse(points, ftp, width) {
  const inner = width - LEFT;
  const parts = condense(points, Math.floor(inner / 2));
  const x = (seconds) => LEFT + (seconds / points.length) * inner;
  const top = Math.max(50, ...parts.map((p) => Math.max(p.watts ?? 0, p.goal ?? 0))) * 1.06;
  const base = HEAD + WATTS;
  const y = (watts) => base - (Math.max(watts, 0) / top) * WATTS;
  const bounds = zoneBounds('POWER');
  const beats = points.map((p) => p[4]).filter((v) => v !== null);
  const least = beats.reduce((a, b) => Math.min(a, b), Infinity);
  const most = beats.reduce((a, b) => Math.max(a, b), -Infinity);
  const low = Math.floor((least - 3) / 10) * 10;
  const high = Math.ceil((most + 3) / 10) * 10;
  const floor = base + GAP + BEATS;
  const beat = (v) => floor - ((v - low) / (high - low)) * BEATS;
  const bottom = beats.length ? floor : base;

  const scale = (values, place) => values.flatMap((v) => [
    svg('line', { class: 'grid', x1: LEFT, x2: width, y1: place(v), y2: place(v) }),
    svg('text', { class: 'tick', x: LEFT - 6, y: place(v) + 4, 'text-anchor': 'end' }, String(v)),
  ]);
  const title = (text, at) => svg('text', { class: 'course-title', x: 0, y: at }, text);
  let open = false;
  const goal = parts.map((p) => {
    if (p.goal === null) { open = false; return ''; }
    const at = `${open ? 'L' : 'M'}${x(p.start).toFixed(1)} ${y(p.goal).toFixed(1)}H${x(p.start + p.seconds).toFixed(1)}`;
    open = true;
    return at;
  }).join('');
  // Fehlt der Puls zwischendurch, beginnt ein neues Stück.
  const runs = [];
  parts.forEach((p, i) => {
    if (p.heart === null) return;
    if (!i || parts[i - 1].heart === null) runs.push([]);
    runs.at(-1).push([i ? x(p.start + p.seconds / 2) : x(0), beat(p.heart)]);
    if (i === parts.length - 1) runs.at(-1).push([x(points.length), beat(p.heart)]);
  });
  const line = (run) => `M${run.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}`;
  const cursor = svg('line', { class: 'cursor', y1: HEAD, y2: bottom });
  const dot = svg('circle', { class: 'cursor-dot', r: 4.5 });
  const pointer = svg('g', { visibility: 'hidden' }, cursor, beats.length > 0 && dot);
  const times = [0, points.length / 2, points.length].map((t, i) => svg('text', { class: 'tick', x: x(t), y: bottom + 14, 'text-anchor': ['start', 'middle', 'end'][i] }, clock(Math.round(t))));

  const node = svg('svg', { width, height: bottom + FOOT, viewBox: `0 0 ${width} ${bottom + FOOT}`, role: 'img', 'aria-label': 'Verlauf von Watt, Vorgabe und Puls' },
    title('Watt', 11),
    parts.map((p) => p.watts > 0 && svg('rect', {
      class: `course zone-${ftp ? zoneOf((p.watts / ftp) * 100, bounds) : 1}`,
      x: x(p.start), y: y(p.watts), width: x(p.start + p.seconds) - x(p.start), height: base - y(p.watts),
    })),
    scale(marks(0, top).slice(1), y),
    svg('path', { class: 'course-goal', d: goal }),
    beats.length > 0 && [
      title('Puls (bpm)', base + GAP - 10),
      ...scale(marks(low, high).filter((v) => v > low), beat),
      ...runs.flatMap((run) => [
        svg('path', { class: 'course-area', d: `${line(run)}V${floor}H${run[0][0].toFixed(1)}Z` }),
        svg('path', { class: 'course-heart', d: line(run) }),
      ]),
    ],
    times, pointer);
  return {
    node,
    second: (left) => Math.min(points.length - 1, Math.max(0, Math.floor(((left - LEFT) / inner) * points.length))),
    mark(second) {
      const at = x(second + 0.5);
      cursor.setAttribute('x1', at);
      cursor.setAttribute('x2', at);
      const pulse = points[second][4];
      dot.setAttribute('visibility', pulse === null ? 'hidden' : 'inherit');
      if (pulse !== null) { dot.setAttribute('cx', at); dot.setAttribute('cy', beat(pulse)); }
      pointer.setAttribute('visibility', 'visible');
    },
  };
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
    stats.variability !== null && ['Gleichmäßigkeit (VI)', format(stats.variability, 2), '1,00 ist ganz gleichmäßig. Bei Intervallen ist der Wert höher.'],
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
  let course = null;
  let chosen = null; // angetippte Sekunde
  const draw = () => {
    const width = Math.floor($('course').clientWidth);
    if (!shown || !width) return;
    course = drawCourse(shown.points, shown.ride.ftp, width);
    $('course').replaceChildren(course.node);
    if (chosen !== null) course.mark(chosen);
  };
  // Zeigt die Werte an der Stelle, die man berührt. Watt als Mittel über 5 Sekunden, sonst springt der Wert.
  function show(second) {
    chosen = second;
    course.mark(second);
    const { points } = shown;
    const near = points.slice(Math.max(0, second - 2), second + 3).map((p) => p[1]).filter((w) => w !== null);
    const [, , goal, cadence, pulse] = points[second];
    const watts = near.length ? `${format(near.reduce((a, b) => a + b, 0) / near.length)} W` : '–';
    const items = [
      [clock(second + 1), 'Zeit'],
      [watts, goal === null ? 'Watt' : `Vorgabe ${format(goal)} W`],
      !$('course-values').dataset.quiet && [pulse ?? '–', 'bpm'],
      [cadence ?? '–', 'U/min'],
    ].filter(Boolean);
    $('course-values').replaceChildren(...items.map(([value, name]) => h('div', {}, h('b', {}, String(value)), h('span', {}, name))));
    $('course-values').hidden = false;
    $('course-hint').hidden = true;
  }
  const touch = (e) => {
    if (course) show(course.second(e.clientX - $('course').getBoundingClientRect().left));
  };
  $('course').addEventListener('pointerdown', touch);
  $('course').addEventListener('pointermove', touch);
  window.addEventListener('resize', draw);
  $('more').addEventListener('toggle', () => { if (shown) saveMore($('more').open); });

  return {
    // Vor dem Anzeigen füllen, die Grafik braucht danach draw(), weil sie erst dann eine Breite hat.
    fill(ride, points) {
      course = null;
      chosen = null;
      $('course-values').hidden = true;
      $('course-hint').hidden = false;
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
      if (sum.heart === null) $('course-values').dataset.quiet = 'ja'; // ohne Pulsgurt keine Pulsspalte
      else delete $('course-values').dataset.quiet;
      $('more-section').hidden = !stats;
      if (stats) showMore(ride, stats, sum.seconds);
      $('more').open = loadMore();
      if (points.length) setTimeout(() => { shown = { ride, points }; draw(); });
    },
    draw,
  };
}
