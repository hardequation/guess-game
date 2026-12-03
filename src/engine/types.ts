// Чистые типы движка. Движок не импортирует React и не трогает DOM.
import type { Config } from '../config/defaults';

export type Theme = 'pop' | 'sport' | 'history' | 'video';

export type Song = {
  id: string; kind: 'song';
  title: string; artist: string; year: number;
  spotifyUrl: string;
  lang: 'ru' | 'foreign';
  category?: string;
  fact?: string;
  tier: 1 | 2;
  aliases?: { title?: string[]; artist?: string[] };
  yearVerified: boolean;
  explicit?: boolean;
  reserve?: boolean;
};
export type EventCard = {
  id: string; kind: 'event';
  text: string; year: number;
  theme: 'pop' | 'sport' | 'history';
  subtheme?: string;
  yearVerified: boolean;
};
export type VideoCard = {
  id: string; kind: 'video';
  youtubeId: string; start?: number; end?: number;
  caption: string;
  year: number; theme: 'video';
  yearVerified: boolean;
};
export type Card = Song | EventCard | VideoCard;

/** Карточка, у которой скрыты ответы (что видят экраны до открытия). */
export type HiddenCard = Partial<Card> & { id: string; kind: Card['kind']; hidden?: boolean };

export type BlitzBase = { id: string; direction: string; level: 'easy' | 'medium'; tricky?: string; excludeKeys?: string[] };
export type BlitzQuestion =
  | (BlitzBase & { type: 'order'; text?: string; items: { text: string; year: number }[] })
  | (BlitzBase & { type: 'year'; text: string; year: number })
  | (BlitzBase & { type: 'where'; text: string; answer: string; aliases?: string[] });

export type BeforeAfterSide =
  | { kind: 'song'; songId?: string; text: string; year: number; qrUrl: string; qrType: 'spotify_track' | 'spotify_search' | 'yandex_search' }
  | { kind: 'event'; text: string; year: number };
export type BeforeAfterPair = {
  id: string;
  format: 'song_event' | 'event_event';
  a: BeforeAfterSide;
  b: BeforeAfterSide;
  theme: string;
  section: 'base' | 'extra' | 'final';
  hostComment?: string;
};

export type Situation =
  | 'game_start' | 'modifier' | 'exact_year' | 'correct_plain' | 'miss'
  | 'challenge_won' | 'challenge_lost' | 'lead_change' | 'blitz_win' | 'blitz_fail'
  | 'skip_turn' | 'winner';

export type CommentLine = {
  id: string; key: Situation; mode: 'classic' | '18+' | '18+mat';
  text: string; audio?: string | null; reference?: string | null;
};

export type Interstitial = { id: string; type: string; seconds: number; src?: string; component?: string; title?: string };

export type Content = {
  songs: Song[];
  events: EventCard[];
  videos: VideoCard[];
  blitz: BlitzQuestion[];
  beforeAfter: BeforeAfterPair[];
  interstitials: Interstitial[];
};

export type ModifierKind = 'x2' | 'x3' | 'minus' | 'minus2' | 'risk2' | 'skip';
export type SpecialKind = 'blitz' | 'songOrEvent' | 'gift' | 'duel' | 'stake' | 'double' | 'auction' | 'rewind' | 'union';

export type Marker = { kind: 'marker'; id: string };
export type DeckItem = Card | Marker;

export type Team = {
  id: string;
  name: string;
  color: string;
  score: number;
  timeline: Card[];        // отсортирована по году
  members: string[];
  online: number;          // подключённых телефонов
};

export type Answer = {
  slot: number;
  year: number | null;
  artist?: string;
  title?: string;
};

export type ResultLine = { label: string; pts: number | string; ok?: boolean; teamId?: string };

export type TurnResult = {
  deltas: Record<string, number>;
  cards: { teamId: string; card: Card }[];
  burned: Card[];
  lines: ResultLine[];
  headline: string;
  verdict: 'correct' | 'wrong' | 'neutral';
  comment: Situation | null;
  /** id команды, которую назовёт комментатор */
  commentTeam?: string;
  challenge?: { teamId: string; slot?: number | null; year: number | null; delta: number; won: boolean };
  /** Перемотка: убрать карточки из лент и пометить запись журнала отменённой */
  removeCards?: { teamId: string; cardId: string }[];
  rewindLog?: number;
};

export type Challenge = {
  by: string;
  pressedAt: number;
  deadline: number;          // до какого времени вводить место и год
  slot?: number | null;      // выбранный диапазон в ленте отвечающих
  year: number | null;
  confirmed: boolean;
  late?: boolean;            // не успели ввести год — вызов не засчитан
};

export type MusicState = {
  status: 'idle' | 'playing' | 'paused';
  startedAt: number | null;  // первое нажатие «Запустить» — старт таймера ответа
  seq: number;
  cmd: 'play' | 'pause' | 'restart' | 'skip' | 'stop' | null;
  index?: number;            // какая песня на столе (Двойная, пара «Что было раньше?»)
};

export type Turn = {
  no: number;                // сквозной номер хода
  teamId: string;
  deckPos: number;           // номер карточки колоды (1-based), 0 — без карточки
  modifier: ModifierKind | null;
  final: boolean;
  card: Card | null;
  answer: Answer | null;
  answerDeadline: number | null;
  challengeDeadline: number | null;
  challenge: Challenge | null;
  verdicts: { artist: boolean | null; title: boolean | null };
  suggestions: { artist: boolean | null; title: boolean | null };
  special: SpecialState | null;
  result: TurnResult | null;
};

export type SpecialState = { kind: SpecialKind; step: string; [k: string]: any };

export type LogEntry = {
  no: number;
  teamId: string;
  kind: 'turn' | SpecialKind | 'final_bet' | 'rewind' | 'skip';
  deltas: Record<string, number>;
  cards: { teamId: string; cardId: string }[];
  rewound?: boolean;
  note?: string;
};

export type Phase =
  | 'lobby' | 'modifier' | 'play' | 'challenge' | 'reveal' | 'special'
  | 'interstitial' | 'final_bet' | 'final_reveal' | 'end';

export type FinalBetState = {
  card: Card | null;
  bets: Record<string, { bet: number; slot: number } | undefined>;
  result: TurnResult | null;
};

export type Cue = { key: Situation; teamId?: string; seq: number };

export type GameState = {
  v: 1;
  room: string;
  mode: 'multi' | 'single';
  phase: Phase;
  config: Config;
  teams: Team[];
  order: string[];
  turnIdx: number;
  turnNo: number;
  deck: DeckItem[];
  deckTotal: number;
  specials: SpecialKind[];
  turn: Turn | null;
  final: { started: boolean; left: number };
  finalBet: FinalBetState | null;
  log: LogEntry[];
  journal: string[];          // журнал партии (seed, смены настроек)
  seed: number;
  rng: number;
  used: { cards: string[]; blitz: string[]; pairs: string[]; songs: string[] };
  /** карточки, сыгранные в прошлых партиях (из localStorage) — не выпадают, пока банк не пройден */
  history: { cards: string[]; blitz: string[]; pairs: string[] };
  ageConfirmed: boolean;
  cue: Cue | null;
  music: MusicState;
  interstitial: { id: string } | null;
  warnings: string[];
  updatedAt: number;
};

export type Ctx = { now: number; content: Content };

export type Action = { type: string; by: string; [k: string]: any };
