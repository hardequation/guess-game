// Реестр сценок: ключ ситуации комментатора → список сценок (на ключ может быть несколько — выбирается случайно).
// Новая сценка: файл в этой папке с draw(ctx, t) и duration + строка здесь. Движок править не нужно.
import type { Situation } from '../../engine/types';
import type { Scene } from './types';
import { game_start } from './game_start';
import { modifier } from './modifier';
import { exact_year } from './exact_year';
import { correct_plain } from './correct_plain';
import { miss } from './miss';
import { challenge_won } from './challenge_won';
import { challenge_lost } from './challenge_lost';
import { skip_turn } from './skip_turn';
import { lead_change } from './lead_change';
import { winner } from './winner';

export const SCENES: Partial<Record<Situation, Scene[]>> = {
  game_start: [game_start],
  modifier: [modifier],
  exact_year: [exact_year],
  correct_plain: [correct_plain],
  miss: [miss],
  challenge_won: [challenge_won],
  blitz_win: [challenge_won],
  challenge_lost: [challenge_lost],
  blitz_fail: [challenge_lost],
  skip_turn: [skip_turn],
  lead_change: [lead_change],
  winner: [winner],
};

export function sceneFor(key: Situation): Scene | null {
  const list = SCENES[key];
  return list?.length ? list[Math.floor(Math.random() * list.length)] : null;
}

export type { Scene };
