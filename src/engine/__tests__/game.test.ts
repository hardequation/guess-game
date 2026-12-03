import { describe, expect, it } from 'vitest';
import { DEFAULTS, cloneConfig } from '../../config/defaults';
import { initialState, reduce } from '../reducer';
import type { Action, Card, GameState, SpecialKind } from '../types';
import { specialModule } from '../specials';
import { viewFor } from '../view';
import { slotYearRange, isSlotCorrect } from '../timeline';
import { unionSplit } from '../specials/union';
import { ev, realContent } from './helpers';

const content = realContent();
let clock = 1_000_000;
const ctx = () => ({ now: clock, content });
const act = (s: GameState, a: Action) => reduce(s, a, ctx());
const H = (type: string, extra: any = {}) => ({ type, by: 'host', ...extra });

function started(teams = 3, tweak?: (c: ReturnType<typeof cloneConfig>) => void, seed = 42) {
  const cfg = cloneConfig(DEFAULTS);
  cfg.modifier.frequency = 'rare';
  cfg.modifier.probability.rare = 0;
  tweak?.(cfg);
  let s = initialState('TEST', cfg);
  for (let i = 0; i < teams; i++) s = act(s, H('ADD_TEAM', { name: `Команда ${i + 1}`, id: `T${i + 1}` }));
  return act(s, H('START_GAME', { seed }));
}

/** Поставить особую карточку в текущий ход */
function withSpecial(s: GameState, kind: SpecialKind, scores: Record<string, number> = {}): GameState {
  const x = structuredClone(s);
  for (const t of x.teams) t.score = scores[t.id] ?? 50;
  x.phase = 'special';
  x.turn!.card = null;
  x.turn!.special = specialModule(kind).start(x, ctx());
  return x;
}

function setTimeline(s: GameState, teamId: string, years: number[]) {
  s.teams.find((t) => t.id === teamId)!.timeline = years.map(ev);
}

function rightSlot(timeline: Card[], year: number) {
  for (let i = 0; i <= timeline.length; i++) if (isSlotCorrect(timeline, i, year)) return i;
  return 0;
}
function wrongSlot(timeline: Card[], year: number) {
  for (let i = 0; i <= timeline.length; i++) if (!isSlotCorrect(timeline, i, year)) return i;
  return -1;
}

describe('ход и машина состояний', () => {
  it('старт: каждая команда получает открытую карточку, счёт 0', () => {
    const s = started(4);
    expect(s.teams.every((t) => t.timeline.length === 1 && t.score === 0)).toBe(true);
    expect(s.deckTotal).toBe(36);
    expect(['play', 'special']).toContain(s.phase);
  });

  it('ответ → окно вызова → вызов → год → открытие → следующий ход', () => {
    let s = started(3);
    while (s.phase !== 'play') s = { ...s, deck: s.deck.slice(1) } as GameState, s = act({ ...s, phase: 'reveal', turn: { ...s.turn!, result: { deltas: {}, cards: [], burned: [], lines: [], headline: '', verdict: 'neutral', comment: null } } }, H('NEXT'));
    const A = s.turn!.teamId;
    const card = s.turn!.card!;
    const tl = s.teams.find((t) => t.id === A)!.timeline;
    const slot = rightSlot(tl, card.year);
    s = act(s, { type: 'ANSWER', by: A, answer: { slot, year: card.year } });
    expect(s.phase).toBe('challenge');
    // год отвечающих скрыт от других (ИЗМ-15)
    const other = s.order.find((x) => x !== A)!;
    expect(viewFor(s, other).turn!.answer!.year).toBeNull();
    expect(viewFor(s, 'tv').turn!.card).toMatchObject({ hidden: true });
    expect((viewFor(s, 'host').turn!.card as any).year).toBeUndefined();
    s = act(s, { type: 'CHALLENGE', by: other });
    expect(() => act(s, { type: 'CHALLENGE', by: s.order.find((x) => x !== A && x !== other)! })).toThrow();
    // вызов без диапазона не принимается; берём неверный диапазон и год в нём
    expect(() => act(s, { type: 'CHALLENGE_YEAR', by: other, year: card.year })).toThrow();
    const cs = slot === 0 ? 1 : 0;
    const [lo] = slotYearRange(tl, cs, s.config.yearRange.min, s.config.yearRange.max);
    expect(() => act(s, { type: 'CHALLENGE_YEAR', by: other, slot: cs, year: lo - 1 })).toThrow();
    s = act(s, { type: 'CHALLENGE_YEAR', by: other, slot: cs, year: lo });
    expect(viewFor(s, A).turn!.challenge!.slot).toBeNull();
    s = act(s, H('REVEAL'));
    expect(s.phase).toBe('reveal');
    const before = s.teams.map((t) => t.score);
    s = act(s, H('NEXT'));
    expect(s.teams.find((t) => t.id === A)!.score).toBe(before[s.teams.findIndex((t) => t.id === A)] + 20);
    expect(s.teams.find((t) => t.id === A)!.timeline).toHaveLength(2);
    expect(s.turn!.teamId).not.toBe(A);
  });

  it('год вне выбранного слота не принимается (ИЗМ-01)', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'play';
    s.turn!.special = null;
    s.turn!.card = ev(1991);
    setTimeline(s, s.turn!.teamId, [1987, 1995]);
    expect(() => act(s, { type: 'ANSWER', by: s.turn!.teamId, answer: { slot: 1, year: 2000 } })).toThrow();
    expect(() => act(s, { type: 'ANSWER', by: s.turn!.teamId, answer: { slot: 1, year: null } })).toThrow();
    expect(slotYearRange([{ year: 1987 }, { year: 1995 }], 1, 1900, 2026)).toEqual([1987, 1995]);
  });

  it('вызов не успели подтвердить за 12 с — ход идёт как без вызова', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'play'; s.turn!.special = null; s.turn!.card = ev(1991);
    const A = s.turn!.teamId, C = s.order.find((x) => x !== A)!;
    setTimeline(s, A, [1987, 1995]);
    s = act(s, { type: 'ANSWER', by: A, answer: { slot: 0, year: 1980 } });
    s = act(s, { type: 'CHALLENGE', by: C });
    clock += 21_000;
    s = act(s, H('TIMEOUT'));
    expect(s.phase).toBe('reveal');
    expect(s.turn!.result!.deltas[C]).toBeUndefined();
  });

  it('окно вызова закрывается таймером', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'play'; s.turn!.special = null; s.turn!.card = ev(1991);
    const A = s.turn!.teamId;
    setTimeline(s, A, [1987]);
    s = act(s, { type: 'ANSWER', by: A, answer: { slot: 1, year: 1991 } });
    clock += 11_000;
    s = act(s, H('TIMEOUT'));
    expect(s.phase).toBe('reveal');
  });

  it('штраф не опускает счёт ниже нуля', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'play'; s.turn!.special = null; s.turn!.card = ev(1991); s.turn!.modifier = 'minus2';
    const A = s.turn!.teamId;
    setTimeline(s, A, [1987, 1995]);
    s = act(s, { type: 'ANSWER', by: A, answer: { slot: 0, year: 1980 } });
    s = act(s, H('REVEAL'));
    s = act(s, H('NEXT'));
    expect(s.teams.find((t) => t.id === A)!.score).toBe(0);
  });

  it('пропуск хода не тратит карточку колоды', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'modifier'; s.turn!.modifier = 'skip'; s.turn!.card = null; s.turn!.special = null;
    const left = s.deck.length;
    s = act(s, H('MODIFIER_DONE'));
    expect(s.deck.length).toBe(left - (s.phase === 'play' ? 1 : s.phase === 'special' ? 1 : 0));
    expect(s.cue!.key).toBe('skip_turn');
  });

  it('смена 18+ посреди партии не сбрасывает счёт и убирает песни с матом из колоды', () => {
    let s = started(3, undefined, 5);
    s = act(s, H('SET_LIVE', { patch: { commentatorMode: 'adult', ageConfirmed: true } }));
    const scoreBefore = s.teams.map((t) => t.score);
    s = act(s, H('SET_LIVE', { patch: { commentatorMode: 'classic' } }));
    expect(s.deck.some((c) => c.kind === 'song' && c.explicit)).toBe(false);
    expect(s.teams.map((t) => t.score)).toEqual(scoreBefore);
    expect(() => act(started(2), H('SET_LIVE', { patch: { commentatorMode: 'adult' } }))).toThrow();
  });
});

describe('особые карточки §11', () => {
  it('Блиц: 3 вопроса разных типов и направлений, только 3 из 3 = +30', async () => {
    const { correctOrder } = await import('../specials/blitz');
    let s = withSpecial(started(2), 'blitz', {});
    const A = s.turn!.teamId;
    const qs = s.turn!.special!.questions;
    expect(qs.map((q: any) => q.type).sort()).toEqual(['order', 'where', 'year']);
    expect(new Set(qs.map((q: any) => q.direction)).size).toBe(3);
    expect(viewFor(s, A).turn!.special!.questions[0].hidden).toBe(true);
    s = act(s, { type: 'SP', by: A, op: 'player', name: 'Игрок 2' });
    s = act(s, { type: 'SP', by: A, op: 'start' });
    expect(viewFor(s, A).turn!.special!.questions.find((q: any) => q.type === 'year').year).toBeUndefined();
    qs.forEach((q: any, i: number) => {
      const value = q.type === 'order' ? correctOrder(q) : q.type === 'year' ? q.year : q.answer;
      s = act(s, { type: 'SP', by: A, op: 'answer', index: i, value });
    });
    const s2 = act(s, { type: 'SP', by: A, op: 'answer', index: qs.findIndex((q: any) => q.type === 'year'), value: 1800 });
    clock += 61_000;
    const ok = act(s, H('TIMEOUT'));
    expect(ok.turn!.result!.deltas[A]).toBe(30);
    const fail = act(s2, H('TIMEOUT'));
    expect(fail.turn!.result!.deltas[A]).toBe(0);
    expect(fail.turn!.result!.comment).toBe('blitz_fail');
    const hint = act(s, { type: 'SP', by: 'host', op: 'hint' });
    expect(hint.turn!.result!.deltas[A]).toBe(0);
  });

  it('Песня или событие: верно +20, без повторов пары', () => {
    let s = withSpecial(started(2), 'songOrEvent');
    const A = s.turn!.teamId;
    const p = s.turn!.special!.pair;
    expect((viewFor(s, A).turn!.special!.pair as any).a.year).toBeUndefined();
    const right = p.a.year < p.b.year ? 'a' : 'b';
    s = act(s, { type: 'SP', by: A, op: 'pick', choice: right });
    expect(s.turn!.result!.deltas[A]).toBe(20);
    expect(s.used.pairs).toContain(p.id);
  });

  it('Подарок: ошибка −10 и карточка сгорает; верно — очки и карточка получателю', () => {
    let s = withSpecial(started(3), 'gift');
    const A = s.turn!.teamId, B = s.order.find((x) => x !== A)!;
    s = act(s, { type: 'SP', by: A, op: 'target', teamId: B });
    const card = s.turn!.special!.card as Card;
    const tl = s.teams.find((t) => t.id === B)!.timeline;
    const ws = wrongSlot(tl, card.year);
    if (ws >= 0) {
      const [lo] = slotYearRange(tl, ws, 1900, 2026);
      const bad = act(s, { type: 'SP', by: B, op: 'answer', answer: { slot: ws, year: lo } });
      expect(bad.turn!.result!.deltas[B]).toBe(-10);
    }
    const good = act(s, { type: 'SP', by: B, op: 'answer', answer: { slot: rightSlot(tl, card.year), year: card.year } });
    expect(good.turn!.result!.deltas[B]).toBe(20);
    expect(good.turn!.result!.cards[0].teamId).toBe(B);
  });

  it('Дуэль: отказ — плата 10; ближе +20, дальше −20; ничья 0', () => {
    let s = withSpecial(started(3), 'duel');
    const A = s.turn!.teamId, B = s.order.find((x) => x !== A)!;
    s = act(s, { type: 'SP', by: A, op: 'target', teamId: B });
    const refused = act(s, { type: 'SP', by: B, op: 'refuse' });
    expect(refused.turn!.result!.deltas).toEqual({ [B]: -10, [A]: 10 });
    s = act(s, { type: 'SP', by: B, op: 'accept' });
    const y = s.turn!.special!.card.year;
    s = act(s, { type: 'SP', by: A, op: 'year', year: y });
    expect(viewFor(s, B).turn!.special!.years[A]).toBe(true);
    const win = act(s, { type: 'SP', by: B, op: 'year', year: y - 3 });
    expect(win.turn!.result!.deltas).toEqual({ [A]: 20, [B]: -20 });
    const tie = act(act(withSpecialAfterAccept(s, A), { type: 'SP', by: A, op: 'year', year: y + 2 }), { type: 'SP', by: B, op: 'year', year: y - 2 });
    expect(tie.turn!.result!.deltas).toEqual({ [A]: 0, [B]: 0 });
    function withSpecialAfterAccept(x: GameState, _a: string) { const c = structuredClone(x); c.turn!.special!.years = {}; return c; }
  });

  it('Ставка: верно — очки + ставка; ошибка — −ставка; не больше счёта', () => {
    let s = withSpecial(started(2), 'stake', {});
    const A = s.turn!.teamId;
    s.teams.find((t) => t.id === A)!.score = 20;
    expect(() => act(s, { type: 'SP', by: A, op: 'bet', amount: 25 })).toThrow();
    s = act(s, { type: 'SP', by: A, op: 'bet', amount: 20 });
    const card = s.turn!.special!.card as Card;
    const tl = s.teams.find((t) => t.id === A)!.timeline;
    const ok = act(s, { type: 'SP', by: A, op: 'answer', answer: { slot: rightSlot(tl, card.year), year: card.year } });
    expect(ok.turn!.result!.deltas[A]).toBe(40);
    const ws = wrongSlot(tl, card.year);
    if (ws >= 0) {
      const [lo] = slotYearRange(tl, ws, 1900, 2026);
      const bad = act(s, { type: 'SP', by: A, op: 'answer', answer: { slot: ws, year: lo } });
      expect(bad.turn!.result!.deltas[A]).toBe(-20);
    }
  });

  it('Двойная: обе верно +20 и обе в ленту, иначе 0 и обе сгорают', () => {
    const s = withSpecial(started(2), 'double');
    const A = s.turn!.teamId;
    const [c1, c2] = s.turn!.special!.cards as Card[];
    const tl = s.teams.find((t) => t.id === A)!.timeline;
    const ok = act(s, { type: 'SP', by: A, op: 'answer', slots: [rightSlot(tl, c1.year), rightSlot(tl, c2.year)] });
    expect(ok.turn!.result!.deltas[A]).toBe(20);
    expect(ok.turn!.result!.cards).toHaveLength(2);
    const ws = wrongSlot(tl, c1.year);
    if (ws >= 0) {
      const bad = act(s, { type: 'SP', by: A, op: 'answer', slots: [ws, rightSlot(tl, c2.year)] });
      expect(bad.turn!.result!.deltas[A]).toBe(0);
      expect(bad.turn!.result!.burned).toHaveLength(2);
    }
  });

  it('Аукцион: побеждает наибольшая ставка; верно +30, неверно −ставка; никто — сгорает', () => {
    let s = withSpecial(started(3), 'auction');
    const [A, B] = s.order;
    s = act(s, { type: 'SP', by: A, op: 'bid', amount: 5 });
    expect(() => act(s, { type: 'SP', by: B, op: 'bid', amount: 5 })).toThrow();
    s = act(s, { type: 'SP', by: B, op: 'bid', amount: 15 });
    clock += 16_000;
    s = act(s, H('TIMEOUT'));
    expect(s.turn!.special!.step).toBe('answer');
    const card = s.turn!.special!.card as Card;
    const tl = s.teams.find((t) => t.id === B)!.timeline;
    const ok = act(s, { type: 'SP', by: B, op: 'answer', answer: { slot: rightSlot(tl, card.year), year: card.year } });
    expect(ok.turn!.result!.deltas[B]).toBe(30);
    const ws = wrongSlot(tl, card.year);
    if (ws >= 0) {
      const [lo] = slotYearRange(tl, ws, 1900, 2026);
      expect(act(s, { type: 'SP', by: B, op: 'answer', answer: { slot: ws, year: lo } }).turn!.result!.deltas[B]).toBe(-15);
    }
    let n = withSpecial(started(3), 'auction');
    clock += 16_000;
    n = act(n, H('TIMEOUT'));
    expect(n.turn!.result!.headline).toMatch(/НИКТО/);
  });

  it('Перемотка: отменяет очки и карточку последнего хода другой команды', () => {
    let s = started(2);
    s = structuredClone(s);
    s.phase = 'play'; s.turn!.special = null; s.turn!.card = ev(1991);
    const A = s.turn!.teamId, B = s.order.find((x) => x !== A)!;
    setTimeline(s, A, [1987]);
    s = act(s, { type: 'ANSWER', by: A, answer: { slot: 1, year: 1991 } });
    s = act(s, H('REVEAL'));
    s = act(s, H('NEXT'));
    expect(s.teams.find((t) => t.id === A)!.score).toBe(20);
    s = withSpecial(s, 'rewind', { [A]: 20, [B]: 0 });
    s.turn!.teamId = B;
    s.turn!.special = specialModule('rewind').start(s, ctx());
    s = act(s, { type: 'SP', by: B, op: 'target', teamId: A });
    s = act(s, H('NEXT'));
    const tA = s.teams.find((t) => t.id === A)!;
    expect(tA.score).toBe(0);
    expect(tA.timeline.map((c) => c.year)).toEqual([1987]);
  });

  it('Союз: пример ТЗ 10 и 30 → 140 → 35 и 105; ошибка — минус вклады', () => {
    expect(unionSplit(30, 2, 10, 30)).toEqual([35, 105]);
    expect(unionSplit(30, 2, 0, 0)).toEqual([30, 30]);
    let s = withSpecial(started(3), 'union');
    const A = s.turn!.teamId, B = s.order.find((x) => x !== A)!;
    s = act(s, { type: 'SP', by: A, op: 'partner', teamId: B });
    s = act(s, { type: 'SP', by: A, op: 'contrib', amount: 10 });
    s = act(s, { type: 'SP', by: B, op: 'contrib', amount: 30 });
    const card = s.turn!.special!.card as Card;
    const tl = s.teams.find((t) => t.id === A)!.timeline;
    const ok = act(s, { type: 'SP', by: B, op: 'answer', answer: { slot: rightSlot(tl, card.year), year: card.year } });
    expect(ok.turn!.result!.deltas).toEqual({ [A]: 35, [B]: 105 });
    const ws = wrongSlot(tl, card.year);
    if (ws >= 0) {
      const [lo] = slotYearRange(tl, ws, 1900, 2026);
      expect(act(s, { type: 'SP', by: A, op: 'answer', answer: { slot: ws, year: lo } }).turn!.result!.deltas).toEqual({ [A]: -10, [B]: -30 });
    }
  });
});

describe('финал §12 и полная партия', () => {
  it('партия 5 команд × 9 ходов проходит от старта до победителя', () => {
    for (const seed of [1, 2, 3, 77, 1234]) {
      clock = 5_000_000;
      let s = started(5, (c) => { c.modifier.frequency = 'often'; c.modifier.probability.rare = 0.4; }, seed);
      let guard = 0;
      let finalTurns = 0;
      while (s.phase !== 'end' && guard++ < 2000) {
        s = autoplay(s);
        if (s.turn?.final && s.phase === 'play' && !s.turn.answer) finalTurns++;
      }
      expect(s.phase).toBe('end');
      expect(finalTurns).toBeGreaterThanOrEqual(5);
      expect(s.teams.every((t) => t.score >= 0)).toBe(true);
      expect(s.log.some((e) => e.kind === 'final_bet')).toBe(true);
    }
  });

  it('последняя ставка: верно +ставка, неверно −ставка', () => {
    let s = started(2);
    s = structuredClone(s);
    s.deck = [];
    s.phase = 'reveal';
    s.turn!.result = { deltas: {}, cards: [], burned: [], lines: [], headline: '', verdict: 'neutral', comment: null };
    s.teams.forEach((t) => (t.score = 40));
    s = act(s, H('NEXT'));
    expect(s.phase).toBe('final_bet');
    const card = s.finalBet!.card!;
    const [A, B] = s.teams;
    s = act(s, { type: 'FINAL_BET', by: A.id, bet: 30, slot: rightSlot(A.timeline, card.year) });
    expect(viewFor(s, B.id).finalBet!.bets[A.id]).toEqual({ hidden: true });
    const ws = wrongSlot(B.timeline, card.year);
    s = act(s, { type: 'FINAL_BET', by: B.id, bet: 15, slot: ws >= 0 ? ws : 0 });
    expect(s.phase).toBe('final_reveal');
    s = act(s, H('NEXT'));
    expect(s.phase).toBe('end');
    expect(s.teams.find((t) => t.id === A.id)!.score).toBe(70);
    if (ws >= 0) expect(s.teams.find((t) => t.id === B.id)!.score).toBe(25);
  });
});

/** Бот: делает разумный ход в любой фазе */
function autoplay(s: GameState): GameState {
  clock += 1000;
  const t = s.turn;
  const team = (id: string) => s.teams.find((x) => x.id === id)!;
  const answerFor = (id: string, card: Card) => {
    const tl = team(id).timeline;
    const slot = Math.random() < 0.6 ? rightSlot(tl, card.year) : Math.floor(Math.random() * (tl.length + 1));
    const [lo, hi] = slotYearRange(tl, slot, 1900, 2026);
    const year = Math.min(hi, Math.max(lo, card.year));
    return { slot, year };
  };
  switch (s.phase) {
    case 'modifier': return act(s, H('MODIFIER_DONE'));
    case 'play': return act(s, { type: 'ANSWER', by: t!.teamId, answer: answerFor(t!.teamId, t!.card!) });
    case 'challenge': {
      if (!t!.challenge && Math.random() < 0.4) {
        const c = s.order.find((x) => x !== t!.teamId)!;
        s = act(s, { type: 'CHALLENGE', by: c });
        const tl = s.teams.find((x) => x.id === t!.teamId)!.timeline;
        const cs = Math.floor(Math.random() * (tl.length + 1));
        const [lo, hi] = slotYearRange(tl, cs, s.config.yearRange.min, s.config.yearRange.max);
        return act(s, { type: 'CHALLENGE_YEAR', by: c, slot: cs, year: lo + Math.floor(Math.random() * (hi - lo + 1)) });
      }
      return act(s, H('REVEAL'));
    }
    case 'reveal': return act(s, H('NEXT'));
    case 'final_bet':
      for (const x of s.teams) if (!s.finalBet!.bets[x.id]) s = act(s, { type: 'FINAL_BET', by: x.id, bet: Math.floor(x.score / 2), slot: 0 });
      return s;
    case 'final_reveal': return act(s, H('NEXT'));
    case 'special': {
      const sp = t!.special!;
      if (t!.result && sp.step !== 'reveal') return act(s, H('NEXT'));
      const A = t!.teamId;
      const other = s.order.find((x) => x !== A)!;
      const SP = (by: string, op: string, extra: any = {}) => act(s, { type: 'SP', by, op, ...extra });
      switch (sp.kind) {
        case 'blitz': return sp.step === 'intro' ? SP(A, 'start') : act(s, (clock += 61000, H('TIMEOUT')));
        case 'songOrEvent': return sp.pair ? SP(A, 'pick', { choice: 'a' }) : SP('host', 'skip');
        case 'gift':
          if (sp.step === 'choose') return SP(A, 'target', { teamId: other });
          if (sp.step === 'answer') return SP(sp.target, 'answer', { answer: answerFor(sp.target, sp.card) });
          return act(s, H('NEXT'));
        case 'duel':
          if (sp.step === 'choose') return SP(A, 'target', { teamId: other });
          if (sp.step === 'respond') return SP(other, Math.random() < 0.3 ? 'refuse' : 'accept');
          return SP(sp.years[A] === undefined ? A : other, 'year', { year: 1970 + Math.floor(Math.random() * 50) });
        case 'stake':
          if (sp.step === 'bet') return SP(A, 'bet', { amount: Math.min(10, team(A).score) });
          if (sp.step === 'answer') return SP(A, 'answer', { answer: answerFor(A, sp.card) });
          return act(s, H('NEXT'));
        case 'double': {
          const tl = team(A).timeline;
          return SP(A, 'answer', { slots: sp.cards.map((c: Card) => rightSlot(tl, c.year)) });
        }
        case 'auction':
          if (sp.step === 'bidding') {
            if (!sp.leader && team(other).score > 0) return SP(other, 'bid', { amount: 1 });
            return act(s, (clock += 16000, H('TIMEOUT')));
          }
          if (sp.step === 'answer') return SP(sp.leader, 'answer', { answer: answerFor(sp.leader, sp.card) });
          return act(s, H('NEXT'));
        case 'rewind':
          if (sp.step === 'choose') return SP(A, 'target', { teamId: sp.eligible[0] });
          return SP(A, 'skip');
        case 'union':
          if (sp.step === 'choose') return SP(A, 'partner', { teamId: other });
          if (sp.step === 'contrib') return SP(sp.contrib[A] === undefined ? A : sp.partner, 'contrib', { amount: 0 });
          if (sp.step === 'answer') return SP(A, 'answer', { answer: answerFor(A, sp.card) });
          return act(s, H('NEXT'));
      }
    }
  }
  throw new Error('stuck in ' + s.phase + ' ' + JSON.stringify(t?.special?.step));
}
