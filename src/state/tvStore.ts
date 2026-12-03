// Основной экран — хост партии: держит истинное состояние, применяет действия, рассылает снимки.
import { applyFound } from '../audio/trackFinder';
import { useSyncExternalStore } from 'react';
import { cloneConfig, DEFAULTS, type Config } from '../config/defaults';
import { RuleError } from '../engine/core';
import { initialState, reduce } from '../engine/reducer';
import { cryptoSeed } from '../engine/rng';
import type { Action, Content, GameState } from '../engine/types';
import { viewFor } from '../engine/view';
import { LocalTransport } from '../transport/local';
import { MultiHostTransport } from '../transport/multi';
import type { HostTransport, Msg } from '../transport/types';
import { KEYS, load, randomCode, save } from './storage';

type Client = { role: 'team' | 'host' | 'guest'; teamId: string | null; clientId: string; player?: string };

export type TvExtras = { spotify: string; netStatus: string; netDetail?: string; hostOnline: boolean };

function mergeConfig(saved: any): Config {
  const d = cloneConfig(DEFAULTS);
  const deep = (a: any, b: any) => {
    if (!b || typeof b !== 'object') return a;
    for (const k of Object.keys(a)) {
      if (!(k in b)) continue;
      if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deep(a[k], b[k]);
      else a[k] = b[k];
    }
    return a;
  };
  const c = deep(d, saved) as Config;
  // 04.12.2026: вызывающие теперь выбирают ещё и место — старых 12 секунд мало
  if (c.challenge.yearInputSeconds < DEFAULTS.challenge.yearInputSeconds) c.challenge.yearInputSeconds = DEFAULTS.challenge.yearInputSeconds;
  return c;
}

export class TvGame {
  state: GameState;
  content: Content;
  hostKey: string;
  transport: HostTransport | null = null;
  clients = new Map<string, Client>();
  /** Номер рассылки состояния: телефон отбрасывает устаревшие снимки, пришедшие по второму каналу позже. */
  private stateSeq = 0;
  private readonly boot = Math.random().toString(36).slice(2, 8);
  /** Недавние id сообщений: телефон шлёт каждое действие по обоим каналам, выполняем один раз. */
  private seenMids = new Set<string>();
  /** Устройства, а не соединения: телефон держит связь по двум каналам. */
  connectedCount() { return new Set([...this.clients].map(([k, c]) => c.clientId || k)).size; }
  extras: TvExtras = { spotify: 'off', netStatus: 'offline', hostOnline: false };
  lastError = '';
  private listeners = new Set<() => void>();
  private timer: any = null;
  private version = 0;

  constructor(content: Content) {
    this.content = content;
    applyFound(content.songs); // ссылки на треки, найденные через Spotify (ИЗМ-19)
    this.hostKey = load(KEYS.hostKey, '') || randomCode(8);
    save(KEYS.hostKey, this.hostKey);
    const saved = load<GameState | null>(KEYS.game, null);
    if (saved && saved.v === 1 && saved.room) {
      this.state = { ...saved, config: mergeConfig(saved.config) };
    } else {
      const room = load(KEYS.room, '') || randomCode(4);
      this.state = initialState(room, mergeConfig(load(KEYS.config, null)));
    }
    save(KEYS.room, this.state.room);
    const hist = load(KEYS.history, { cards: [], blitz: [], pairs: [] });
    this.state.history = hist;
  }

  // ---------- подписка для React ----------
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getVersion = () => this.version;
  private notify() { this.version++; for (const l of this.listeners) l(); }

  // ---------- сеть ----------
  startNetwork() {
    this.transport?.stop();
    const t: HostTransport = this.state.mode === 'single' ? new LocalTransport() : new MultiHostTransport(this.state.room);
    let busy = 0;
    t.onStatus = (st, d) => {
      this.extras.netStatus = d === 'local' ? 'local' : st;
      this.extras.netDetail = st === 'online' ? '' : d ?? this.extras.netDetail;
      // id комнаты занят (старая вкладка ещё «держит» его на сервере): в лобби проще взять новый код
      if (d === 'unavailable-id' && ++busy >= 3 && this.state.phase === 'lobby') { this.changeRoom(); return; }
      this.notify();
    };
    t.onConnect = (id) => { this.clients.set(id, { role: 'guest', teamId: null, clientId: '' }); this.notify(); };
    t.onDisconnect = (id) => { this.clients.delete(id); this.syncOnline(); };
    t.onMessage = (id, m) => this.onClientMessage(id, m);
    this.transport = t;
    t.start();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 250);
  }

  stop() {
    clearInterval(this.timer);
    this.transport?.stop();
  }

  private tick() {
    const s = this.state, t = s.turn, now = Date.now();
    const due =
      (s.phase === 'challenge' && t && ((!t.challenge && t.challengeDeadline && now >= t.challengeDeadline) ||
        (t.challenge && !t.challenge.confirmed && !t.challenge.late && now >= t.challenge.deadline))) ||
      (s.phase === 'special' && t?.special?.deadline && now >= t.special.deadline);
    if (due) this.dispatch({ type: 'TIMEOUT', by: 'host' });
  }

  private syncOnline() {
    const online: Record<string, number> = {};
    let host = false;
    const counted = new Set<string>();
    for (const [k, c] of this.clients) {
      const dev = c.clientId || k;
      if (c.role === 'team' && c.teamId && !counted.has(dev)) { counted.add(dev); online[c.teamId] = (online[c.teamId] ?? 0) + 1; }
      if (c.role === 'host') host = true;
    }
    this.extras.hostOnline = host;
    const changed = this.state.teams.some((t) => (online[t.id] ?? 0) !== t.online);
    if (changed) this.dispatch({ type: 'SET_ONLINE', by: 'host', online });
    else this.notify();
  }

  private onClientMessage(id: string, m: Msg) {
    let c = this.clients.get(id);
    if (!c) { c = { role: 'guest', teamId: null, clientId: '' }; this.clients.set(id, c); }
    const reply = (msg: Msg) => this.transport?.send(id, msg);
    // то же устройство по второму каналу: берём уже известную роль и команду
    if (!c.clientId && m.cid) { c.clientId = String(m.cid); this.adopt(id); }
    if (m.mid) {
      const mid = String(m.mid);
      if (this.seenMids.has(mid)) return;
      this.seenMids.add(mid);
      if (this.seenMids.size > 300) this.seenMids.delete(this.seenMids.values().next().value!);
    }
    try {
      switch (m.t) {
        case 'hello': {
          c.clientId = String(m.clientId ?? m.cid ?? '');
          if (m.role === 'host') {
            if (m.key !== this.hostKey) { reply({ t: 'error', msg: 'Неверный ключ пульта ведущего' }); return; }
            c.role = 'host';
          } else {
            c.role = 'team';
            const valid = (x: any) => !!x && this.state.teams.some((t) => t.id === x);
            c.teamId = valid(m.teamId) ? m.teamId : null;
            if (!c.teamId) this.adopt(id);
          }
          this.syncOnline();
          this.sendState(id);
          return;
        }
        case 'create_team': {
          const teamId = `t${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
          const err = this.dispatch({ type: 'ADD_TEAM', by: 'host', id: teamId, name: m.name, player: m.player });
          if (err) { reply({ t: 'error', msg: err }); return; }
          c.role = 'team'; c.teamId = teamId; c.player = m.player;
          this.share(id);
          this.syncOnline();
          this.sendState(id);
          return;
        }
        case 'join_team': {
          const err = this.dispatch({ type: 'JOIN_TEAM', by: 'host', teamId: m.teamId, player: m.player });
          if (err) { reply({ t: 'error', msg: err }); return; }
          c.role = 'team'; c.teamId = m.teamId; c.player = m.player;
          this.share(id);
          this.syncOnline();
          this.sendState(id);
          return;
        }
        case 'leave_team':
          c.teamId = null;
          this.share(id);
          this.syncOnline();
          this.sendState(id);
          return;
        case 'action': {
          const a = { ...(m.action ?? {}) } as Action;
          if (c.role === 'host') a.by = 'host';
          else if (c.teamId) a.by = c.teamId;
          else { reply({ t: 'error', msg: 'Сначала выберите команду' }); return; }
          if (a.type === 'START_GAME' && !a.seed) a.seed = cryptoSeed();
          const err = this.dispatch(a);
          if (err) reply({ t: 'error', msg: err });
          return;
        }
        case 'ping':
          reply({ t: 'pong', now: Date.now() });
          return;
      }
    } catch (e) {
      reply({ t: 'error', msg: String((e as Error)?.message ?? e) });
    }
  }

  /** Другие соединения того же телефона (PeerJS и MQTT). */
  private siblings(id: string) {
    const c = this.clients.get(id);
    return c?.clientId ? [...this.clients].filter(([k, x]) => k !== id && x.clientId === c.clientId) : [];
  }

  /** Новое соединение телефона берёт роль и команду у его другого соединения. */
  private adopt(id: string) {
    const c = this.clients.get(id)!;
    const sib = this.siblings(id).find(([, x]) => x.role !== 'guest');
    if (sib && c.role !== 'host') { c.role = sib[1].role; c.teamId = sib[1].teamId; c.player = sib[1].player; }
  }

  /** Команда телефона сменилась — то же на всех его соединениях. */
  private share(id: string) {
    const c = this.clients.get(id)!;
    for (const [k, x] of this.siblings(id)) { x.role = c.role; x.teamId = c.teamId; x.player = c.player; this.sendState(k); }
  }

  private sendState(id: string, fresh = true) {
    if (fresh) this.stateSeq++;
    let c = this.clients.get(id);
    if (!c) { c = { role: 'guest', teamId: null, clientId: '' }; this.clients.set(id, c); }
    const viewer = c.role === 'host' ? 'host' : c.teamId ?? 'guest';
    this.transport?.send(id, {
      t: 'state', view: viewFor(this.state, viewer), now: Date.now(), seq: this.stateSeq, boot: this.boot,
      you: { role: c.role, teamId: c.teamId }, tv: this.extras,
    });
  }

  broadcast() {
    if (!this.transport || this.transport.kind === 'local') return;
    this.stateSeq++;
    for (const id of this.transport.connections()) this.sendState(id, false);
  }

  // ---------- действия ----------
  /** Возвращает текст ошибки или '' */
  dispatch(a: Action): string {
    try {
      if (a.type === 'START_GAME') {
        a.seed ??= cryptoSeed();
        this.prepareHistory();
      }
      const before = this.state;
      this.state = reduce(this.state, a, { now: Date.now(), content: this.content });
      this.afterChange(before);
      this.lastError = '';
      return '';
    } catch (e) {
      const msg = e instanceof RuleError ? e.message : String((e as Error)?.message ?? e);
      if (!(e instanceof RuleError)) console.error(e);
      this.lastError = msg;
      this.notify();
      return msg;
    }
  }

  private prepareHistory() {
    // банк пройден почти целиком — начинаем круг заново
    const h = this.state.history;
    const bank = this.content.songs.length + this.content.events.length;
    if (h.cards.length > bank * 0.85) h.cards = [];
    if (h.blitz.length > this.content.blitz.length * 0.85) h.blitz = [];
    if (h.pairs.length > this.content.beforeAfter.length * 0.85) h.pairs = [];
  }

  private afterChange(before: GameState) {
    const s = this.state;
    if (before.mode !== s.mode) this.startNetwork();
    if (s.used !== before.used) {
      const h = s.history;
      const merge = (a: string[], b: string[]) => [...new Set([...a, ...b])];
      s.history = { cards: merge(h.cards, s.used.cards), blitz: merge(h.blitz, s.used.blitz), pairs: merge(h.pairs, s.used.pairs) };
      save(KEYS.history, s.history);
    }
    if (s.phase === 'lobby') save(KEYS.config, s.config);
    save(KEYS.game, s);
    this.broadcast();
    this.notify();
  }

  /** Новый код комнаты без сброса лобби (QR на экране обновится). */
  private changeRoom() {
    const room = randomCode(4);
    save(KEYS.room, room);
    this.state = { ...this.state, room };
    save(KEYS.game, this.state);
    this.startNetwork();
    this.notify();
  }

  /** Полный сброс: новая комната, без команд */
  resetAll() {
    const room = randomCode(4);
    save(KEYS.room, room);
    const fresh = initialState(room, this.state.config);
    fresh.history = this.state.history;
    fresh.mode = this.state.mode;
    this.state = fresh;
    save(KEYS.game, fresh);
    this.startNetwork();
    this.notify();
  }

  setSpotifyStatus(st: string) {
    if (this.extras.spotify === st) return;
    this.extras.spotify = st;
    this.broadcast();
    this.notify();
  }
}

let game: TvGame | null = null;
export function getTvGame(content: Content) {
  game ??= new TvGame(content);
  return game;
}

export function useTv(g: TvGame) {
  useSyncExternalStore(g.subscribe, g.getVersion);
  return g;
}
