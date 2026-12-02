// Ставка: до ответа команда ставит 0–30 (не больше счёта). Верно — обычные очки + ставка, ошибка — −ставка.
import type { SpecialModule } from './types';
import { assert, team } from '../core';
import { drawCard, F, finish, plainResult, requireActor, requireStep, takeAnswer } from './common';
import type { GameState, SpecialState } from '../types';

function result(s: GameState, sp: SpecialState) {
  const r = plainResult(s, sp);
  const bet = sp.bet * F(s);
  const A = s.turn!.teamId;
  finish(s, sp, {
    deltas: { [A]: r.slotOK ? r.points + bet : -bet },
    cards: r.slotOK ? [{ teamId: A, card: sp.card }] : [],
    burned: r.slotOK ? [] : [sp.card],
    headline: r.slotOK ? 'ВЕРНО!' : 'МИМО!',
    verdict: r.slotOK ? 'correct' : 'wrong',
    lines: r.lines.concat([{ label: `Ставка ${sp.bet}`, pts: r.slotOK ? `+${bet}` : `−${bet}`, ok: r.slotOK }]),
  });
  sp.step = 'reveal';
}

export const stake: SpecialModule = {
  kind: 'stake',
  name: 'Ставка',
  rule: 'Поставьте 0–30 очков. Место верно — очки + ставка, ошибка — минус ставка.',
  start() {
    return { kind: 'stake', step: 'bet', bet: 0, card: null };
  },
  act(s, sp, a, ctx) {
    const A = s.turn!.teamId;
    switch (a.op) {
      case 'bet': {
        requireStep(sp, 'bet'); requireActor(a, A);
        const max = Math.min(s.config.stake.max, team(s, A).score);
        const v = Number(a.amount);
        assert(Number.isInteger(v) && v >= 0 && v <= max, `Ставка от 0 до ${max}`);
        sp.bet = v;
        sp.card = drawCard(s, ctx);
        sp.step = 'answer';
        return;
      }
      case 'answer':
        requireStep(sp, 'answer');
        takeAnswer(s, sp, a as any, A);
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
};
