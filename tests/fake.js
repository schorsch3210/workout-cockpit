// Nachgestellter Smarttrainer für Tests ohne echtes Gerät.
const view = (bytes) => new DataView(Uint8Array.from(bytes).buffer);

// bluefy: verhält sich wie der iPhone-Browser Bluefy laut Berichten anderer Projekte
const short = (id, bluefy) => {
  if (bluefy && typeof id !== 'string') throw 2; // eslint-disable-line no-throw-literal
  return typeof id === 'string' ? parseInt(id.slice(0, 8), 16) : id;
};
const choose = (device, { bluefy, asked }) => async (options) => {
  asked.push(options);
  if (bluefy) for (const id of [...(options.filters ?? []).flatMap((f) => f.services ?? []), ...(options.optionalServices ?? [])]) short(id, true);
  if (device.cancel) { device.cancel = false; throw bluefy ? undefined : Object.assign(new Error('abgebrochen'), { name: 'NotFoundError' }); }
  return device;
};

export function fakeTrainer({ power = true, refuse = [], silent = false, bluefy = false } = {}) {
  const asked = [];
  const sent = [];
  const make = (value) => {
    const c = new EventTarget();
    c.readValue = async () => view(value);
    c.startNotifications = async () => (bluefy ? new Promise(() => {}) : c);
    c.notify = (bytes) => { c.value = view(bytes); c.dispatchEvent(new Event('characteristicvaluechanged')); };
    return c;
  };
  const chars = {
    0x2acc: make([0, 0, 0, 0, power ? 8 : 0, 0, 0, 0]),
    0x2ad2: make([]),
    0x2ad8: make([0, 0, 0xdc, 5, 1, 0]), // 0 bis 1500 W
    0x2ad9: make([]),
  };
  chars[0x2ad9].writeValueWithResponse = async (bytes) => {
    sent.push([...bytes]);
    if (!silent) queueMicrotask(() => chars[0x2ad9].notify([0x80, bytes[0], refuse.includes(bytes[0]) ? 4 : 1]));
  };
  const device = new EventTarget();
  device.name = 'KICKR CORE TEST';
  device.failures = 0; // so viele Verbindungsversuche scheitern
  device.gatt = {
    connected: false,
    async connect() {
      if (device.failures-- > 0) throw new Error('nicht erreichbar');
      this.connected = true;
      return { getPrimaryService: async (s) => { short(s, bluefy); return { getCharacteristic: async (id) => chars[short(id, bluefy)] }; } };
    },
    disconnect() {
      if (!this.connected) return;
      this.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
  };
  return { sent, asked, device, data: (bytes) => chars[0x2ad2].notify(bytes), bluetooth: { requestDevice: choose(device, { bluefy, asked }) } };
}

// Nachgestellter Pulsgurt.
export function fakeHeart({ bluefy = false } = {}) {
  const asked = [];
  const point = new EventTarget();
  point.startNotifications = async () => (bluefy ? new Promise(() => {}) : point);
  const device = new EventTarget();
  device.name = 'Polar H10 TEST';
  device.failures = 0;
  device.gatt = {
    connected: false,
    async connect() {
      if (device.failures-- > 0) throw new Error('nicht erreichbar');
      this.connected = true;
      return { getPrimaryService: async (s) => { short(s, bluefy); return { getCharacteristic: async (id) => { short(id, bluefy); return point; } }; } };
    },
    disconnect() {
      if (!this.connected) return;
      this.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
  };
  const beat = (bytes) => { point.value = view(bytes); point.dispatchEvent(new Event('characteristicvaluechanged')); };
  return { device, beat, asked, bluetooth: { requestDevice: choose(device, { bluefy, asked }) } };
}
