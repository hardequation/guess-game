// Что видит каждый экран. Ни ТВ, ни телефоны, ни пульт ведущего не видят название/год до открытия (ИЗМ-22).
import type { Card, GameState, HiddenCard } from './types';
import { specialModule } from './specials';

export type PublicState = Omit<GameState, 'deck'> & { deck: never[]; deckLeft: number; deckNext: 'marker' | 'card' | null; viewer: string };

export function hideCard(c: Card | null | undefined): HiddenCard | null {
  if (!c) return null;
  if (c.kind === 'song') return { id: c.id, kind: 'song', spotifyUrl: c.spotifyUrl, lang: c.lang, hidden: true } as HiddenCard;
  if (c.kind === 'event') return { id: c.id, kind: 'event', text: c.text, theme: c.theme, subtheme: c.subtheme, hidden: true } as HiddenCard;
  return { id: c.id, kind: 'video', youtubeId: c.youtubeId, start: c.start, end: c.end, theme: 'video', hidden: true } as HiddenCard;
}

/** viewer: 'tv' | 'host' | id команды */
export function viewFor(s: GameState, viewer: string): PublicState {
  const v: any = structuredClone(s);
  v.viewer = viewer;
  v.deckLeft = s.deck.length;
  v.deckNext = null;
  v.deck = [];
  v.specials = [];
  delete v.rng;
  const t = v.turn;
  if (t) {
    const revealed = s.phase === 'reveal' || (s.phase === 'special' && !!s.turn?.result);
    if (!revealed && t.card) t.card = hideCard(t.card);
    // [ИЗМ-15] год отвечающих скрыт до открытия ответа (видит только сама команда)
    if (t.answer && !revealed && viewer !== t.teamId) {
      t.answer = { slot: t.answer.slot, year: null, hasYear: t.answer.year !== null, hasArtist: !!t.answer.artist, hasTitle: !!t.answer.title };
    }
    if (t.challenge && !revealed && viewer !== t.challenge.by) {
      t.challenge = { ...t.challenge, slot: null, year: null };
    }
    if (t.special) {
      const sp = t.special;
      const open = sp.step === 'result' || sp.step === 'reveal';
      if (!open) {
        if (sp.card) sp.card = hideCard(sp.card);
        if (Array.isArray(sp.cards)) sp.cards = sp.cards.map((c: Card) => hideCard(c));
      }
      specialModule(sp.kind)?.redact?.(sp, viewer, s);
    }
  }
  if (v.finalBet) {
    if (s.phase !== 'final_reveal' && s.phase !== 'end') {
      v.finalBet.card = hideCard(v.finalBet.card);
      for (const id of Object.keys(v.finalBet.bets)) if (id !== viewer) v.finalBet.bets[id] = { hidden: true };
    }
  }
  return v as PublicState;
}
