// Bluetooth-Sprache der Smarttrainer (FTMS): reine Umrechnung, ohne Verbindung und ohne Oberfläche.

import { uuid } from './bluetooth.js';

export const FTMS = {
  service: uuid(0x1826), feature: uuid(0x2acc), data: uuid(0x2ad2), powerRange: uuid(0x2ad8), control: uuid(0x2ad9),
};
export const OP = { requestControl: 0x00, reset: 0x01, setPower: 0x05, start: 0x07 };

const RESULTS = { 1: 'in Ordnung', 2: 'wird vom Trainer nicht unterstützt', 3: 'ungültiger Wert', 4: 'fehlgeschlagen', 5: 'Steuerung nicht erlaubt' };

// Liest eine Messwert-Meldung. Welche Werte enthalten sind, steht in den ersten zwei Bytes.
export function parseBikeData(view) {
  const flags = view.getUint16(0, true);
  const has = (bit) => Boolean(flags & (1 << bit));
  let at = 2;
  const skip = (bytes) => { at += bytes; };
  const u16 = () => { const v = view.getUint16(at, true); at += 2; return v; };
  const s16 = () => { const v = view.getInt16(at, true); at += 2; return v; };
  const out = {};
  if (!has(0)) out.speed = u16() / 100; // Bit 0 ist umgekehrt: 0 heisst „Tempo ist dabei“
  if (has(1)) skip(2);                  // Durchschnittstempo
  if (has(2)) out.cadence = u16() / 2;
  if (has(3)) skip(2);                  // Durchschnitt Trittfrequenz
  if (has(4)) skip(3);                  // Strecke
  if (has(5)) skip(2);                  // Widerstandsstufe
  if (has(6)) out.power = s16();
  if (has(7)) skip(2);                  // Durchschnitt Watt
  if (has(8)) skip(5);                  // Energie
  if (has(9)) out.heartRate = view.getUint8(at);
  return out;
}

// Kann der Trainer Watt-Vorgaben (ERG-Modus)?
export const supportsPowerTarget = (view) => Boolean(view.getUint32(4, true) & (1 << 3));

export const parsePowerRange = (view) => ({ min: view.getInt16(0, true), max: view.getInt16(2, true) });

export function command(op, watts) {
  if (op !== OP.setPower) return new Uint8Array([op]);
  const bytes = new Uint8Array(3);
  bytes[0] = op;
  new DataView(bytes.buffer).setInt16(1, watts, true);
  return bytes;
}

// Antwort auf einen Befehl, oder null, wenn die Meldung etwas anderes ist.
export function parseResponse(view) {
  if (view.byteLength < 3 || view.getUint8(0) !== 0x80) return null;
  const result = view.getUint8(2);
  return { op: view.getUint8(1), ok: result === 1, text: RESULTS[result] ?? `unbekannte Antwort ${result}` };
}

export const hex = (view) => [...new Uint8Array(view.buffer, view.byteOffset, view.byteLength)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
