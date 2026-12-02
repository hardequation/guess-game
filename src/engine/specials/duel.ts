// Дуэль: активная вызывает команду; та может отказаться (платит 10). Иначе обе тайно называют год.
import type { SpecialModule } from './types';
import { assert } from '../core';
import { drawCard, F, finish, otherTeam, requireActor, requireStep } from './common';
import type { GameState, SpecialState } from '../types';

function resolve(s: GameState, sp: SpecialState) {
  const A = s.turn!.teamId, B = sp.target;
  const y = sp.card.year;
  const dA = Math.abs(sp.years[A] - y), dB = Math.abs(sp.years[B] - y);
  const R = s.config.duel.reward * F(s), P = s.config.duel.penalty * F(s);
  const deltas: Record<string, number> = dA === dB ? { [A]: 0, [B]: 0 } : dA < dB ? { [A]: R, [B]: -P } : { [A]: -P, [B]: R };
  const win = dA === dB ? null : dA < dB ? A : B;
  finish(s, sp, {
    deltas, burned: [sp.card],
    headline: win ? 'ДУЭЛЬ ВЫИГРАНА!' : 'НИЧЬЯ',
    verdict: win ? 'correct' : 'neutral',
    comment: win ? 'challenge_won' : null,
    commentTeam: win ?? A,
    lines: [
      { label: `Год карточки`, pts: y },
      { label: `Ответ ${s.teams.find((t) => t.id === A)?.name}: ${sp.years[A]}`, pts: deltas[A] > 0 ? `+${deltas[A]}` : String(deltas[A]).replace('-', '−'), ok: deltas[A] > 0, teamId: A },
      { label: `Ответ ${s.teams.find((t) => t.id === B)?.name}: ${sp.years[B]}`, pts: deltas[B] > 0 ? `+${deltas[B]}` : String(deltas[B]).replace('-', '−'), ok: deltas[B] > 0, teamId: B },
    ],
  });
}

export const duel: SpecialModule = {
  kind: 'duel',
  name: 'Дуэль',
  rule: 'Кто ближе к году — +20, дальше — −20. Можно отказаться, заплатив 10.',
  start() {
    return { kind: 'duel', step: 'choose', target: null, card: null, years: {} };
  },
  act(s, sp, a, ctx) {
    const A = s.turn!.teamId;
    switch (a.op) {
      case 'target':
        requireStep(sp, 'choose'); requireActor(a, A);
        otherTeam(s, sp, a.teamId);
        sp.target = a.teamId;
        sp.step = 'respond';
        return;
      case 'refuse': {
        requireStep(sp, 'respond'); requireActor(a, sp.target);
        const c = s.config.duel.refuseCost * F(s);
        finish(s, sp, {
          deltas: { [sp.target]: -c, [A]: c },
          headline: 'ДУЭЛЬ ОТКЛОНЕНА',
          lines: [{ label: 'Отказ — плата сопернику', pts: c, teamId: A }],
        });
        return;
      }
      case 'accept':
        requireStep(sp, 'respond'); requireActor(a, sp.target);
        sp.card = drawCard(s, ctx);
        sp.step = 'years';
        return;
      case 'year': {
        requireStep(sp, 'years');
        const who = a.as ?? a.by;
        assert(who === A || who === sp.target, 'Вы не участвуете в дуэли');
        requireActor(a, who);
        const y = Number(a.year);
        assert(Number.isInteger(y) && y >= s.config.yearRange.min && y <= s.config.yearRange.max, 'Введите год');
        sp.years[who] = y;
        if (sp.years[A] !== undefined && sp.years[sp.target] !== undefined) resolve(s, sp);
        return;
      }
    }
    assert(false, 'Неизвестное действие');
  },
  redact(sp, viewer) {
    if (sp.step === 'result') return;
    const ys: Record<string, number | true> = {};
    for (const [k, v] of Object.entries(sp.years ?? {})) ys[k] = k === viewer ? (v as number) : true;
    sp.years = ys;
  },
};
