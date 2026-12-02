import type { Answer, Card, Ctx, GameState, ResultLine, SpecialState, TurnResult } from '../types';
import { assert, canActAs, extraCard, team, textSuggestions, validateAnswer } from '../core';
import { scorePlain } from '../scoring';

export function F(s: GameState) {
  return s.turn?.final ? s.config.final.roundMultiplier : 1;
}

export function finish(s: GameState, sp: SpecialState, r: Partial<TurnResult> & { lines: ResultLine[]; headline: string }) {
  sp.step = 'result';
  s.turn!.result = {
    deltas: {}, cards: [], burned: [], verdict: 'neutral', comment: null, ...r,
  };
}

export function requireStep(sp: SpecialState, ...steps: string[]) {
  assert(steps.includes(sp.step), 'Сейчас этого сделать нельзя');
}

export function requireActor(a: { by: string }, teamId: string) {
  assert(canActAs(a.by, teamId), 'Сейчас ход другой команды');
}

export function otherTeam(s: GameState, sp: SpecialState, id: string) {
  assert(id && id !== s.turn!.teamId && s.teams.some((t) => t.id === id), 'Выберите другую команду');
  return team(s, id);
}

/** Ответ на «обычную» карточку в ленте команды answerer: место + точный год (+ исполнитель/название). */
export function takeAnswer(s: GameState, sp: SpecialState, a: { by: string; answer: Answer }, teamId: string, requireYear = true) {
  requireActor(a, teamId);
  const t = team(s, teamId);
  validateAnswer(s, t.timeline, a.answer, requireYear);
  sp.answer = a.answer;
  sp.timelineAtAnswer = t.timeline.map((c) => ({ year: c.year }));
  const sug = textSuggestions(sp.card, a.answer);
  sp.suggestions = sug;
  sp.verdicts = { ...sug };
}

export function plainResult(s: GameState, sp: SpecialState) {
  return scorePlain(s.config, sp.card as Card, sp.timelineAtAnswer, sp.answer, sp.verdicts ?? { artist: null, title: null }, !!s.turn?.final);
}

export function drawCard(s: GameState, ctx: Ctx, kind?: 'song' | 'event'): Card {
  return extraCard(s, ctx, kind);
}
