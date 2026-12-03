// Телефон команды и пульт ведущего: подключение к основному экрану, снимок состояния, отправка действий.
import { useSyncExternalStore } from 'react';
import type { PublicState } from '../engine/view';
import { MultiClientTransport } from '../transport/multi';
import { KEYS, load, randomCode, save } from './storage';

export type ClientInfo = { role: 'team' | 'host' | 'guest'; teamId: string | null };

export class ClientGame {
  view: PublicState | null = null;
  you: ClientInfo = { role: 'guest', teamId: null };
  tv: any = {};
  status = 'connecting';
  /** последняя причина сбоя связи (тип ошибки PeerJS или наш таймаут) — для подсказки на экране */
  detail = '';
  error = '';
  offset = 0; // tvNow - localNow
  private t: MultiClientTransport;
  private listeners = new Set<() => void>();
  private version = 0;
  private errTimer: any;
  private helloTimer: any;
  private gotState = false;
  private seq = -1;
  private boot = '';
  /** когда начали подключаться — чтобы через 15 с показать подсказку */
  since = 0;
  readonly clientId: string;

  constructor(public room: string, public role: 'team' | 'host', public key?: string) {
    this.clientId = load(KEYS.clientId, '') || randomCode(10);
    save(KEYS.clientId, this.clientId);
    this.t = new MultiClientTransport(room);
    this.t.onStatus = (st, d) => { this.status = st; if (d) this.detail = d; else if (st === 'online') this.detail = ''; this.notify(); };
    this.t.onOpen = () => this.hello();
    // пока ТВ не прислал состояние — повторяем приветствие (первое могло потеряться)
    // и раз в секунду перерисовываем экран ожидания (подсказка появляется через 15 с)
    let n = 0;
    this.helloTimer = setInterval(() => {
      if (this.gotState) return;
      if (this.status === 'online' && ++n % 3 === 0) this.hello();
      this.notify();
    }, 1000);
    this.since = Date.now();
    this.t.onMessage = (m) => {
      if (m.t === 'state') {
        // тот же снимок или более старый пришёл по второму каналу — пропускаем
        if (typeof m.seq === 'number') {
          if (m.boot === this.boot && m.seq <= this.seq) return;
          this.boot = m.boot; this.seq = m.seq;
        }
        this.gotState = true;
        this.view = m.view;
        this.you = m.you;
        this.tv = m.tv ?? {};
        this.offset = (m.now ?? Date.now()) - Date.now();
        if (role === 'team') save(KEYS.client(room), { teamId: m.you?.teamId ?? null });
        this.notify();
      } else if (m.t === 'error') {
        this.flash(m.msg);
      }
    };
    this.t.start();
    this.keepAwake();
    document.addEventListener('visibilitychange', this.keepAwake);
  }

  /** Не даём экрану телефона гаснуть во время игры: погасший экран рвёт связь, и ход соперника приходит с опозданием. */
  private lock: any = null;
  private keepAwake = () => {
    const wl = (navigator as any).wakeLock;
    if (!wl || document.visibilityState !== 'visible' || (this.lock && !this.lock.released)) return;
    wl.request('screen').then((l: any) => { this.lock = l; }).catch(() => {});
  };

  private hello() {
    const saved = load<{ teamId: string | null }>(KEYS.client(this.room), { teamId: null });
    this.t.send({ t: 'hello', role: this.role, key: this.key, clientId: this.clientId, cid: this.clientId, teamId: saved.teamId });
  }

  /** Сообщение уходит по всем каналам; mid — чтобы ТВ выполнил его один раз. */
  private out(msg: any) { this.t.send({ ...msg, cid: this.clientId, mid: `${this.clientId}.${++this.n}.${Date.now().toString(36)}` }); }
  private n = 0;

  flash(msg: string) {
    this.error = msg;
    clearTimeout(this.errTimer);
    this.errTimer = setTimeout(() => { this.error = ''; this.notify(); }, 4000);
    this.notify();
  }

  stop() {
    clearInterval(this.helloTimer);
    document.removeEventListener('visibilitychange', this.keepAwake);
    this.lock?.release?.().catch?.(() => {});
    this.t.stop();
  }
  send(msg: any) { this.out(msg); }
  act(action: any) { this.out({ t: 'action', action }); }
  now() { return Date.now() + this.offset; }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getVersion = () => this.version;
  private notify() { this.version++; for (const l of this.listeners) l(); }
}

export function useClient(g: ClientGame) {
  useSyncExternalStore(g.subscribe, g.getVersion);
  return g;
}
