// Все числа правил — здесь (ТЗ §13). Смена значения меняет поведение игры без правки другого кода.
import type { ModifierKind, SpecialKind, Theme } from '../engine/types';

export const DEFAULTS = {
  score: { placement: 10, exactYear: 10, artist: 5, title: 5, floor: 0 },
  challenge: { maxPerTurn: 1, windowSeconds: 10, yearInputSeconds: 20 },
  answer: { seconds: 0 }, // таймер ответа: 0 — выключен (стартует только после «Запустить»)
  modifier: {
    frequency: 'medium' as 'rare' | 'medium' | 'often',
    probability: { rare: 0.15, medium: 0.22, often: 0.4 },
    weights: { x2: 3, x3: 1, minus: 3, minus2: 2, risk2: 2, skip: 2 } as Record<ModifierKind, number>,
    enabled: { x2: true, x3: true, minus: true, minus2: true, risk2: true, skip: true } as Record<ModifierKind, boolean>,
    // win — множитель всех очков хода при верном месте; lose — штраф отвечающих при ошибке места
    // в единицах score.placement; stake — множитель «на кону» (для вызова). См. DECISIONS.md.
    effects: {
      x2: { win: 2, lose: 0, stake: 2 },
      x3: { win: 3, lose: 0, stake: 3 },
      minus: { win: 1, lose: 1, stake: 1 },
      minus2: { win: 1, lose: 2, stake: 2 },
      risk2: { win: 2, lose: 2, stake: 2 },
      skip: { win: 1, lose: 0, stake: 1 },
    } as Record<ModifierKind, { win: number; lose: number; stake: number }>,
  },
  blitz: {
    questions: 3,
    totalSeconds: 60,
    reward: 30,
    rewardMode: 'allOrNothing' as const,
    composition: { order: 1, year: 1, where: 1 },
    levels: ['easy', 'medium'] as string[],
  },
  songOrEvent: { reward: 20, eventEventShare: 0.2, answerSeconds: 0 },
  gift: { penalty: 10 },
  duel: { reward: 20, penalty: 20, refuseCost: 10 },
  stake: { max: 30 },
  double: { reward: 20 },
  auction: { reward: 30, seconds: 15, steps: [5, 10] },
  union: { base: 30, multiplier: 2 },
  special: {
    copies: { blitz: 4, songOrEvent: 4, gift: 3, duel: 3, stake: 3, double: 3, auction: 3, rewind: 2, union: 2 } as Record<SpecialKind, number>,
  },
  final: { roundMultiplier: 2, roundLength: 0 /* 0 = число команд */, lastBet: true },
  deck: {
    turnsPerTeam: 9,
    exactSize: 0, // 0 — считать как команды × ходы
    songShare: 0.6,
    specialShare: 0.15,
    themeShare: { pop: 0.45, sport: 0.3, history: 0.25, video: 0 } as Record<Theme, number>,
    foreignEnabled: true,
    foreignShare: 0.25,
    foreignShareOptions: [0.1, 0.15, 0.2, 0.25, 0.3, 0.5],
    decades: [] as number[], // пусто — все десятилетия
    tiers: [1, 2] as number[],
    minutesPerTurn: 2,
  },
  teams: { min: 2, max: 8 },
  music: {
    mode: 'in_game' as 'in_game' | 'qr',
    inGameTrackOnly: true,
    stopAt: 'turn_end' as const,
    skipSeconds: 15,
    startPositionMs: 0,
    /** Фон, пока команды думают и отвечают вслух (песня не играет). */
    bg: 'spotify' as 'off' | '8bit' | 'spotify',
    /** Ссылка на плейлист Spotify для фона; пусто — ищем по bgQuery. */
    bgPlaylist: 'https://open.spotify.com/playlist/1pozpcZmEpWLbZXc9zLdNP',
    bgQuery: 'quiz thinking music instrumental',
    /** Громкость фона относительно громкости песни. */
    bgVolume: 0.35,
  },
  commentator: { mode: 'classic' as 'classic' | 'adult' | 'off', profanity: false },
  host: { enabled: true, sceneSeconds: 3 },
  audio: { music: 0.5, sfx: 0.7, voice: 1, song: 0.8, muted: false },
  interstitials: { enabled: false, everyTurns: 5 },
  yearRange: { min: 1900, max: new Date().getFullYear() },
};

export type Config = typeof DEFAULTS;

export function cloneConfig(c: Config = DEFAULTS): Config {
  return JSON.parse(JSON.stringify(c));
}
