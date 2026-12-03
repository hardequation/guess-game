// Этап 1: WebRTC через PeerJS. Основной экран — хост и единственный источник истины.
import Peer, { type DataConnection } from 'peerjs';
import { peerIdFor, type ClientTransport, type HostTransport, type Msg } from './types';

// STUN-серверы помогают телефону и ТВ найти друг друга через NAT. Если сеть их не пропускает
// (мобильный интернет + домашний Wi-Fi за строгим NAT), нужен TURN: задайте VITE_TURN_URL,
// VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL при сборке.
const env = (import.meta as any).env ?? {};
const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  ...(env.VITE_TURN_URL ? [{ urls: String(env.VITE_TURN_URL).split(','), username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }] : []),
];
// Свой сервер комнат (по умолчанию — публичный 0.peerjs.com): VITE_PEER_HOST, VITE_PEER_PORT, VITE_PEER_PATH.
const SERVER = env.VITE_PEER_HOST
  ? { host: String(env.VITE_PEER_HOST), port: Number(env.VITE_PEER_PORT || 443), path: String(env.VITE_PEER_PATH || '/'), secure: env.VITE_PEER_SECURE !== 'false' }
  : {};
const PEER_OPTS = { debug: 0, ...SERVER, config: { iceServers: ICE } };
/** Сколько ждём сервер комнат и канал к ТВ, прежде чем начать заново. */
const OPEN_TIMEOUT = 10000;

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
    const peer = new Peer(peerIdFor(this.room), PEER_OPTS);
    this.peer = peer;
    // закрываем id комнаты при уходе со страницы, чтобы после перезагрузки он не был «занят»
    const bye = () => peer.destroy();
    window.addEventListener('pagehide', bye, { once: true });
    peer.on('open', () => { this.retry = 0; this.onStatus('online'); });
    peer.on('connection', (c) => this.attach(c));
    peer.on('disconnected', () => { if (!this.stopped) setTimeout(() => peer.destroyed || peer.reconnect(), 1500); });
    peer.on('error', (e: any) => {
      // после перезагрузки вкладки id комнаты может быть ещё «занят» — пробуем снова
      this.onStatus('error', e?.type);
      if (this.stopped) return;
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e?.type)) {
        peer.destroy();
        const wait = Math.min(8000, 1000 * ++this.retry);
        setTimeout(() => !this.stopped && this.start(), wait);
      }
    });
  }

  private attach(c: DataConnection) {
    const id = c.connectionId;
    c.on('open', () => { if (!this.conns.has(id)) { this.conns.set(id, c); this.onConnect(id); } });
    c.on('data', (d) => {
      // данные могут прийти раньше события open на стороне ТВ — регистрируем соединение сразу
      if (!this.conns.has(id)) { this.conns.set(id, c); this.onConnect(id); }
      if (d && typeof d === 'object') this.onMessage(id, d as Msg);
    });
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
    const peer = new Peer(PEER_OPTS);
    this.peer = peer;
    // сервер комнат не ответил — начинаем заново, а не висим
    const guard = setTimeout(() => { if (!peer.open && !this.stopped) this.restart('server-timeout'); }, OPEN_TIMEOUT);
    peer.on('open', () => { clearTimeout(guard); this.connect(); });
    peer.on('error', (e: any) => {
      this.onStatus('error', e?.type);
      if (e?.type === 'peer-unavailable') this.later(2500);
      else if (!this.stopped) this.restart(e?.type);
    });
    peer.on('disconnected', () => { setTimeout(() => { if (!this.stopped && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch { /* уже уничтожен */ } }, 1500); });
  }

  private restart(reason?: string) {
    this.onStatus('error', reason);
    this.peer?.destroy();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => !this.stopped && this.start(), 1500);
  }

  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => !this.stopped && this.connect(), ms);
  }

  private connect() {
    if (!this.peer || this.peer.destroyed) return;
    try { this.conn?.close(); } catch { /* уже закрыто */ }
    const c = this.peer.connect(peerIdFor(this.room), { reliable: true });
    this.conn = c;
    // канал к ТВ не открылся (WebRTC не пробился через сеть) — пробуем снова
    const guard = setTimeout(() => {
      if (this.conn !== c || c.open || this.stopped) return;
      this.onStatus('error', 'connect-timeout');
      c.close();
      this.later(500);
    }, OPEN_TIMEOUT);
    c.on('open', () => { clearTimeout(guard); this.onStatus('online'); this.onOpen(); });
    c.on('data', (d) => { if (d && typeof d === 'object') this.onMessage(d as Msg); });
    const lost = () => {
      if (this.conn !== c) return;
      this.onStatus('offline');
      this.later(2000);
    };
    c.on('close', lost);
    c.on('error', lost);
  }

  get open() { return !!this.conn?.open; }

  /** Переподключиться сейчас: канал молчит или телефон проснулся. */
  kick() {
    if (this.stopped) return;
    const p = this.peer;
    if (!p || p.destroyed) { this.restart('wake'); return; }
    if (p.disconnected) { try { p.reconnect(); } catch { this.restart('wake'); } return; }
    if (this.conn?.open) this.onStatus('offline');
    this.later(0);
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
