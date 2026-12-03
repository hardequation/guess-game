// Подсчёт очков обычного хода: место, год, текстовые бонусы, модификатор, финал ×2, вызов (ТЗ §8, §9).
import type { Config } from '../config/defaults';
import type { Answer, Card, ModifierKind, ResultLine, TurnResult } from './types';
import { isSlotCorrect } from './timeline';

export const MODIFIER_NAMES: Record<ModifierKind, string> = {
  x2: '×2', x3: '×3', minus: 'Минус', minus2: 'Минус ×2', risk2: 'Риск ×2', skip: 'Пропуск хода',
};

export function modifierEffect(cfg: Config, m: ModifierKind | null) {
  return m ? cfg.modifier.effects[m] : { win: 1, lose: 0, stake: 1 };
}

/** «На кону» = score.placement × множитель модификатора × множитель финала */
export function atStake(cfg: Config, m: ModifierKind | null, final: boolean): number {
  return cfg.score.placement * modifierEffect(cfg, m).stake * (final ? cfg.final.roundMultiplier : 1);
}

export type NormalTurnInput = {
  cfg: Config;
  card: Card;
  timeline: { year: number }[];
  answer: Answer;
  verdicts: { artist: boolean | null; title: boolean | null };
  modifier: ModifierKind | null;
  final: boolean;
  answeringId: string;
  /** Вызов: своё место (диапазон) в ленте отвечающих и год внутри него. */
  challenge: { teamId: string; slot: number; year: number } | null;
};

export function scoreNormalTurn(i: NormalTurnInput): TurnResult {
  const { cfg, card, answer } = i;
  const P = cfg.score.placement, Y = cfg.score.exactYear;
  const e = modifierEffect(cfg, i.modifier);
  const F = i.final ? cfg.final.roundMultiplier : 1;
  const mult = e.win * F;
  const stake = atStake(cfg, i.modifier, i.final);

  const slotOK = isSlotCorrect(i.timeline, answer.slot, card.year);
  const yearOK = slotOK && answer.year === card.year;
  const isSong = card.kind === 'song';
  const artistPts = isSong && slotOK && i.verdicts.artist ? cfg.score.artist : 0;
  const titlePts = isSong && slotOK && i.verdicts.title ? cfg.score.title : 0;
  const penaltyA = slotOK || !e.lose ? 0 : -e.lose * P * F;

  let aYear = yearOK;      // получают ли отвечающие +10 за год
  let aPlace = slotOK;     // получают ли отвечающие +10 за место
  let cDelta = 0;
  let cardTo: string | null = slotOK ? i.answeringId : null;
  let chWon = false;
  let closer: 'a' | 'c' | null = null;

  // Вызов (правило от 04.12.2026): вызывающие выбирают любой диапазон в ленте отвечающих и год в нём.
  // Диапазон не угадан — минус «на кону». Угадан, а отвечающие ошиблись — карточка и очки вызова.
  // Угадан у обоих — карточка и очки за место и год тому, чей год ближе; при равенстве — отвечающим.
  if (i.challenge) {
    const ch = i.challenge;
    const chSlotOK = isSlotCorrect(i.timeline, ch.slot, card.year);
    const chExact = ch.year === card.year;
    const winC = () => { cardTo = ch.teamId; cDelta = (P + (chExact ? Y : 0)) * mult; chWon = true; };
    if (!chSlotOK) cDelta = -stake;
    else if (!slotOK) winC();
    else {
      const dA = Math.abs((answer.year ?? Infinity) - card.year);
      const dC = Math.abs(ch.year - card.year);
      closer = dC < dA ? 'c' : 'a';
      if (closer === 'c') { winC(); aPlace = false; aYear = false; } else cDelta = -stake;
    }
  }

  const aBase = slotOK ? (aPlace ? P : 0) + (aYear ? Y : 0) + artistPts + titlePts : 0;
  const aDelta = slotOK ? aBase * mult : penaltyA;

  const lines: ResultLine[] = [];
  lines.push({ label: closer === 'c' ? 'Место в ленте — забрал вызов' : 'Место в ленте', pts: aPlace ? `+${P}` : '0', ok: aPlace, teamId: i.answeringId });
  const yearLabel = 'Точный год';
  lines.push({ label: `${yearLabel}${answer.year ? ` — ${answer.year}` : ''}`, pts: slotOK && aYear ? `+${Y}` : '0', ok: slotOK && aYear, teamId: i.answeringId });
  if (isSong) {
    lines.push({ label: 'Исполнитель', pts: artistPts ? `+${artistPts}` : '0', ok: !!artistPts, teamId: i.answeringId });
    lines.push({ label: 'Название', pts: titlePts ? `+${titlePts}` : '0', ok: !!titlePts, teamId: i.answeringId });
  }
  if (i.modifier && i.modifier !== 'skip') {
    lines.push({ label: `Модификатор ${MODIFIER_NAMES[i.modifier]}`, pts: slotOK ? `×${e.win}` : penaltyA ? `${penaltyA / F}` : '0', teamId: i.answeringId });
  }
  if (i.final) lines.push({ label: 'Финальный круг', pts: `×${F}`, teamId: i.answeringId });

  const deltas: Record<string, number> = { [i.answeringId]: aDelta };
  if (i.challenge) deltas[i.challenge.teamId] = (deltas[i.challenge.teamId] ?? 0) + cDelta;

  const cards = cardTo ? [{ teamId: cardTo, card }] : [];
  const burned = cardTo ? [] : [card];

  let headline: string;
  if (slotOK) headline = 'ВЕРНО!';
  else if (cardTo) headline = 'КАРТОЧКУ ЗАБРАЛ ВЫЗОВ!';
  else headline = 'МИМО!';

  return {
    deltas, cards, burned, lines, headline,
    verdict: slotOK ? 'correct' : 'wrong',
    comment: null,
    challenge: i.challenge ? { teamId: i.challenge.teamId, slot: i.challenge.slot, year: i.challenge.year, delta: cDelta, won: chWon || (cDelta > 0) } : undefined,
  };
}

/** Очки «обычной» карточки без вызова и модификатора — для Подарка и Ставки. */
export function scorePlain(cfg: Config, card: Card, timeline: { year: number }[], answer: Answer,
  verdicts: { artist: boolean | null; title: boolean | null }, final: boolean) {
  const slotOK = isSlotCorrect(timeline, answer.slot, card.year);
  if (!slotOK) return { slotOK, points: 0, yearOK: false, lines: [{ label: 'Место в ленте', pts: '0', ok: false }] as ResultLine[] };
  const F = final ? cfg.final.roundMultiplier : 1;
  const yearOK = answer.year === card.year;
  const isSong = card.kind === 'song';
  const a = isSong && verdicts.artist ? cfg.score.artist : 0;
  const t = isSong && verdicts.title ? cfg.score.title : 0;
  const lines: ResultLine[] = [
    { label: 'Место в ленте', pts: `+${cfg.score.placement}`, ok: true },
    { label: `Точный год${answer.year ? ` — ${answer.year}` : ''}`, pts: yearOK ? `+${cfg.score.exactYear}` : '0', ok: yearOK },
  ];
  if (isSong) {
    lines.push({ label: 'Исполнитель', pts: a ? `+${a}` : '0', ok: !!a });
    lines.push({ label: 'Название', pts: t ? `+${t}` : '0', ok: !!t });
  }
  return { slotOK, yearOK, lines, points: (cfg.score.placement + (yearOK ? cfg.score.exactYear : 0) + a + t) * F };
}
