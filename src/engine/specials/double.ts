// Двойная: две карточки сразу в свою ленту. Обе верно — +20 и обе в ленту, иначе 0 и обе сгорают.
import type { SpecialModule } from './types';
import { assert, team } from '../core';
import { isSlotCorrect } from '../timeline';
import { drawCard, F, finish, requireActor, requireStep } from './common';

export const double: SpecialModule = {
  kind: 'double',
  name: 'Двойная',
  rule: 'Две карточки сразу. Обе на своих местах — +20, иначе обе сгорают.',
  start(s, ctx) {
    return { kind: 'double', step: 'answer', cards: [drawCard(s, ctx), drawCard(s, ctx)], slots: [null, null] };
  },
  act(s, sp, a) {
    const A = s.turn!.teamId;
    if (a.op !== 'answer') assert(false, 'Неизвестное действие');
    requireStep(sp, 'answer'); requireActor(a, A);
    const tl = team(s, A).timeline;
    const slots = (a.slots ?? []).map(Number);
    assert(slots.length === 2 && slots.every((x: number) => Number.isInteger(x) && x >= 0 && x <= tl.length), 'Выберите место для обеих карточек');
    sp.slots = slots;
    const oks = sp.cards.map((c: any, i: number) => isSlotCorrect(tl, slots[i], c.year));
    const both = oks.every(Boolean);
    const pts = both ? s.config.double.reward * F(s) : 0;
    finish(s, sp, {
      deltas: { [A]: pts },
      cards: both ? sp.cards.map((card: any) => ({ teamId: A, card })) : [],
      burned: both ? [] : sp.cards,
      headline: both ? 'ОБЕ ВЕРНО!' : 'МИМО!',
      verdict: both ? 'correct' : 'wrong',
      lines: sp.cards.map((c: any, i: number) => ({ label: `Карточка ${i + 1} — ${c.year}`, pts: oks[i] ? '✔' : '✘', ok: oks[i] }))
        .concat([{ label: 'Итог', pts: pts ? `+${pts}` : '0', ok: both }]),
    });
  },
  redact(sp) { if (sp.step !== 'result') sp.cardsHidden = true; },
};
