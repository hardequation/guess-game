// Связь сразу по двум каналам: PeerJS (WebRTC, напрямую) и MQTT-брокеры (через сервер).
// ТВ слушает оба. Телефон пробует оба и работает через тот, что первым «увидел» ТВ;
// если активный канал пропал, переключается на второй.
import { PeerClientTransport, PeerHostTransport } from './peer';
import { MqttClientTransport, MqttHostTransport } from './mqtt';
import type { ClientTransport, HostTransport, Msg } from './types';

type St = Parameters<HostTransport['onStatus']>[0];

export class MultiHostTransport implements HostTransport {
  readonly kind = 'peer' as const;
  private parts: [string, HostTransport][];
  private st: Record<string, { s: St; d?: string }> = {};
  onMessage: HostTransport['onMessage'] = () => {};
  onConnect: HostTransport['onConnect'] = () => {};
  onDisconnect: HostTransport['onDisconnect'] = () => {};
  onStatus: HostTransport['onStatus'] = () => {};

  constructor(room: string) {
    this.parts = [['p', new PeerHostTransport(room)], ['m', new MqttHostTransport(room)]];
    for (const [k, t] of this.parts) {
      t.onMessage = (id, m) => this.onMessage(`${k}|${id}`, m);
      t.onConnect = (id) => this.onConnect(`${k}|${id}`);
      t.onDisconnect = (id) => this.onDisconnect(`${k}|${id}`);
      t.onStatus = (s, d) => { this.st[k] = { s, d }; this.emit(); };
    }
  }

  /** Комната открыта, если работает хоть один канал. */
  private emit() {
    const all = Object.values(this.st);
    if (all.some((x) => x.s === 'online')) this.onStatus('online');
    else if (all.some((x) => x.s === 'error')) this.onStatus('error', all.map((x) => x.d).filter(Boolean).join(', '));
    else this.onStatus('starting');
  }

  start() { for (const [, t] of this.parts) t.start(); }
  stop() { for (const [, t] of this.parts) t.stop(); }

  send(connId: string, msg: Msg) {
    const i = connId.indexOf('|');
    this.parts.find(([k]) => k === connId.slice(0, i))?.[1].send(connId.slice(i + 1), msg);
  }

  connections() { return this.parts.flatMap(([k, t]) => t.connections().map((id) => `${k}|${id}`)); }
}

type CT = ClientTransport & { onOpen: () => void; readonly open: boolean; kick(): void };

const PING_EVERY = 4000;
/** Открытый канал молчит дольше этого (нет ни состояния, ни ответа на ping) — переподключаем. */
const SILENT_AFTER = 11000;

/**
 * Телефон шлёт каждое сообщение во все открытые каналы и принимает из любого: если один
 * канал «уснул» (телефон лежал экраном вниз, WebRTC оборвался молча), второй уже доставил.
 * Повторы отсекает ТВ (по mid действия) и телефон (по seq состояния).
 */
export class MultiClientTransport implements ClientTransport {
  private parts: CT[];
  private st = new Map<CT, { s: string; d?: string }>();
  private heard = new Map<CT, number>();
  private timer: any = null;
  onMessage: ClientTransport['onMessage'] = () => {};
  onStatus: ClientTransport['onStatus'] = () => {};
  onOpen: () => void = () => {};

  constructor(room: string) {
    this.parts = [new PeerClientTransport(room), new MqttClientTransport(room)];
    for (const t of this.parts) {
      t.onMessage = (m) => { this.heard.set(t, Date.now()); this.onMessage(m); };
      t.onOpen = () => { this.heard.set(t, Date.now()); this.onStatus('online'); this.onOpen(); };
      t.onStatus = (s, d) => { this.st.set(t, { s, d }); this.emit(); };
    }
  }

  get open() { return this.parts.some((t) => t.open); }

  private emit() {
    if (this.open) { this.onStatus('online'); return; }
    const all = [...this.st.values()];
    const err = all.find((x) => x.s === 'error' || x.s === 'offline');
    this.onStatus(err ? (err.s as any) : 'connecting', all.map((x) => x.d).filter(Boolean).join(', ') || undefined);
  }

  private check = () => {
    const now = Date.now();
    for (const t of this.parts) {
      if (!t.open) continue;
      if (now - (this.heard.get(t) ?? now) > SILENT_AFTER) { this.heard.set(t, now); t.kick(); continue; }
      t.send({ t: 'ping' });
    }
  };

  /** Телефон снова на экране: сразу проверить каналы, а не ждать таймеров переподключения. */
  private visible = () => {
    if (document.visibilityState !== 'visible') return;
    const now = Date.now();
    for (const t of this.parts) {
      // пока экран был выключен, ответы на ping не приходили: даём каналу 3 с ответить, иначе переподключаем
      if (!t.open) t.kick(); else { this.heard.set(t, Math.min(this.heard.get(t) ?? now, now - SILENT_AFTER + 3000)); t.send({ t: 'ping' }); }
    }
    this.onOpen();
  };

  start() {
    for (const t of this.parts) t.start();
    this.timer = setInterval(this.check, PING_EVERY);
    document.addEventListener('visibilitychange', this.visible);
    window.addEventListener('online', this.visible);
  }

  stop() {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.visible);
    window.removeEventListener('online', this.visible);
    for (const t of this.parts) t.stop();
  }

  send(msg: Msg) { for (const t of this.parts) if (t.open) t.send(msg); }
}
