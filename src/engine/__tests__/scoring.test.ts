import { describe, expect, it } from 'vitest';
import { DEFAULTS, cloneConfig } from '../../config/defaults';
import { scoreNormalTurn, atStake } from '../scoring';
import { ev, song } from './helpers';

const cfg = cloneConfig(DEFAULTS);
const timeline = [{ year: 1987 }, { year: 1995 }];
const card = ev(1991);
const base = { cfg, card, timeline, verdicts: { artist: null, title: null }, modifier: null, final: false, answeringId: 'A', challenge: null } as const;
// слот 1 — между 1987 и 1995 (верный), слот 0 — раньше 1987 (неверный)
const right = (year: number) => ({ slot: 1, year });
const wrong = { slot: 0, year: 1980 };

describe('обычный ход без вызова', () => {
  it('верное место + точный год = 20', () => {
    const r = scoreNormalTurn({ ...base, answer: right(1991) });
    expect(r.deltas.A).toBe(20);
    expect(r.cards[0].teamId).toBe('A');
  });
  it('верное место, год мимо = 10', () => {
    expect(scoreNormalTurn({ ...base, answer: right(1990) }).deltas.A).toBe(10);
  });
  it('[ИЗМ-14] ошибка места — 0 за весь ход, карточка сгорает, бонусы не начисляются', () => {
    const s = song(1991);
    const r = scoreNormalTurn({ ...base, card: s, answer: { ...wrong, artist: 'Артист', title: 'Песня' }, verdicts: { artist: true, title: true } });
    expect(r.deltas.A).toBe(0);
    expect(r.burned).toHaveLength(1);
  });
  it('песня: максимум 30', () => {
    const r = scoreNormalTurn({ ...base, card: song(1991), answer: right(1991), verdicts: { artist: true, title: true } });
    expect(r.deltas.A).toBe(30);
  });
  it('совпадение года с соседом засчитывается (оба слота верны)', () => {
    const c = ev(1995);
    expect(scoreNormalTurn({ ...base, card: c, answer: { slot: 1, year: 1995 } }).deltas.A).toBe(20);
    expect(scoreNormalTurn({ ...base, card: c, answer: { slot: 2, year: 1995 } }).deltas.A).toBe(20);
  });
});

describe('вызов — таблица §8 (ИЗМ-02)', () => {
  // вызов: свой диапазон в ленте отвечающих + год; слот 1 (1987–1995) верный, слот 0 и 2 — нет
  const ch = (year: number, slot = 1) => ({ teamId: 'C', slot, year });
  it('диапазон вызова не угадан: минус «на кону», отвечающие считаются как обычно', () => {
    expect(scoreNormalTurn({ ...base, answer: right(1991), challenge: ch(1980, 0) }).deltas).toEqual({ A: 20, C: -10 });
    const r = scoreNormalTurn({ ...base, answer: wrong, challenge: ch(1999, 2) });
    expect(r.deltas).toEqual({ A: 0, C: -10 });
    expect(r.cards).toHaveLength(0);
  });
  it('отвечающие ошиблись местом, вызов угадал диапазон: карточка и +10 вызвавшим (+10 за точный год)', () => {
    const r = scoreNormalTurn({ ...base, answer: wrong, challenge: ch(1993) });
    expect(r.deltas).toEqual({ A: 0, C: 10 });
    expect(r.cards[0].teamId).toBe('C');
    expect(scoreNormalTurn({ ...base, answer: wrong, challenge: ch(1991) }).deltas).toEqual({ A: 0, C: 20 });
  });
  it('диапазон угадали обе: карточка и очки тому, чей год ближе', () => {
    const r = scoreNormalTurn({ ...base, answer: right(1988), challenge: ch(1992) });
    expect(r.deltas).toEqual({ A: 0, C: 10 });
    expect(r.cards[0].teamId).toBe('C');
    const r2 = scoreNormalTurn({ ...base, answer: right(1990), challenge: ch(1994) });
    expect(r2.deltas).toEqual({ A: 10, C: -10 });
    expect(r2.cards[0].teamId).toBe('A');
    expect(scoreNormalTurn({ ...base, answer: right(1988), challenge: ch(1991) }).deltas).toEqual({ A: 0, C: 20 });
  });
  it('одинаково близко — преимущество у того, чей ход', () => {
    const r = scoreNormalTurn({ ...base, answer: right(1990), challenge: ch(1992) });
    expect(r.deltas).toEqual({ A: 10, C: -10 });
    expect(r.cards[0].teamId).toBe('A');
    expect(scoreNormalTurn({ ...base, answer: right(1991), challenge: ch(1991) }).deltas).toEqual({ A: 20, C: -10 });
  });
  it('исполнитель и название остаются у отвечающих, даже если место забрал вызов', () => {
    const r = scoreNormalTurn({ ...base, card: song(1991), answer: right(1988), verdicts: { artist: true, title: false }, challenge: ch(1991) });
    expect(r.deltas).toEqual({ A: 5, C: 20 });
  });
  it('вызов с модификатором Риск ×2: на кону 20, очки вызвавших ×2', () => {
    expect(atStake(cfg, 'risk2', false)).toBe(20);
    expect(scoreNormalTurn({ ...base, modifier: 'risk2', answer: wrong, challenge: ch(1991) }).deltas).toEqual({ A: -20, C: 40 });
    expect(scoreNormalTurn({ ...base, modifier: 'risk2', answer: right(1991), challenge: ch(1980, 0) }).deltas).toEqual({ A: 40, C: -20 });
  });
  it('финальный круг ×2 применяется и к штрафам', () => {
    expect(scoreNormalTurn({ ...base, final: true, answer: right(1991), challenge: ch(1980, 0) }).deltas).toEqual({ A: 40, C: -20 });
  });
});

describe('модификаторы §9', () => {
  const run = (m: any, ok: boolean) => scoreNormalTurn({ ...base, modifier: m, answer: ok ? right(1991) : wrong }).deltas.A;
  it('×2', () => { expect(run('x2', true)).toBe(40); expect(run('x2', false)).toBe(0); });
  it('×3', () => { expect(run('x3', true)).toBe(60); expect(run('x3', false)).toBe(0); });
  it('Минус', () => { expect(run('minus', true)).toBe(20); expect(run('minus', false)).toBe(-10); });
  it('Минус ×2', () => { expect(run('minus2', true)).toBe(20); expect(run('minus2', false)).toBe(-20); });
  it('Риск ×2', () => { expect(run('risk2', true)).toBe(40); expect(run('risk2', false)).toBe(-20); });
});
