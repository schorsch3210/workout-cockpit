// Schreibt eine Fahrt als FIT-Datei, das Dateiformat von Radcomputern. Reine Rechenlogik.
import { summarize } from './record.js';

const EPOCH = 631065600; // FIT zählt die Sekunden ab dem 31.12.1989
// Typ: [Kennung, Bytes, Wert für „fehlt“]
const ENUM = [0x00, 1, 0xff];
const U8 = [0x02, 1, 0xff];
const U16 = [0x84, 2, 0xffff];
const U32 = [0x86, 4, 0xffffffff];
const U32Z = [0x8c, 4, 0];
// Nachrichten: Nummer und Felder als [Name, Feldnummer, Typ]
const MESSAGES = {
  file: [0, [['type', 0, ENUM], ['manufacturer', 1, U16], ['product', 2, U16], ['serial', 3, U32Z], ['created', 4, U32]]],
  event: [21, [['time', 253, U32], ['event', 0, ENUM], ['eventType', 1, ENUM]]],
  record: [20, [['time', 253, U32], ['heart', 3, U8], ['cadence', 4, U8], ['distance', 5, U32], ['speed', 6, U16], ['power', 7, U16]]],
  lap: [19, [['index', 254, U16], ['time', 253, U32], ['event', 0, ENUM], ['eventType', 1, ENUM], ['start', 2, U32], ['elapsed', 7, U32],
    ['timer', 8, U32], ['distance', 9, U32], ['speed', 13, U16], ['maxSpeed', 14, U16], ['heart', 15, U8], ['maxHeart', 16, U8], ['cadence', 17, U8], ['maxCadence', 18, U8], ['power', 19, U16], ['maxPower', 20, U16], ['trigger', 24, ENUM], ['sport', 25, ENUM]]],
  session: [18, [['index', 254, U16], ['time', 253, U32], ['event', 0, ENUM], ['eventType', 1, ENUM], ['start', 2, U32], ['sport', 5, ENUM],
    ['subSport', 6, ENUM], ['elapsed', 7, U32], ['timer', 8, U32], ['distance', 9, U32], ['speed', 14, U16], ['maxSpeed', 15, U16],
    ['heart', 16, U8], ['maxHeart', 17, U8], ['cadence', 18, U8], ['maxCadence', 19, U8], ['power', 20, U16],
    ['maxPower', 21, U16], ['firstLap', 25, U16], ['laps', 26, U16], ['trigger', 28, ENUM], ['ftp', 45, U16]]],
  activity: [34, [['time', 253, U32], ['timer', 0, U32], ['sessions', 1, U16], ['type', 2, ENUM], ['event', 3, ENUM], ['eventType', 4, ENUM], ['local', 5, U32]]],
};
const START = 0;
const STOP = 1;
const STOP_ALL = 4;

const CRC = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc = (crc >> 4) ^ CRC[crc & 15] ^ CRC[byte & 15];
    crc = (crc >> 4) ^ CRC[crc & 15] ^ CRC[byte >> 4];
  }
  return crc;
}
const little = (value, size) => Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** i) % 256);

// points wie in record.js, zoneOffset: Minuten vor der Weltzeit (Winterzeit in Österreich: 60)
export function encodeFit({ points, ftp, zoneOffset = 0 }) {
  if (!points.length) throw new Error('Diese Fahrt enthält keine Messwerte.');
  const body = [];
  const known = Object.keys(MESSAGES);
  const defined = new Set();
  const add = (name, values) => {
    const [number, fields] = MESSAGES[name];
    const local = known.indexOf(name);
    if (!defined.has(name)) {
      defined.add(name);
      body.push(0x40 | local, 0, 0, ...little(number, 2), fields.length, ...fields.flatMap(([, field, [type, size]]) => [field, size, type]));
    }
    body.push(local);
    for (const [field, , [, size, missing]] of fields) for (const byte of little(values[field] ?? missing, size)) body.push(byte);
  };

  const fit = (unix) => unix - EPOCH;
  const start = fit(points[0][0]) - 1; // der erste Punkt steht am Ende der ersten Sekunde
  const end = fit(points.at(-1)[0]);
  const sum = summarize(points);
  const { seconds, power, maxPower, cadence, heart, maxHeart } = sum;
  const pace = (kmh) => (kmh === null || kmh === undefined ? null : Math.min(Math.round(kmh / 3.6 * 1000), 65534)); // mm pro Sekunde
  const centimeters = (meters) => (sum.distance === null ? null : Math.round(meters * 100));
  const total = { index: 0, time: end, eventType: STOP, start, elapsed: (end - start) * 1000, timer: Math.min(seconds, end - start) * 1000, sport: 2, power, maxPower, cadence, heart, maxHeart,
    maxCadence: sum.maxCadence === null ? null : Math.min(sum.maxCadence, 254), distance: centimeters(sum.distance), speed: pace(sum.speed), maxSpeed: pace(sum.maxSpeed) };

  add('file', { type: 4, manufacturer: 255, product: 0, serial: start, created: start });
  add('event', { time: start, event: 0, eventType: START });
  let last = start;
  let meters = 0;
  for (const [at, watts, , rpm, bpm, kmh] of points) {
    meters += (kmh ?? 0) / 3.6;
    const time = fit(at);
    if (time - last > 3) { // Pause
      add('event', { time: last, event: 0, eventType: STOP_ALL });
      add('event', { time: time - 1, event: 0, eventType: START });
    }
    add('record', { time, power: watts, cadence: rpm === null ? null : Math.min(rpm, 254), heart: bpm, speed: pace(kmh), distance: centimeters(meters) });
    last = time;
  }
  add('event', { time: end, event: 0, eventType: STOP_ALL });
  add('lap', { ...total, event: 9, trigger: 7 });
  add('session', { ...total, event: 8, subSport: 6, firstLap: 0, laps: 1, trigger: 0, ftp }); // Radfahren, drinnen
  add('activity', { time: end, timer: total.timer, sessions: 1, type: 0, event: 26, eventType: STOP, local: end + zoneOffset * 60 });

  const head = [14, 0x20, ...little(2132, 2), ...little(body.length, 4), 0x2e, 0x46, 0x49, 0x54];
  const file = [...head, ...little(crc16(head), 2)].concat(body);
  return Uint8Array.from(file.concat(little(crc16(file), 2)));
}
