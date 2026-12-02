// Этап 1: WebRTC через PeerJS. Основной экран — хост и единственный источник истины.
import Peer, { type DataConnection } from 'peerjs';
import { peerIdFor, type ClientTransport, type HostTransport, type Msg } from './types';

export class PeerHostTransport implements HostTransport {
  readonly kind = 'peer' as const;
  private peer: Peer | null = null;
  private conns = new Map<string, DataConnection>();
  private stopped = false;
  private retry = 0;
  onMessage: HostTransport['onMessage'] = () => {};
  onConnect: HostTransport['onConnect'] = () => {};
  onDisconnect: HostTransport['onDisconnect'] = () => {};
  onStatus: HostTransport['onStatus'] = () => {};

  constructor(private room: string) {}

  start() {
    this.stopped = false;
    this.onStatus('starting');
    const peer = new Peer(peerIdFor(this.room), { debug: 0 });
    this.peer = peer;
    peer.on('open', () => { this.retry = 0; this.onStatus('online'); });
    peer.on('connection', (c) => this.attach(c));
    peer.on('disconnected', () => { if (!this.stopped) setTimeout(() => peer.destroyed || peer.reconnect(), 1500); });
    peer.on('error', (e: any) => {
      // после перезагрузки вкладки id комнаты может быть ещё «занят» — пробуем снова
      this.onStatus('error', e?.type);
      if (this.stopped) return;
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e?.type)) {
        peer.destroy();
        const wait = Math.min(15000, 1500 * ++this.retry);
        setTimeout(() => !this.stopped && this.start(), wait);
      }
    });
  }

  private attach(c: DataConnection) {
    const id = c.connectionId;
    c.on('open', () => { this.conns.set(id, c); this.onConnect(id); });
    c.on('data', (d) => { if (d && typeof d === 'object') this.onMessage(id, d as Msg); });
    const gone = () => { if (this.conns.delete(id)) this.onDisconnect(id); };
    c.on('close', gone);
    c.on('error', gone);
  }

  send(connId: string, msg: Msg) {
    const c = this.conns.get(connId);
    if (c?.open) c.send(msg);
  }

  connections() { return [...this.conns.keys()]; }

  stop() {
    this.stopped = true;
    this.peer?.destroy();
    this.conns.clear();
  }
}

export class PeerClientTransport implements ClientTransport {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private stopped = false;
  private timer: any = null;
  onMessage: ClientTransport['onMessage'] = () => {};
  onStatus: ClientTransport['onStatus'] = () => {};
  /** вызывается при каждом (пере)подключении — чтобы снова представиться хосту */
  onOpen: () => void = () => {};

  constructor(private room: string) {}

  start() {
    this.stopped = false;
    this.onStatus('connecting');
    const peer = new Peer({ debug: 0 });
    this.peer = peer;
    peer.on('open', () => this.connect());
    peer.on('error', (e: any) => {
      this.onStatus('error', e?.type);
      if (e?.type === 'peer-unavailable') this.later(2500);
      else if (!this.stopped) { peer.destroy(); this.timer = setTimeout(() => this.start(), 3000); }
    });
    peer.on('disconnected', () => { if (!this.stopped && !peer.destroyed) setTimeout(() => peer.reconnect(), 1500); });
  }

  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => !this.stopped && this.connect(), ms);
  }

  private connect() {
    if (!this.peer || this.peer.destroyed) return;
    const c = this.peer.connect(peerIdFor(this.room), { reliable: true });
    this.conn = c;
    c.on('open', () => { this.onStatus('online'); this.onOpen(); });
    c.on('data', (d) => { if (d && typeof d === 'object') this.onMessage(d as Msg); });
    const lost = () => {
      if (this.conn !== c) return;
      this.onStatus('offline');
      this.later(2000);
    };
    c.on('close', lost);
    c.on('error', lost);
  }

  send(msg: Msg) {
    if (this.conn?.open) this.conn.send(msg);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.peer?.destroy();
  }
}
