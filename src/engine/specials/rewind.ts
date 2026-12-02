// Перемотка: отменяет последний ход любой другой команды — её очки за тот ход и карточку из ленты.
import type { SpecialModule } from './types';
import { assert, teamName } from '../core';
import type { GameState } from '../types';
import { finish, otherTeam, requireActor, requireStep } from './common';

export function lastTurnOf(s: GameState, teamId: string): number {
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i];
    if (e.teamId === teamId && e.kind !== 'final_bet') return e.rewound ? -1 : i;
  }
  return -1;
}

export const rewind: SpecialModule = {
  kind: 'rewind',
  name: 'Перемотка',
  rule: 'Отмените последний ход любой другой команды: её очки за ход и карточку.',
  start(s) {
    const eligible = s.teams.filter((t) => t.id !== s.turn!.teamId && lastTurnOf(s, t.id) >= 0).map((t) => t.id);
    return { kind: 'rewind', step: eligible.length ? 'choose' : 'none', eligible, target: null };
  },
  act(s, sp, a) {
    if (a.op === 'skip') {
      requireActor(a, s.turn!.teamId);
      finish(s, sp, { headline: 'ПЕРЕМОТКА НЕ ПОНАДОБИЛАСЬ', lines: [{ label: 'Отменять нечего', pts: '0' }] });
      return;
    }
    assert(a.op === 'target', 'Неизвестное действие');
    requireStep(sp, 'choose'); requireActor(a, s.turn!.teamId);
    otherTeam(s, sp, a.teamId);
    const idx = lastTurnOf(s, a.teamId);
    assert(idx >= 0, 'У этой команды нечего отменять');
    sp.target = a.teamId;
    const e = s.log[idx];
    const d = e.deltas[a.teamId] ?? 0;
    const remove = e.cards.filter((c) => c.teamId === a.teamId);
    finish(s, sp, {
      deltas: { [a.teamId]: -d },
      removeCards: remove,
      rewindLog: idx,
      headline: 'ПЕРЕМОТКА!',
      commentTeam: s.turn!.teamId,
      lines: [
        { label: `${teamName(s, a.teamId)}: очки за ход ${e.no} аннулированы`, pts: d ? (d > 0 ? `−${d}` : `+${-d}`) : '0', teamId: a.teamId },
        { label: remove.length ? 'Карточка уходит из ленты' : 'Карточек за тот ход не было', pts: '' },
      ],
    });
  },
};
