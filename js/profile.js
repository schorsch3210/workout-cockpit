// Zeichnet das Trainingsprofil: Breite = Zeit, Höhe = Ziel in Prozent, Farbe = Zone.
import { svg } from './dom.js';
import { formatDuration } from './edit.js';

const HEIGHT = 190;
const TOP = 10;
const BOTTOM = 24;

export function drawProfile(list, { width, target, reference, onHover, onSelect }) {
  const total = list.reduce((n, s) => n + s.seconds, 0);
  const max = Math.max(115, ...list.map((s) => s.high)) * 1.05;
  const base = HEIGHT - BOTTOM;
  const x = (seconds) => (seconds / total) * width;
  const y = (percent) => base - (percent / max) * (base - TOP);

  const bars = list.map((s) => {
    const left = x(s.start);
    const full = x(s.seconds);
    const gap = full > 8 ? 2 : full > 4 ? 1 : 0;
    const bar = (from, to, className) => svg('rect', {
      x: left, y: y(to), width: Math.max(full - gap, 0.5), height: Math.max(y(from) - y(to), 0), class: className,
    });
    return svg('g', {
      class: `segment zone-${s.zone}`,
      'data-path': s.path.join('.'),
      onpointerenter: () => onHover(s),
      onclick: () => onSelect(s),
    },
    bar(0, s.low, 'bar'),
    s.high > s.low && bar(s.low, s.high, 'bar range'),
    svg('rect', { x: left, y: 0, width: full, height: base, class: 'hit' }));
  });

  const tickStep = [60, 120, 300, 600, 900, 1200, 1800, 3600, 7200].find((t) => total / t <= Math.max(3, width / 80)) ?? 7200;
  const ticks = [];
  for (let t = 0; t < total; t += tickStep) {
    if (x(total - t) < 40) break;
    ticks.push(svg('text', { x: x(t), y: HEIGHT - 6, class: 'tick' }, t ? formatDuration(t) : '0'));
  }

  return svg('svg', {
    width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img',
    'aria-label': `Trainingsprofil, ${formatDuration(total)}. Die Einzelheiten stehen in der Liste der Blöcke.`,
  },
  svg('line', { x1: 0, x2: width, y1: base, y2: base, class: 'axis' }),
  bars,
  svg('line', { x1: 0, x2: width, y1: y(100), y2: y(100), class: 'reference' }),
  svg('text', { x: width - 2, y: y(100) - 5, class: 'reference-label', 'text-anchor': 'end' },
    `${target === 'HR' ? 'Schwellenpuls' : 'FTP'} ${reference ?? '100 %'}`),
  ticks);
}
