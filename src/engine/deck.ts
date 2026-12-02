// Сборка колоды партии (ТЗ §6, ИЗМ-10…13, ИЗМ-18, ИЗМ-22).
import type { Config } from '../config/defaults';
import type { Card, Content, DeckItem, EventCard, Song, SpecialKind, Theme, VideoCard } from './types';
import { int, sample, shuffle, type RngHolder } from './rng';

export type DeckOptions = {
  config: Config;
  teams: number;
  adult: boolean;                      // комментатор 18+ — песни с матом разрешены
  exclude: Set<string>;                // уже сыгранные в этой партии
  history: Set<string>;                // сыгранные в прошлых партиях
};

export type DeckPlan = {
  total: number; markers: number; songs: number; events: number;
  ru: number; foreign: number;
  themes: Record<Theme, number>;
};

export function isTrackUrl(url: string | undefined): boolean {
  return !!url && /open\.spotify\.com\/(intl-[a-z]+\/)?track\//.test(url);
}

export function trackId(url: string | undefined): string | null {
  const m = url?.match(/track\/([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}

export function deckSize(cfg: Config, teams: number): number {
  return cfg.deck.exactSize > 0 ? cfg.deck.exactSize : teams * cfg.deck.turnsPerTeam;
}

export function finalRoundLength(cfg: Config, teams: number): number {
  return cfg.final.roundLength > 0 ? cfg.final.roundLength : teams;
}

/** Распределение целого n по долям методом наибольшего остатка */
export function apportion<K extends string>(n: number, shares: Record<K, number>): Record<K, number> {
  const keys = Object.keys(shares) as K[];
  const sum = keys.reduce((s, k) => s + Math.max(0, shares[k]), 0) || 1;
  const raw = keys.map((k) => ({ k, v: (n * Math.max(0, shares[k])) / sum }));
  const out = {} as Record<K, number>;
  let used = 0;
  for (const r of raw) { out[r.k] = Math.floor(r.v); used += out[r.k]; }
  raw.sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)));
  for (let i = 0; used < n && i < raw.length; i++, used++) out[raw[i].k]++;
  return out;
}

export function planDeck(cfg: Config, teams: number, hasVideos: boolean): DeckPlan {
  const total = deckSize(cfg, teams);
  const finalLen = Math.min(finalRoundLength(cfg, teams), total);
  const markers = Math.min(Math.round(total * cfg.deck.specialShare), Math.max(0, total - finalLen));
  const rest = total - markers;
  const songs = Math.round(rest * cfg.deck.songShare);
  const events = rest - songs;
  const foreign = cfg.deck.foreignEnabled ? Math.round(songs * cfg.deck.foreignShare) : 0;
  const shares = { ...cfg.deck.themeShare };
  if (!hasVideos) shares.video = 0;
  const themes = apportion(events, shares);
  return { total, markers, songs, events, ru: songs - foreign, foreign, themes };
}

export function songAllowed(s: Song, cfg: Config, adult: boolean): boolean {
  if (!s.yearVerified) return false;
  if (s.explicit && !adult) return false;
  if (s.lang === 'foreign' && !cfg.deck.foreignEnabled) return false;
  if (cfg.deck.tiers.length && !cfg.deck.tiers.includes(s.tier)) return false;
  if (cfg.deck.decades.length && !cfg.deck.decades.includes(Math.floor(s.year / 10) * 10)) return false;
  if (cfg.music.mode === 'in_game' && cfg.music.inGameTrackOnly && !isTrackUrl(s.spotifyUrl)) return false;
  return true;
}

export function eventAllowed(e: EventCard | VideoCard): boolean {
  return e.yearVerified && e.year >= 1900;
}

/** Выбор k карточек из пула: сначала из тех, что ещё не играли в прошлых партиях. */
function drawFrom<T extends Card>(h: RngHolder, pool: T[], k: number, opt: DeckOptions): { picked: T[]; reset: boolean } {
  const fresh = pool.filter((c) => !opt.exclude.has(c.id) && !opt.history.has(c.id));
  if (fresh.length >= k) return { picked: sample(h, fresh, k), reset: false };
  // банк пройден целиком — добираем из уже сыгранных раньше
  const rest = pool.filter((c) => !opt.exclude.has(c.id) && opt.history.has(c.id));
  return { picked: [...fresh, ...sample(h, rest, k - fresh.length)], reset: true };
}

export type BuiltDeck = { deck: DeckItem[]; plan: DeckPlan; warnings: string[]; historyReset: boolean };

export function buildDeck(h: RngHolder, content: Content, opt: DeckOptions): BuiltDeck {
  const cfg = opt.config;
  const plan = planDeck(cfg, opt.teams, content.videos.length > 0);
  const warnings: string[] = [];
  let reset = false;

  const songs = content.songs.filter((s) => songAllowed(s, cfg, opt.adult));
  const ruPool = songs.filter((s) => s.lang === 'ru');
  const fPool = songs.filter((s) => s.lang === 'foreign');

  let foreignNeed = plan.foreign;
  const fAvail = fPool.filter((s) => !opt.exclude.has(s.id)).length;
  if (fAvail < foreignNeed) {
    warnings.push(`Зарубежных песен не хватает: нужно ${foreignNeed}, есть ${fAvail}. Недостающие места заняли русские песни.`);
    foreignNeed = fAvail;
  }
  const f = drawFrom(h, fPool, foreignNeed, opt);
  const ru = drawFrom(h, ruPool, plan.songs - f.picked.length, opt);
  reset ||= f.reset || ru.reset;
  if (f.picked.length + ru.picked.length < plan.songs) {
    warnings.push(`Песен в банке не хватает: нужно ${plan.songs}, есть ${f.picked.length + ru.picked.length}. Уменьшите колоду или ослабьте фильтры.`);
  }

  const evs: Card[] = [];
  for (const theme of ['pop', 'sport', 'history', 'video'] as Theme[]) {
    const need = plan.themes[theme];
    if (!need) continue;
    const pool: Card[] = theme === 'video'
      ? content.videos.filter(eventAllowed)
      : content.events.filter((e) => e.theme === theme && eventAllowed(e));
    const r = drawFrom(h, pool, need, opt);
    reset ||= r.reset;
    if (r.picked.length < need) warnings.push(`Событий темы «${THEME_NAMES[theme]}» не хватает: нужно ${need}, есть ${r.picked.length}.`);
    evs.push(...r.picked);
  }

  const markers: DeckItem[] = Array.from({ length: plan.markers }, (_, i) => ({ kind: 'marker' as const, id: `★${i + 1}` }));
  const deck: DeckItem[] = shuffle(h, [...f.picked, ...ru.picked, ...evs, ...markers]);
  enforceFinalZone(h, deck, finalRoundLength(cfg, opt.teams));
  return { deck, plan, warnings, historyReset: reset };
}

/** В последних N позициях колоды (финальный круг) нет маркеров ★. Колода тянется с начала массива. */
export function enforceFinalZone(h: RngHolder, deck: DeckItem[], n: number) {
  const start = Math.max(0, deck.length - n);
  for (let i = start; i < deck.length; i++) {
    if (deck[i].kind !== 'marker') continue;
    const candidates = [];
    for (let j = 0; j < start; j++) if (deck[j].kind !== 'marker') candidates.push(j);
    if (!candidates.length) { deck.splice(i, 1); i--; continue; }
    const j = candidates[int(h, candidates.length)];
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

export function buildSpecialPile(h: RngHolder, cfg: Config, kinds: SpecialKind[]): SpecialKind[] {
  const pile: SpecialKind[] = [];
  for (const k of kinds) for (let i = 0; i < (cfg.special.copies[k] ?? 0); i++) pile.push(k);
  return shuffle(h, pile);
}

/** Карточка из банка сверх колоды (стартовые карточки, добор для особых, последняя ставка). */
export function drawExtraCard(
  h: RngHolder, content: Content, cfg: Config, adult: boolean,
  exclude: Set<string>, history: Set<string>, kind?: 'song' | 'event',
): Card | null {
  const wantSong = kind ? kind === 'song' : nextShare(h) < cfg.deck.songShare;
  const songs = content.songs.filter((s) => songAllowed(s, cfg, adult) && (s.lang === 'ru' || cfg.deck.foreignEnabled));
  const events: Card[] = [...content.events.filter(eventAllowed)];
  const pools = wantSong ? [songs, events] : [events, songs];
  for (const pool of pools) {
    const fresh = pool.filter((c) => !exclude.has(c.id) && !history.has(c.id));
    const any = fresh.length ? fresh : pool.filter((c) => !exclude.has(c.id));
    if (any.length) return any[int(h, any.length)];
  }
  return null;
}

function nextShare(h: RngHolder) {
  return int(h, 1000) / 1000;
}

export const THEME_NAMES: Record<Theme, string> = { pop: 'Поп-культура', sport: 'Спорт', history: 'История', video: 'Видео' };

/** Все тексты карточек колоды — для исключения вопросов Блица и пар «Что было раньше?». */
export function deckTexts(items: (DeckItem | Card)[]): string[] {
  const out: string[] = [];
  for (const c of items) {
    if (c.kind === 'song') out.push(`${c.artist} ${c.title}`);
    else if (c.kind === 'event') out.push(c.text);
    else if (c.kind === 'video') out.push(c.caption);
  }
  return out;
}
