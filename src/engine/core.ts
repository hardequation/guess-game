// Общие помощники движка: команды, добор карточек, применение результата хода, журнал.
import type { Answer, Card, Ctx, GameState, LogEntry, Situation, Team, TurnResult } from './types';
import { drawExtraCard, finalRoundLength } from './deck';
import { insertSorted, slotYearRange } from './timeline';
import { fuzzyMatch } from './text';

export const TEAM_COLORS = ['#FF3EA5', '#23E5DB', '#FFD23F', '#9B5CFF', '#FF8A3D', '#4DFF7C', '#FF5A5A', '#5AB8FF'];

export class RuleError extends Error {}
export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new RuleError(msg);
}

export function team(s: GameState, id: string): Team {
  const t = s.teams.find((x) => x.id === id);
  assert(t, 'Нет такой команды');
  return t;
}

export function teamName(s: GameState, id: string | undefined): string {
  return s.teams.find((x) => x.id === id)?.name ?? '';
}

export function isAdult(s: GameState): boolean {
  return s.config.commentator.mode === 'adult';
}

export function finalLen(s: GameState): number {
  return finalRoundLength(s.config, s.teams.length);
}

export function activeTeamId(s: GameState): string {
  return s.order[s.turnIdx % s.order.length];
}

/** Действие может выполнить сама команда или ведущий (пульт / основной экран в режиме «одно устройство»). */
export function canActAs(by: string, teamId: string): boolean {
  return by === teamId || by === 'host';
}

export function usedSet(s: GameState): Set<string> {
  return new Set(s.used.cards);
}

export function markUsed(s: GameState, c: Card) {
  if (!s.used.cards.includes(c.id)) s.used.cards.push(c.id);
  if (c.kind === 'song' && !s.used.songs.includes(c.id)) s.used.songs.push(c.id);
}

/** Карточка из банка сверх колоды. */
export function extraCard(s: GameState, ctx: Ctx, kind?: 'song' | 'event'): Card {
  const c = drawExtraCard(s, ctx.content, s.config, isAdult(s), usedSet(s), new Set(s.history.cards), kind);
  assert(c, 'В банке закончились карточки');
  markUsed(s, c);
  return c;
}

export function validateAnswer(s: GameState, timeline: Card[], a: Answer, requireYear = true) {
  assert(a && Number.isInteger(a.slot) && a.slot >= 0 && a.slot <= timeline.length, 'Выберите место в ленте');
  if (!requireYear) return;
  assert(typeof a.year === 'number' && Number.isInteger(a.year), 'Введите точный год');
  const [lo, hi] = slotYearRange(timeline, a.slot, s.config.yearRange.min, s.config.yearRange.max);
  assert(a.year >= lo && a.year <= hi, `Год должен быть в пределах выбранного места: ${lo}–${hi}`);
}

export function textSuggestions(card: Card | null, a: Answer | null) {
  if (!card || card.kind !== 'song' || !a) return { artist: null, title: null };
  return {
    artist: a.artist ? fuzzyMatch(a.artist, card.artist, card.aliases?.artist) : false,
    title: a.title ? fuzzyMatch(a.title, card.title, card.aliases?.title) : false,
  };
}

export function leaderId(teams: Team[]): string | null {
  if (!teams.length) return null;
  const max = Math.max(...teams.map((t) => t.score));
  const top = teams.filter((t) => t.score === max);
  return top.length === 1 && max > 0 ? top[0].id : null;
}

export function ranking(teams: Team[]): Team[] {
  return teams.slice().sort((a, b) => b.score - a.score || b.timeline.length - a.timeline.length);
}

export function cue(s: GameState, key: Situation | null, teamId?: string) {
  if (!key) return;
  s.cue = { key, teamId, seq: (s.cue?.seq ?? 0) + 1 };
}

/** Применить результат хода: очки (с обрезкой снизу нулём), карточки в ленты, запись в журнал. */
export function applyResult(s: GameState, r: TurnResult, entry: Omit<LogEntry, 'deltas' | 'cards'>): { leadChanged: string | null } {
  const before = leaderId(s.teams);
  const applied: Record<string, number> = {};
  for (const [id, d] of Object.entries(r.deltas)) {
    const t = team(s, id);
    const old = t.score;
    t.score = Math.max(s.config.score.floor, t.score + d);
    applied[id] = t.score - old;
  }
  for (const rc of r.removeCards ?? []) {
    const t = team(s, rc.teamId);
    t.timeline = t.timeline.filter((c) => c.id !== rc.cardId);
  }
  if (r.rewindLog !== undefined && s.log[r.rewindLog]) s.log[r.rewindLog].rewound = true;
  for (const { teamId, card } of r.cards) {
    const t = team(s, teamId);
    t.timeline = insertSorted(t.timeline, card);
  }
  s.log.push({ ...entry, deltas: applied, cards: r.cards.map((c) => ({ teamId: c.teamId, cardId: c.card.id })) });
  const after = leaderId(s.teams);
  return { leadChanged: after && after !== before && before !== null ? after : null };
}

/** Ключ реплики комментатора по итогу обычного хода */
export function commentFor(r: TurnResult, answeringId: string, leadChanged: string | null): { key: Situation; team?: string } {
  if (r.challenge) {
    if (r.challenge.delta > 0 || r.challenge.won) return { key: 'challenge_won', team: r.challenge.teamId };
    if (r.challenge.delta < 0) return { key: 'challenge_lost', team: r.challenge.teamId };
  }
  if (leadChanged) return { key: 'lead_change', team: leadChanged };
  if (r.comment) return { key: r.comment, team: r.commentTeam ?? answeringId };
  return { key: r.verdict === 'correct' ? 'correct_plain' : 'miss', team: answeringId };
}

export function now(ctx: Ctx) {
  return ctx.now;
}

export function hasFinalStarted(s: GameState) {
  return s.final.started;
}
