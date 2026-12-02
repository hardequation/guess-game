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

type CT = ClientTransport & { onOpen: () => void; readonly open: boolean };

export class MultiClientTransport implements ClientTransport {
  private parts: CT[];
  private active: CT | null = null;
  private st = new Map<CT, { s: string; d?: string }>();
  onMessage: ClientTransport['onMessage'] = () => {};
  onStatus: ClientTransport['onStatus'] = () => {};
  onOpen: () => void = () => {};

  constructor(room: string) {
    this.parts = [new PeerClientTransport(room), new MqttClientTransport(room)];
    for (const t of this.parts) {
      t.onMessage = (m) => { if (t === this.active) this.onMessage(m); };
      t.onOpen = () => {
        // переключаемся, только если активного канала нет или он закрылся
        if (this.active && this.active !== t && this.active.open) return;
        this.active = t;
        this.onStatus('online');
        this.onOpen();
      };
      t.onStatus = (s, d) => {
        this.st.set(t, { s, d });
        if (t === this.active && s !== 'online') {
          const other = this.parts.find((x) => x !== t && x.open);
          if (other) { this.active = other; this.onStatus('online'); this.onOpen(); return; }
          this.active = null;
        }
        if (!this.active) {
          const all = [...this.st.values()];
          const err = all.find((x) => x.s === 'error' || x.s === 'offline');
          this.onStatus(err ? (err.s as any) : 'connecting', all.map((x) => x.d).filter(Boolean).join(', ') || undefined);
        }
      };
    }
  }

  start() { for (const t of this.parts) t.start(); }
  stop() { for (const t of this.parts) t.stop(); }
  send(msg: Msg) { this.active?.send(msg); }
}
