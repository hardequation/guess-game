import type { Action, Ctx, GameState, SpecialKind, SpecialState } from '../types';

/**
 * Модуль особой карточки. Новая карточка = новый файл с таким модулем + строка в реестре
 * (specials/index.ts) + число копий в config.special.copies.
 */
export type SpecialModule = {
  kind: SpecialKind;
  name: string;
  rule: string;
  /** Подготовить состояние карточки, когда она выпала */
  start(s: GameState, ctx: Ctx): SpecialState;
  /** Действие игрока/ведущего: a.op — операция */
  act(s: GameState, sp: SpecialState, a: Action, ctx: Ctx): void;
  /** Истёк дедлайн sp.deadline */
  timeout?(s: GameState, sp: SpecialState, ctx: Ctx): void;
  /** Ведущий поменял ✅/❌ текстового ответа — пересчитать итог */
  recompute?(s: GameState, sp: SpecialState, ctx: Ctx): void;
  /** Спрятать секреты (годы, ставки, ответы) для экранов до открытия */
  redact?(sp: SpecialState, viewer: string, s: GameState): void;
};
