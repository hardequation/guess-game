// Подарок: активная команда выбирает другую; та отвечает на обычную карточку в своей ленте.
import type { SpecialModule } from './types';
import { assert } from '../core';
import { drawCard, F, finish, otherTeam, plainResult, requireActor, requireStep, takeAnswer } from './common';
import type { GameState, SpecialState } from '../types';

function result(s: GameState, sp: SpecialState) {
  const r = plainResult(s, sp);
  const pen = s.config.gift.penalty * F(s);
  finish(s, sp, {
    deltas: { [sp.target]: r.slotOK ? r.points : -pen },
    cards: r.slotOK ? [{ teamId: sp.target, card: sp.card }] : [],
    burned: r.slotOK ? [] : [sp.card],
    headline: r.slotOK ? 'ВЕРНО!' : 'МИМО!',
    verdict: r.slotOK ? 'correct' : 'wrong',
    commentTeam: sp.target,
    lines: r.slotOK ? r.lines.concat([{ label: 'Итог', pts: `+${r.points}`, ok: true }]) : [{ label: 'Ошибка — штраф', pts: `−${pen}`, ok: false }],
  });
}

export const gift: SpecialModule = {
  kind: 'gift',
  name: 'Подарок',
  rule: 'Выберите команду — она отвечает на карточку в своей ленте. Ошибка — минус 10.',
  start() {
    return { kind: 'gift', step: 'choose', target: null, card: null };
  },
  act(s, sp, a, ctx) {
    switch (a.op) {
      case 'target':
        requireStep(sp, 'choose'); requireActor(a, s.turn!.teamId);
        otherTeam(s, sp, a.teamId);
        sp.target = a.teamId;
        sp.card = drawCard(s, ctx);
        sp.step = 'answer';
        return;
      case 'answer':
        requireStep(sp, 'answer');
        takeAnswer(s, sp, a as any, sp.target);
        result(s, sp); sp.step = 'reveal';
        return;
      case 'verdict':
        assert(a.by === 'host', 'Только ведущий');
        requireStep(sp, 'reveal');
        sp.verdicts[a.field as 'artist' | 'title'] = !!a.ok;
        result(s, sp); sp.step = 'reveal';
        return;
    }
    assert(false, 'Неизвестное действие');
  },
  recompute(s, sp) { if (sp.step === 'reveal') { result(s, sp); sp.step = 'reveal'; } },
  redact(sp) { if (sp.step === 'answer') sp.cardHidden = true; },
};
