// Союз: две команды вкладывают очки и отвечают вместе по ленте активной.
// Верно — (30 + вклады) × 2 делится пропорционально вкладам (оба 0 — пополам). Неверно — обе теряют вклады.
import type { SpecialModule } from './types';
import { assert, team } from '../core';
import { drawCard, F, finish, otherTeam, plainResult, requireActor, requireStep, takeAnswer } from './common';
import type { GameState, SpecialState } from '../types';

export function unionSplit(base: number, mult: number, a: number, b: number): [number, number] {
  const pool = (base + a + b) * mult;
  if (a + b === 0) { const h = Math.floor(pool / 2); return [pool - h, h]; }
  const sa = Math.round((pool * a) / (a + b));
  return [sa, pool - sa];
}

function result(s: GameState, sp: SpecialState) {
  const r = plainResult(s, sp);
  const A = s.turn!.teamId, B = sp.partner;
  const ca = sp.contrib[A], cb = sp.contrib[B];
  const [ga, gb] = unionSplit(s.config.union.base, s.config.union.multiplier * F(s), ca, cb);
  finish(s, sp, {
    deltas: r.slotOK ? { [A]: ga, [B]: gb } : { [A]: -ca, [B]: -cb },
    cards: r.slotOK ? [{ teamId: A, card: sp.card }] : [],
    burned: r.slotOK ? [] : [sp.card],
    headline: r.slotOK ? 'СОЮЗ ПОБЕДИЛ!' : 'СОЮЗ ОШИБСЯ',
    verdict: r.slotOK ? 'correct' : 'wrong',
    lines: [
      { label: `Общий выигрыш (${s.config.union.base} + ${ca} + ${cb}) × ${s.config.union.multiplier * F(s)}`, pts: r.slotOK ? ga + gb : 0, ok: r.slotOK },
      { label: team(s, A).name, pts: r.slotOK ? `+${ga}` : `−${ca}`, ok: r.slotOK, teamId: A },
      { label: team(s, B).name, pts: r.slotOK ? `+${gb}` : `−${cb}`, ok: r.slotOK, teamId: B },
    ],
  });
  sp.step = 'reveal';
}

export const union: SpecialModule = {
  kind: 'union',
  name: 'Союз',
  rule: 'Выберите партнёра, вложите очки и отвечайте вместе. Выигрыш × 2 делится по вкладам.',
  start() {
    return { kind: 'union', step: 'choose', partner: null, contrib: {}, card: null };
  },
  act(s, sp, a, ctx) {
    const A = s.turn!.teamId;
    switch (a.op) {
      case 'partner':
        requireStep(sp, 'choose'); requireActor(a, A);
        otherTeam(s, sp, a.teamId);
        sp.partner = a.teamId;
        sp.step = 'contrib';
        return;
      case 'contrib': {
        requireStep(sp, 'contrib');
        const who = a.as ?? a.by;
        assert(who === A || who === sp.partner, 'Вы не в союзе');
        requireActor(a, who);
        const v = Number(a.amount);
        const max = team(s, who).score;
        assert(Number.isInteger(v) && v >= 0 && v <= max, `Вклад от 0 до ${max}`);
        sp.contrib[who] = v;
        if (sp.contrib[A] !== undefined && sp.contrib[sp.partner] !== undefined) {
          sp.card = drawCard(s, ctx);
          sp.step = 'answer';
        }
        return;
      }
      case 'answer': {
        requireStep(sp, 'answer');
        if (a.by !== 'host') assert(a.by === A || a.by === sp.partner, 'Вы не в союзе');
        takeAnswer(s, sp, { ...(a as any), by: a.by === sp.partner ? A : a.by }, A);
        result(s, sp);
        return;
      }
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
