// Телефон команды и пульт ведущего: подключение к основному экрану, снимок состояния, отправка действий.
import { useSyncExternalStore } from 'react';
import type { PublicState } from '../engine/view';
import { PeerClientTransport } from '../transport/peer';
import { KEYS, load, randomCode, save } from './storage';

export type ClientInfo = { role: 'team' | 'host' | 'guest'; teamId: string | null };

export class ClientGame {
  view: PublicState | null = null;
  you: ClientInfo = { role: 'guest', teamId: null };
  tv: any = {};
  status = 'connecting';
  error = '';
  offset = 0; // tvNow - localNow
  private t: PeerClientTransport;
  private listeners = new Set<() => void>();
  private version = 0;
  private errTimer: any;
  readonly clientId: string;

  constructor(public room: string, public role: 'team' | 'host', public key?: string) {
    this.clientId = load(KEYS.clientId, '') || randomCode(10);
    save(KEYS.clientId, this.clientId);
    this.t = new PeerClientTransport(room);
    this.t.onStatus = (st) => { this.status = st; this.notify(); };
    this.t.onOpen = () => this.hello();
    this.t.onMessage = (m) => {
      if (m.t === 'state') {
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
  }

  private hello() {
    const saved = load<{ teamId: string | null }>(KEYS.client(this.room), { teamId: null });
    this.t.send({ t: 'hello', role: this.role, key: this.key, clientId: this.clientId, teamId: saved.teamId });
  }

  flash(msg: string) {
    this.error = msg;
    clearTimeout(this.errTimer);
    this.errTimer = setTimeout(() => { this.error = ''; this.notify(); }, 4000);
    this.notify();
  }

  send(msg: any) { this.t.send(msg); }
  act(action: any) { this.t.send({ t: 'action', action }); }
  now() { return Date.now() + this.offset; }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getVersion = () => this.version;
  private notify() { this.version++; for (const l of this.listeners) l(); }
}

export function useClient(g: ClientGame) {
  useSyncExternalStore(g.subscribe, g.getVersion);
  return g;
}
