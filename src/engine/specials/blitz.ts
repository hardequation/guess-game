// Блиц (ИЗМ-08, ИЗМ-09, ИЗМ-14): один игрок, 3 вопроса (порядок, год, что/где) из разных направлений,
// общий таймер 60 с, очки только за 3 из 3.
import type { BlitzQuestion, GameState, SpecialState } from '../types';
import type { SpecialModule } from './types';
import { assert } from '../core';
import { pick, shuffle } from '../rng';
import { deckTexts } from '../deck';
import { fuzzyMatch } from '../text';
import { F, finish, requireActor, requireStep } from './common';

export const LETTERS = ['А', 'Б', 'В', 'Г', 'Д'];

export function correctOrder(q: Extract<BlitzQuestion, { type: 'order' }>): string[] {
  return q.items.map((it, i) => ({ it, i })).sort((a, b) => a.it.year - b.it.year).map((x) => LETTERS[x.i]);
}

export function checkBlitz(q: BlitzQuestion, ans: any): boolean {
  if (q.type === 'order') return Array.isArray(ans) && ans.join('') === correctOrder(q).join('');
  if (q.type === 'year') return Number(ans) === q.year;
  return fuzzyMatch(String(ans ?? ''), q.answer, q.aliases ?? []);
}

export function blitzAnswerText(q: BlitzQuestion): string {
  if (q.type === 'order') {
    const ord = correctOrder(q);
    const years = ord.map((l) => q.items[LETTERS.indexOf(l)].year);
    return `${ord.join(' → ')} (${years.join(', ')})`;
  }
  if (q.type === 'year') return String(q.year);
  return q.answer;
}

export function pickBlitz(s: GameState, all: BlitzQuestion[], rngHolder: { rng: number }): BlitzQuestion[] {
  const cfg = s.config.blitz;
  const texts = deckTexts([...s.deck, ...s.teams.flatMap((t) => t.timeline)]).map((t) => t.toLowerCase());
  const excluded = (q: BlitzQuestion) => (q.excludeKeys ?? []).some((k) => k && texts.some((t) => t.includes(k.toLowerCase())));
  const used = new Set(s.used.blitz);
  const hist = new Set(s.history.blitz);
  const base = all.filter((q) => cfg.levels.includes(q.level) && !used.has(q.id) && !excluded(q));
  const fresh = base.filter((q) => !hist.has(q.id));
  const types: BlitzQuestion['type'][] = [];
  for (const [type, n] of Object.entries(cfg.composition)) for (let i = 0; i < n; i++) types.push(type as BlitzQuestion['type']);
  const chosen: BlitzQuestion[] = [];
  for (const type of types) {
    const dirs = new Set(chosen.map((q) => q.direction));
    const tries = [
      fresh.filter((q) => q.type === type && !dirs.has(q.direction)),
      base.filter((q) => q.type === type && !dirs.has(q.direction)),
      base.filter((q) => q.type === type && !chosen.includes(q)),
    ];
    const pool = tries.find((p) => p.length);
    if (pool) chosen.push(pick(rngHolder, pool));
  }
  return shuffle(rngHolder, chosen).sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type));
}

function result(s: GameState, sp: SpecialState) {
  const oks: boolean[] = sp.questions.map((q: BlitzQuestion, i: number) =>
    sp.overrides?.[i] ?? checkBlitz(q, sp.answers[i]));
  const all = !sp.hint && oks.length === sp.questions.length && oks.every(Boolean);
  const reward = all ? s.config.blitz.reward * F(s) : 0;
  sp.oks = oks;
  finish(s, sp, {
    deltas: { [s.turn!.teamId]: reward },
    headline: sp.hint ? 'ПОДСКАЗКА — 0' : all ? 'БЛИЦ ПРОЙДЕН!' : 'БЛИЦ НЕ ПРОЙДЕН',
    verdict: all ? 'correct' : 'wrong',
    comment: all ? 'blitz_win' : 'blitz_fail',
    lines: sp.questions.map((q: BlitzQuestion, i: number) => ({ label: `${i + 1}. ${blitzAnswerText(q)}`, pts: oks[i] ? '✔' : '✘', ok: oks[i] }))
      .concat([{ label: 'Итог (только 3 из 3)', pts: reward ? `+${reward}` : '0', ok: !!reward }]),
  });
}

export const blitz: SpecialModule = {
  kind: 'blitz',
  name: 'Блиц',
  rule: 'Отвечает один игрок. Три вопроса, 60 секунд. Только 3 из 3 — +30.',
  start(s, ctx) {
    const questions = pickBlitz(s, ctx.content.blitz, s);
    for (const q of questions) s.used.blitz.push(q.id);
    return {
      kind: 'blitz', step: 'intro', player: '', questions,
      answers: questions.map((q) => (q.type === 'order' ? [] : q.type === 'year' ? null : '')),
      deadline: null, hint: false, overrides: {},
    };
  },
  act(s, sp, a, ctx) {
    const active = s.turn!.teamId;
    switch (a.op) {
      case 'player':
        requireStep(sp, 'intro'); requireActor(a, active);
        sp.player = String(a.name ?? '').slice(0, 40);
        return;
      case 'start':
        requireStep(sp, 'intro'); requireActor(a, active);
        assert(sp.questions.length, 'В банке Блица не осталось вопросов');
        sp.step = 'running';
        sp.deadline = ctx.now + s.config.blitz.totalSeconds * 1000;
        return;
      case 'answer': {
        requireStep(sp, 'running'); requireActor(a, active);
        assert(ctx.now < sp.deadline, 'Время вышло');
        const i = Number(a.index);
        assert(i >= 0 && i < sp.questions.length, 'Нет такого вопроса');
        const q: BlitzQuestion = sp.questions[i];
        if (q.type === 'order') sp.answers[i] = (Array.isArray(a.value) ? a.value : []).map(String).slice(0, q.items.length);
        else if (q.type === 'year') sp.answers[i] = a.value === null || a.value === '' ? null : Number(a.value);
        else sp.answers[i] = String(a.value ?? '').slice(0, 80);
        return;
      }
      case 'done':
        requireStep(sp, 'running'); requireActor(a, active);
        sp.deadline = null;
        result(s, sp);
        return;
      case 'hint':
        assert(a.by === 'host', 'Только ведущий');
        sp.hint = true;
        sp.deadline = null;
        result(s, sp);
        return;
      case 'override':
        assert(a.by === 'host', 'Только ведущий');
        requireStep(sp, 'result');
        sp.overrides[Number(a.index)] = !!a.ok;
        result(s, sp);
        return;
    }
    assert(false, 'Неизвестное действие');
  },
  timeout(s, sp) {
    if (sp.step !== 'running') return;
    sp.deadline = null;
    result(s, sp);
  },
  redact(sp) {
    if (sp.step === 'intro') {
      sp.questions = sp.questions.map((q: BlitzQuestion) => ({ id: q.id, type: q.type, hidden: true }));
    } else if (sp.step === 'running') {
      sp.questions = sp.questions.map((q: BlitzQuestion) => {
        const c: any = { ...q };
        delete c.year; delete c.answer; delete c.aliases; delete c.tricky; delete c.excludeKeys;
        if (q.type === 'order') c.items = q.items.map((it) => ({ text: it.text }));
        return c;
      });
    }
  },
};
