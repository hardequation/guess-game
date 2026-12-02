// Аукцион: карточка видна всем, торги 15 с. Отвечает наибольшая ставка. Верно — +30 (ставка возвращается), неверно — −ставка.
import type { SpecialModule } from './types';
import { assert, team } from '../core';
import { drawCard, F, finish, plainResult, requireActor, requireStep, takeAnswer } from './common';
import type { GameState, SpecialState } from '../types';

function close(s: GameState, sp: SpecialState) {
  sp.deadline = null;
  if (!sp.leader) {
    finish(s, sp, { burned: [sp.card], headline: 'НИКТО НЕ ПОСТАВИЛ', lines: [{ label: 'Карточка сгорает', pts: '0' }] });
    return;
  }
  sp.step = 'answer';
}

function result(s: GameState, sp: SpecialState) {
  const r = plainResult(s, sp);
  const W = sp.leader as string;
  const bid = sp.bids[W];
  const win = s.config.auction.reward * F(s);
  finish(s, sp, {
    deltas: { [W]: r.slotOK ? win : -bid },
    cards: r.slotOK ? [{ teamId: W, card: sp.card }] : [],
    burned: r.slotOK ? [] : [sp.card],
    headline: r.slotOK ? 'ВЕРНО!' : 'МИМО!',
    verdict: r.slotOK ? 'correct' : 'wrong',
    commentTeam: W,
    lines: [
      { label: 'Место в ленте', pts: r.slotOK ? '✔' : '✘', ok: r.slotOK, teamId: W },
      { label: r.slotOK ? `Выигрыш, ставка ${bid} возвращается` : `Ставка ${bid} сгорает`, pts: r.slotOK ? `+${win}` : `−${bid}`, ok: r.slotOK, teamId: W },
    ],
  });
  sp.step = 'reveal';
}

export const auction: SpecialModule = {
  kind: 'auction',
  name: 'Аукцион',
  rule: 'Торги 15 секунд. Отвечает победитель торгов: верно — +30, неверно — ставка сгорает.',
  start(s, ctx) {
    return { kind: 'auction', step: 'bidding', card: drawCard(s, ctx), bids: {}, leader: null, deadline: ctx.now + s.config.auction.seconds * 1000 };
  },
  act(s, sp, a, ctx) {
    switch (a.op) {
      case 'bid': {
        requireStep(sp, 'bidding');
        assert(ctx.now < sp.deadline, 'Торги закончились');
        const who = a.as ?? a.by;
        requireActor(a, who);
        const t = team(s, who);
        const cur = sp.leader ? sp.bids[sp.leader] : 0;
        const amount = Number(a.amount);
        assert(Number.isInteger(amount) && amount > cur, `Ставка должна быть больше ${cur}`);
        const cap = Math.max(t.score, s.config.auction.steps[0] ?? 0);
        assert(amount <= cap, `Нельзя поставить больше ${cap}`);
        sp.bids[who] = amount;
        sp.leader = who;
        return;
      }
      case 'close':
        assert(a.by === 'host', 'Только ведущий');
        requireStep(sp, 'bidding');
        close(s, sp);
        return;
      case 'answer':
        requireStep(sp, 'answer');
        takeAnswer(s, sp, a as any, sp.leader);
        result(s, sp);
        return;
      case 'verdict':
        assert(a.by === 'host', 'Только ведущий');
        requireStep(sp, 'reveal');
        sp.verdicts[a.field as 'artist' | 'title'] = !!a.ok;
        result(s, sp);
        return;
    }
    assert(false, 'Неизвестное действие');
  },
  timeout(s, sp) { if (sp.step === 'bidding') close(s, sp); },
};
