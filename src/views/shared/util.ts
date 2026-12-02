import type { PublicState } from '../../engine/view';
import type { Team } from '../../engine/types';
import { isTrackUrl, trackId } from '../../engine/deck';

export type Send = (a: any) => void;

export const teamOf = (v: PublicState, id: string | null | undefined): Team | undefined => v.teams.find((t) => t.id === id);
export const nameOf = (v: PublicState, id: string | null | undefined) => teamOf(v, id)?.name ?? '';
export const colorOf = (v: PublicState, id: string | null | undefined) => teamOf(v, id)?.color ?? '#fff';

export type SongSource = { url: string; kind: 'track' | 'search' | 'yandex'; trackId: string | null; label: string };

export function songSource(url: string | undefined, qrType?: string): SongSource | null {
  if (!url) return null;
  const kind = qrType === 'yandex_search' || /music\.yandex/.test(url) ? 'yandex' : isTrackUrl(url) ? 'track' : 'search';
  const label = kind === 'track' ? 'Spotify' : kind === 'search' ? 'Поиск в Spotify' : 'Яндекс Музыка';
  return { url, kind, trackId: kind === 'track' ? trackId(url) : null, label };
}

/** Какие песни сейчас на столе (для плеера и QR): обычная карточка, карточка особой, песня в паре. */
export function currentSongs(v: PublicState): SongSource[] {
  const out: SongSource[] = [];
  const add = (c: any) => { if (c?.kind === 'song') { const s = songSource(c.spotifyUrl); if (s) out.push(s); } };
  const t = v.turn;
  if (t?.card) add(t.card);
  const sp = t?.special;
  if (sp) {
    if (sp.card) add(sp.card);
    if (Array.isArray(sp.cards)) sp.cards.forEach(add);
    if (sp.pair) for (const side of [sp.pair.a, sp.pair.b]) if (side.kind === 'song') { const s = songSource(side.qrUrl, side.qrType); if (s) out.push(s); }
  }
  if (v.phase === 'final_bet' || v.phase === 'final_reveal') add(v.finalBet?.card);
  return out;
}

export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
};
