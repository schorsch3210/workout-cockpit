// Nachgestellter Smarttrainer für Tests ohne echtes Gerät.
const view = (bytes) => new DataView(Uint8Array.from(bytes).buffer);

export function fakeTrainer({ power = true, refuse = [], silent = false } = {}) {
  const sent = [];
  const make = (value) => {
    const c = new EventTarget();
    c.readValue = async () => view(value);
    c.startNotifications = async () => c;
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
      return { getPrimaryService: async () => ({ getCharacteristic: async (id) => chars[id] }) };
    },
    disconnect() {
      if (!this.connected) return;
      this.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
  };
  return { sent, device, data: (bytes) => chars[0x2ad2].notify(bytes), bluetooth: { requestDevice: async () => device } };
}

// Nachgestellter Pulsgurt.
export function fakeHeart() {
  const point = new EventTarget();
  point.startNotifications = async () => point;
  const device = new EventTarget();
  device.name = 'Polar H10 TEST';
  device.failures = 0;
  device.gatt = {
    connected: false,
    async connect() {
      if (device.failures-- > 0) throw new Error('nicht erreichbar');
      this.connected = true;
      return { getPrimaryService: async () => ({ getCharacteristic: async () => point }) };
    },
    disconnect() {
      if (!this.connected) return;
      this.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
  };
  const beat = (bytes) => { point.value = view(bytes); point.dispatchEvent(new Event('characteristicvaluechanged')); };
  return { device, beat, bluetooth: { requestDevice: async () => device } };
}
