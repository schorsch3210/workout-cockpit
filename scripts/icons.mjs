// Zeichnet das App-Symbol (Tacho in Zonenfarben) als PNG-Dateien. Nur bei Änderungen am Symbol nötig.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BACK = [0x24, 0x20, 0x30];
const WHITE = [0xff, 0xff, 0xff];
// Tacho im Raster von 100 × 100, innerhalb der sicheren Mitte für runde Symbole
const ZONES = [[0x00, 0x9e, 0x80], [0x00, 0x9e, 0x00], [0xff, 0xcb, 0x0e], [0xff, 0x7f, 0x0e], [0xdd, 0x04, 0x47]];
const CENTER = { x: 50, y: 56 };
const START = -110; // Grad, 0 ist oben
const PART = 44;
const NEEDLE = 40;

function colorAt(px, py) {
  const x = px - CENTER.x;
  const y = CENTER.y - py;
  const r = Math.hypot(x, y);
  const turn = (NEEDLE * Math.PI) / 180;
  const along = x * Math.sin(turn) + y * Math.cos(turn);
  const across = Math.abs(x * Math.cos(turn) - y * Math.sin(turn));
  if (r < 5.5 || (along > 0 && along < 25 && across < 3 - along * 0.08)) return WHITE;
  const angle = (Math.atan2(x, y) * 180) / Math.PI - START;
  const part = Math.floor(angle / PART);
  if (r > 27 && r < 38 && angle >= 0 && part < ZONES.length && angle % PART > 1.5 && angle % PART < PART - 1.5) return ZONES[part];
  return BACK;
}

function png(size) {
  const rows = [];
  const SUB = 4; // weiche Kanten
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let i = 0; i < SUB * SUB; i++) {
        const c = colorAt(((x + ((i % SUB) + 0.5) / SUB) / size) * 100, ((y + (Math.floor(i / SUB) + 0.5) / SUB) / size) * 100);
        for (let k = 0; k < 3; k++) sum[k] += c[k];
      }
      for (let k = 0; k < 3; k++) row[1 + x * 3 + k] = Math.round(sum[k] / SUB ** 2);
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [180, 192, 512]) writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), png(size));
