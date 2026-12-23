// Verbindung zum Smarttrainer: verbinden, Messwerte melden, Watt vorgeben, nach Abbruch neu verbinden.
import { FTMS, OP, command, hex, parseBikeData, parsePowerRange, parseResponse, supportsPowerTarget } from './ftms.js';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout(promise, ms, text) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(text)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// onState: 'getrennt' | 'verbindet' | 'verbunden' | 'sucht'
export function createTrainer({ bluetooth, onData, onState, log, retryDelays = [1000, 2000, 3000, 5000, 5000, 5000], answerTimeout = 4000, connectTimeout = 15000 }) {
  let device = null;
  let control = null;
  let controlled = false; // hat uns der Trainer die Steuerung gegeben?
  let target = null;      // zuletzt gewünschte Watt, null = keine Vorgabe
  let range = null;
  let pending = null;     // wartet auf die Antwort zum letzten Befehl
  let closing = false;
  let queue = Promise.resolve(); // Befehle nacheinander, nie gleichzeitig

  const handleData = (e) => onData(parseBikeData(e.target.value));
  const handleResponse = (e) => {
    log(`Antwort: ${hex(e.target.value)}`);
    const answer = parseResponse(e.target.value);
    if (answer && pending?.op === answer.op) pending.resolve(answer);
  };

  async function exchange(op, watts) {
    if (!control) throw new Error('Der Trainer ist nicht verbunden.');
    const bytes = command(op, watts);
    log(`Befehl: ${hex(bytes)}${watts === undefined ? '' : ` (${watts} W)`}`);
    const answer = new Promise((resolve, reject) => { pending = { op, resolve, reject }; });
    answer.catch(() => {}); // ein Abbruch kann eintreffen, während noch geschrieben wird
    try {
      await control.writeValueWithResponse(bytes);
      const { ok, text } = await withTimeout(answer, answerTimeout, 'Der Trainer antwortet nicht.');
      if (!ok) throw new Error(`Trainer meldet: ${text}.`);
    } finally {
      pending = null;
    }
  }
  function enqueue(job) {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  }

  async function applyTarget() {
    if (target === null) return;
    if (!controlled) {
      await exchange(OP.requestControl);
      controlled = true;
      // Manche Trainer brauchen keinen Start und lehnen ihn ab. Das ist kein Fehler.
      await exchange(OP.start).catch((e) => log(`Start: ${e.message}`));
    }
    await exchange(OP.setPower, target);
  }

  async function open() {
    const server = await withTimeout(device.gatt.connect(), connectTimeout, 'Der Trainer ist nicht erreichbar.');
    let service;
    try {
      service = await server.getPrimaryService(FTMS.service);
    } catch {
      throw new Error('Dieses Gerät bietet die Steuerung (FTMS) nicht an. Bitte in der Wahoo-App die Firmware aktualisieren.');
    }
    const read = async (id) => (await service.getCharacteristic(id)).readValue();
    const feature = await read(FTMS.feature);
    log(`Funktionen: ${hex(feature)}`);
    if (!supportsPowerTarget(feature)) throw new Error('Dieser Trainer kann keine Watt-Vorgaben annehmen.');
    range = await read(FTMS.powerRange).then(parsePowerRange).catch(() => null);
    log(range ? `Wattbereich: ${range.min} bis ${range.max} W` : 'Wattbereich: nicht angegeben');

    const data = await service.getCharacteristic(FTMS.data);
    data.addEventListener('characteristicvaluechanged', handleData);
    await data.startNotifications();
    const point = await service.getCharacteristic(FTMS.control);
    point.addEventListener('characteristicvaluechanged', handleResponse);
    await point.startNotifications();
    controlled = false;
    control = point;
  }

  async function handleLost() {
    if (!control) return; // Abbruch während des Verbindens behandelt der Aufrufer
    control = null;
    controlled = false;
    pending?.reject(new Error('Die Verbindung ist abgebrochen.'));
    if (closing) return;
    log('Verbindung abgebrochen');
    onState('sucht');
    for (const delay of retryDelays) {
      await pause(delay);
      if (closing) return;
      try {
        await open();
        if (closing) { device.gatt.disconnect(); return; }
        log('Wieder verbunden');
        onState('verbunden');
        await enqueue(applyTarget).catch((e) => log(`Vorgabe nach Neuverbindung: ${e.message}`));
        return;
      } catch (e) {
        log(`Neuer Versuch: ${e.message}`);
        device.gatt.disconnect();
      }
    }
    target = null;
    onState('getrennt', 'Der Trainer wurde nicht wiedergefunden. Bitte neu verbinden.');
  }

  return {
    get range() { return range; },
    get target() { return target; },

    async connect() {
      const chosen = await bluetooth.requestDevice({
        filters: [{ services: [FTMS.service] }, { namePrefix: 'KICKR' }, { namePrefix: 'Wahoo' }],
        optionalServices: [FTMS.service],
      });
      device?.removeEventListener('gattserverdisconnected', handleLost);
      device = chosen;
      closing = false;
      target = null;
      control = null;
      device.addEventListener('gattserverdisconnected', handleLost);
      onState('verbindet');
      try {
        await open();
      } catch (e) {
        closing = true;
        device.gatt.disconnect();
        onState('getrennt');
        throw e;
      }
      log(`Verbunden mit ${device.name}`);
      onState('verbunden');
      return device.name;
    },

    async setPower(watts) {
      if (!Number.isFinite(watts)) throw new Error('Bitte eine Zahl eingeben.');
      target = Math.round(range ? Math.min(range.max, Math.max(range.min, watts)) : watts);
      const wanted = target;
      await enqueue(applyTarget);
      return wanted;
    },

    // Nimmt die Watt-Vorgabe zurück.
    async release() {
      target = null;
      await enqueue(async () => {
        if (!controlled) return;
        await exchange(OP.reset);
        controlled = false;
      });
    },

    async disconnect() {
      if (!device) return;
      await this.release().catch((e) => log(`Vorgabe beenden: ${e.message}`));
      closing = true;
      control = null;
      device.gatt.disconnect();
      onState('getrennt');
    },
  };
}
