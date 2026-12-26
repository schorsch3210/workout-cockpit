// Pulsgurt über den allgemeinen Bluetooth-Standard, zum Beispiel Polar H10. Nur Anzeige, keine Steuerung.
import { chooseDevice, step, subscribe, uuid } from './bluetooth.js';
import { pause } from './timing.js';

const SERVICE = uuid(0x180d);
const MEASUREMENT = uuid(0x2a37);

// contact: true oder false, oder null, wenn der Gurt den Hautkontakt nicht meldet.
export function parseHeartRate(view) {
  const flags = view.getUint8(0);
  return {
    bpm: flags & 1 ? view.getUint16(1, true) : view.getUint8(1),
    contact: flags & 4 ? Boolean(flags & 2) : null,
  };
}

// onState: 'getrennt' | 'verbindet' | 'verbunden' | 'sucht'
// onSilent: verbunden, aber es kommen keine Werte. Typisch für Polar-Gurte im sicheren Modus.
export function createHeart({ bluetooth, onData, onState, onSilent = () => {}, log, silentAfter = 8000, retryDelays = [1000, 2000, 3000, 5000, 5000, 5000, 10000, 10000], connectTimeout = 15000, subscribeWait }) {
  let device = null;
  let active = false; // Verbindung steht
  let closing = false;

  let silentTimer;

  const handleData = (e) => {
    clearTimeout(silentTimer);
    onData(parseHeartRate(e.target.value));
  };

  async function open() {
    const server = await step(device.gatt.connect(), connectTimeout, 'Der Pulsgurt ist nicht erreichbar.');
    const service = await step(server.getPrimaryService(SERVICE));
    const point = await step(service.getCharacteristic(MEASUREMENT));
    clearTimeout(silentTimer);
    silentTimer = setTimeout(() => {
      if (!active) return;
      log('Pulsgurt: verbunden, sendet aber keine Werte');
      onSilent();
    }, silentAfter);
    await subscribe(point, handleData, { wait: subscribeWait, log });
    active = true;
  }

  async function handleLost() {
    if (!active) return; // Abbruch während des Verbindens behandelt der Aufrufer
    active = false;
    clearTimeout(silentTimer);
    if (closing) return;
    log('Pulsgurt: Verbindung abgebrochen');
    onState('sucht');
    for (const delay of retryDelays) {
      await pause(delay);
      if (closing) return;
      try {
        await open();
        if (closing) { device.gatt.disconnect(); return; }
        log('Pulsgurt: wieder verbunden');
        onState('verbunden');
        return;
      } catch (e) {
        log(`Pulsgurt: neuer Versuch: ${e.message}`);
        device.gatt.disconnect();
      }
    }
    onState('getrennt', 'Der Pulsgurt wurde nicht wiedergefunden. Bitte neu verbinden.');
  }

  return {
    async connect({ showAll = false } = {}) {
      const chosen = await chooseDevice(bluetooth, showAll
        ? { acceptAllDevices: true, optionalServices: [SERVICE] }
        : { filters: [{ services: [SERVICE] }] }, log);
      device?.removeEventListener('gattserverdisconnected', handleLost);
      device = chosen;
      closing = false;
      active = false;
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
      log(`Pulsgurt: verbunden mit ${device.name}`);
      onState('verbunden');
      return device.name;
    },
    disconnect() {
      closing = true;
      active = false;
      clearTimeout(silentTimer);
      device?.gatt.disconnect();
      onState('getrennt');
    },
  };
}
