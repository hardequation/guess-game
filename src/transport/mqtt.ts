// Второй канал связи: через публичные MQTT-брокеры (WebSocket, порт 443/8084/8884).
// Не зависит ни от сервера PeerJS, ни от WebRTC: сообщения идут через брокер, поэтому
// работает из любой сети, где открывается обычный сайт. ТВ подключается ко всем брокерам
// списка, телефон — тоже, и общается через первый, на котором «видит» ТВ.
//
// Темы (ROOM — код комнаты):
//   tmem/v1/ROOM/host      — retained «1», пока ТВ в сети; завещание «0»
//   tmem/v1/ROOM/up/CID    — телефон → ТВ
//   tmem/v1/ROOM/down/CID  — ТВ → телефон
import mqtt, { type MqttClient } from 'mqtt';
import type { ClientTransport, HostTransport, Msg } from './types';

const env = (import.meta as any).env ?? {};
export const BROKERS: string[] = env.VITE_MQTT_URLS
  ? String(env.VITE_MQTT_URLS).split(',').map((s: string) => s.trim()).filter(Boolean)
  : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

const PING_EVERY = 5000;
const DROP_AFTER = 20000;
const base = (room: string) => `tmem/v1/${room.toUpperCase()}`;
const rid = () => Math.random().toString(36).slice(2, 10);
const parse = (b: Uint8Array | string): Msg | null => {
  try { const m = JSON.parse(typeof b === 'string' ? b : new TextDecoder().decode(b)); return m && typeof m === 'object' ? m : null; } catch { return null; }
};
const OPTS = { keepalive: 20, reconnectPeriod: 1000, connectTimeout: 8000, clean: true, protocolVersion: 4 as const };

export class MqttHostTransport implements HostTransport {
  readonly kind = 'peer' as const;
  private clients: MqttClient[] = [];
  private seen = new Map<string, { client: MqttClient; cid: string; last: number }>();
  private timer: any = null;
  private up = new Set<MqttClient>();
  onMessage: HostTransport['onMessage'] = () => {};
  onConnect: HostTransport['onConnect'] = () => {};
  onDisconnect: HostTransport['onDisconnect'] = () => {};
  onStatus: HostTransport['onStatus'] = () => {};

  constructor(private room: string) {}

  start() {
    const b = base(this.room);
    this.onStatus('starting');
    BROKERS.forEach((url, bi) => {
      const c = mqtt.connect(url, { ...OPTS, clientId: `tm-tv-${rid()}`, will: { topic: `${b}/host`, payload: '0', qos: 1, retain: true } });
      this.clients.push(c);
      c.on('connect', () => {
        this.up.add(c);
        c.subscribe(`${b}/up/+`, { qos: 1 });
        c.publish(`${b}/host`, '1', { qos: 1, retain: true });
        this.onStatus('online');
      });
      c.on('close', () => { if (this.up.delete(c) && !this.up.size) this.onStatus('error', 'mqtt-closed'); });
      c.on('error', () => { if (!this.up.size) this.onStatus('error', 'mqtt'); });
      c.on('message', (topic, payload) => {
        const cid = topic.slice(`${b}/up/`.length);
        if (!cid || cid.includes('/')) return;
        const m = parse(payload);
        if (!m) return;
        const id = `m${bi}:${cid}`;
        if (m.t === '__bye') { this.drop(id); return; }
        const known = this.seen.get(id);
        if (!known) { this.seen.set(id, { client: c, cid, last: Date.now() }); this.onConnect(id); } else known.last = Date.now();
        if (m.t !== '__ping') this.onMessage(id, m);
      });
    });
    this.timer = setInterval(() => {
      const now = Date.now();
      for (const [id, s] of this.seen) if (now - s.last > DROP_AFTER) this.drop(id);
    }, 2000);
    window.addEventListener('pagehide', this.bye);
  }

  private bye = () => { for (const c of this.up) c.publish(`${base(this.room)}/host`, '0', { qos: 0, retain: true }); };

  private drop(id: string) { if (this.seen.delete(id)) this.onDisconnect(id); }

  send(connId: string, msg: Msg) {
    const s = this.seen.get(connId);
    if (s) s.client.publish(`${base(this.room)}/down/${s.cid}`, JSON.stringify(msg), { qos: 1 });
  }

  connections() { return [...this.seen.keys()]; }

  stop() {
    clearInterval(this.timer);
    window.removeEventListener('pagehide', this.bye);
    this.bye();
    for (const c of this.clients) c.end(false);
    this.clients = [];
    this.up.clear();
    this.seen.clear();
  }
}

export class MqttClientTransport implements ClientTransport {
  private clients: MqttClient[] = [];
  private hostOn = new Map<MqttClient, boolean>();
  private active: MqttClient | null = null;
  private timer: any = null;
  private cid = rid() + rid();
  onMessage: ClientTransport['onMessage'] = () => {};
  onStatus: ClientTransport['onStatus'] = () => {};
  onOpen: () => void = () => {};

  constructor(private room: string) {}

  start() {
    const b = base(this.room);
    this.onStatus('connecting');
    for (const url of BROKERS) {
      const c = mqtt.connect(url, { ...OPTS, clientId: `tm-ph-${rid()}`, will: { topic: `${b}/up/${this.cid}`, payload: '{"t":"__bye"}', qos: 0, retain: false } });
      this.clients.push(c);
      c.on('connect', () => c.subscribe([`${b}/host`, `${b}/down/${this.cid}`], { qos: 1 }));
      c.on('error', () => { if (!this.active) this.onStatus('error', 'mqtt'); });
      c.on('close', () => { this.hostOn.set(c, false); if (this.active === c) this.lost(); });
      c.on('message', (topic, payload) => {
        if (topic === `${b}/host`) {
          const on = String(payload) === '1';
          this.hostOn.set(c, on);
          if (on && !this.active) this.use(c);
          else if (!on && this.active === c) this.lost();
          return;
        }
        if (c !== this.active) return;
        const m = parse(payload);
        if (m) this.onMessage(m);
      });
    }
    this.timer = setInterval(() => this.active && this.raw({ t: '__ping' }), PING_EVERY);
    window.addEventListener('pagehide', this.bye);
  }

  private use(c: MqttClient) {
    this.active = c;
    this.onStatus('online');
    this.onOpen();
  }

  private lost() {
    this.active = null;
    const other = this.clients.find((x) => this.hostOn.get(x) && x.connected);
    if (other) this.use(other);
    else this.onStatus('offline', 'host-offline');
  }

  private raw(msg: Msg) { this.active?.publish(`${base(this.room)}/up/${this.cid}`, JSON.stringify(msg), { qos: 1 }); }
  private bye = () => this.raw({ t: '__bye' });

  get open() { return !!this.active; }
  send(msg: Msg) { this.raw(msg); }

  /** Переподключиться сейчас: брокер молчит или телефон проснулся. */
  kick() {
    for (const c of this.clients) {
      if (c.connected && c !== this.active) continue;
      if (c.connected) { c.end(true, {}, () => c.reconnect()); continue; }
      if (!c.reconnecting) c.reconnect();
    }
  }

  stop() {
    clearInterval(this.timer);
    window.removeEventListener('pagehide', this.bye);
    this.bye();
    for (const c of this.clients) c.end(false);
    this.clients = [];
    this.active = null;
  }
}
