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
  challenge: { teamId: string; year: number } | null;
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

  let aBase = 0;           // очки отвечающих до множителей
  let aYear = yearOK;      // получают ли +10 за год
  let cDelta = 0;
  let cardTo: string | null = slotOK ? i.answeringId : null;
  let chWon = false;
  let chYearOK = false;
  let closer: 'a' | 'c' | 'tie' | null = null;

  if (i.challenge) {
    chYearOK = i.challenge.year === card.year;
    if (!slotOK && !chYearOK) {
      cDelta = -stake;
    } else if (!slotOK && chYearOK) {
      cardTo = i.challenge.teamId;
      cDelta = (P + Y) * mult;
      chWon = true;
    } else if (slotOK && !yearOK && !chYearOK) {
      const dA = Math.abs((answer.year ?? Infinity) - card.year);
      const dC = Math.abs(i.challenge.year - card.year);
      closer = dA < dC ? 'a' : dC < dA ? 'c' : 'tie';
      aYear = closer === 'a';
      cDelta = -stake + (closer === 'c' ? Y * mult : 0);
    } else if (slotOK && !yearOK && chYearOK) {
      cDelta = Y * mult;
      chWon = true;
    } else if (slotOK && yearOK && !chYearOK) {
      cDelta = -stake;
    } else {
      cDelta = 0;
    }
  }

  if (slotOK) aBase = P + (aYear ? Y : 0) + artistPts + titlePts;
  const aDelta = slotOK ? aBase * mult : penaltyA;

  const lines: ResultLine[] = [];
  lines.push({ label: 'Место в ленте', pts: slotOK ? `+${P}` : '0', ok: slotOK, teamId: i.answeringId });
  const yearLabel = closer === 'a' ? 'Год ближе, чем у вызова' : 'Точный год';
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
    challenge: i.challenge ? { teamId: i.challenge.teamId, year: i.challenge.year, delta: cDelta, won: chWon || (cDelta > 0) } : undefined,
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
