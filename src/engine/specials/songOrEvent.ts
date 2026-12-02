// «Песня или событие» — «Что было раньше?» (ИЗМ-04…06): пара из банка, ответ А/Б, +20.
import type { BeforeAfterPair, Ctx, GameState } from '../types';
import type { SpecialModule } from './types';
import { assert, isAdult } from '../core';
import { next, pick } from '../rng';
import { deckTexts } from '../deck';
import { normalize } from '../text';
import { F, finish, requireActor, requireStep } from './common';

export function pickPair(s: GameState, ctx: Ctx): BeforeAfterPair | null {
  const songsById = new Map(ctx.content.songs.map((x) => [x.id, x]));
  const usedSongs = new Set(s.used.songs);
  const texts = new Set(deckTexts([...s.deck, ...s.teams.flatMap((t) => t.timeline)]).map(normalize));
  const used = new Set(s.used.pairs);
  const hist = new Set(s.history.pairs);
  const ok = (p: BeforeAfterPair) => {
    if (used.has(p.id)) return false;
    for (const side of [p.a, p.b]) {
      if (side.kind === 'song') {
        if (side.songId && usedSongs.has(side.songId)) return false;
        const song = side.songId ? songsById.get(side.songId) : undefined;
        if (song?.explicit && !isAdult(s)) return false;
      } else if (texts.has(normalize(side.text))) return false;
    }
    return p.a.year !== p.b.year;
  };
  const all = ctx.content.beforeAfter.filter(ok);
  const wantEE = next(s) < s.config.songOrEvent.eventEventShare;
  const fmt = (f: BeforeAfterPair['format']) => all.filter((p) => p.format === f);
  const order = wantEE ? [fmt('event_event'), fmt('song_event')] : [fmt('song_event'), fmt('event_event')];
  for (const pool of order) {
    const fresh = pool.filter((p) => !hist.has(p.id));
    if (fresh.length) return pick(s, fresh);
    if (pool.length) return pick(s, pool);
  }
  return null;
}

export const songOrEvent: SpecialModule = {
  kind: 'songOrEvent',
  name: 'Песня или событие',
  rule: 'Что было раньше — А или Б? Верно — +20.',
  start(s, ctx) {
    const pair = pickPair(s, ctx);
    if (pair) {
      s.used.pairs.push(pair.id);
      for (const side of [pair.a, pair.b]) if (side.kind === 'song' && side.songId) s.used.songs.push(side.songId);
    }
    const sec = s.config.songOrEvent.answerSeconds;
    return { kind: 'songOrEvent', step: pair ? 'answer' : 'empty', pair, choice: null, deadline: pair && sec > 0 ? ctx.now + sec * 1000 : null };
  },
  act(s, sp, a) {
    const active = s.turn!.teamId;
    if (a.op === 'pick') {
      requireStep(sp, 'answer'); requireActor(a, active);
      assert(a.choice === 'a' || a.choice === 'b', 'Выберите А или Б');
      sp.choice = a.choice;
      sp.deadline = null;
      const p: BeforeAfterPair = sp.pair;
      const earlier = p.a.year < p.b.year ? 'a' : 'b';
      const ok = sp.choice === earlier;
      const pts = ok ? s.config.songOrEvent.reward * F(s) : 0;
      finish(s, sp, {
        deltas: { [active]: pts },
        headline: ok ? 'ВЕРНО!' : 'МИМО!',
        verdict: ok ? 'correct' : 'wrong',
        lines: [
          { label: `А — ${p.a.text}`, pts: p.a.year, ok: earlier === 'a' },
          { label: `Б — ${p.b.text}`, pts: p.b.year, ok: earlier === 'b' },
          { label: 'Итог', pts: pts ? `+${pts}` : '0', ok },
        ],
      });
      return;
    }
    if (a.op === 'skip') {
      assert(a.by === 'host', 'Только ведущий');
      finish(s, sp, { headline: 'Пары закончились', lines: [] });
      return;
    }
    assert(false, 'Неизвестное действие');
  },
  timeout(s, sp) {
    if (sp.step !== 'answer') return;
    sp.deadline = null;
    finish(s, sp, { headline: 'ВРЕМЯ ВЫШЛО', verdict: 'wrong', lines: [{ label: 'Ответа нет', pts: '0', ok: false }] });
  },
  redact(sp) {
    if (sp.step === 'result' || !sp.pair) return;
    const p = { ...sp.pair, a: { ...sp.pair.a }, b: { ...sp.pair.b } };
    delete p.a.year; delete p.b.year; delete p.hostComment;
    if (p.a.kind === 'song') { p.a.text = ''; delete p.a.songId; }
    if (p.b.kind === 'song') { p.b.text = ''; delete p.b.songId; }
    sp.pair = p;
  },
};
