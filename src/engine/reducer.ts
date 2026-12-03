// reducer(state, action, ctx) → state. Хост — единственный источник истины; телефоны шлют действия.
import { cloneConfig, DEFAULTS, type Config } from '../config/defaults';
import type { Action, Card, Ctx, GameState, ModifierKind, Situation, Song, SpecialKind, Team, Turn } from './types';
import {
  activeTeamId, applyResult, assert, canActAs, commentFor, cue, extraCard, finalLen, isAdult, markUsed,
  ranking, RuleError, TEAM_COLORS, team, textSuggestions, validateAnswer,
} from './core';
import { buildDeck, buildSpecialPile, songAllowed } from './deck';
import { int, next, sample, shuffle, weighted } from './rng';
import { scoreNormalTurn, scorePlain } from './scoring';
import { specialModule, SPECIALS } from './specials';
import { isSlotCorrect, slotYearRange } from './timeline';

export function initialState(room: string, config: Config = cloneConfig(DEFAULTS)): GameState {
  return {
    v: 1, room, mode: 'multi', phase: 'lobby', config, teams: [], order: [], turnIdx: 0, turnNo: 0,
    deck: [], deckTotal: 0, specials: [], turn: null, final: { started: false, left: 0 }, finalBet: null,
    log: [], journal: [], seed: 0, rng: 1, used: { cards: [], blitz: [], pairs: [], songs: [] },
    history: { cards: [], blitz: [], pairs: [] }, ageConfirmed: false, cue: null,
    music: { status: 'idle', startedAt: null, seq: 0, cmd: null }, interstitial: null, warnings: [], updatedAt: 0,
  };
}

const HOST_ONLY = new Set([
  'SET_CONFIG', 'START_GAME', 'MODIFIER_DONE', 'CLOSE_CHALLENGE', 'REVEAL', 'SET_VERDICT', 'NEXT', 'REPLACE_CARD',
  'SET_LIVE', 'NEW_GAME', 'REMOVE_TEAM', 'SET_MODE', 'INTERSTITIAL_DONE', 'TIMEOUT', 'FINAL_REVEAL', 'SET_HISTORY', 'CONFIRM_AGE',
]);

/** Применить действие. Бросает RuleError, если действие сейчас не разрешено. */
export function reduce(state: GameState, a: Action, ctx: Ctx): GameState {
  if (HOST_ONLY.has(a.type)) assert(a.by === 'host', 'Только ведущий');
  const s: GameState = structuredClone(state);
  s.updatedAt = ctx.now;
  switch (a.type) {
    // ---------- лобби ----------
    case 'ADD_TEAM': {
      assert(s.teams.length < s.config.teams.max, `Команд не больше ${s.config.teams.max}`);
      const name = String(a.name ?? '').trim().slice(0, 24) || `Команда ${s.teams.length + 1}`;
      assert(!s.teams.some((t) => t.name.toLowerCase() === name.toLowerCase()), 'Такое название уже есть');
      const id = a.id ?? `t${Date.now().toString(36)}${s.teams.length}`;
      const usedColors = new Set(s.teams.map((t) => t.color));
      const color = TEAM_COLORS.find((c) => !usedColors.has(c)) ?? TEAM_COLORS[s.teams.length % TEAM_COLORS.length];
      const t: Team = { id, name, color, score: 0, timeline: [], members: a.player ? [String(a.player).slice(0, 24)] : [], online: 0 };
      if (s.phase !== 'lobby') assert(false, 'Игра уже идёт');
      s.teams.push(t);
      return s;
    }
    case 'RENAME_TEAM': {
      assert(canActAs(a.by, a.teamId), 'Нельзя');
      const name = String(a.name ?? '').trim().slice(0, 24);
      assert(name, 'Пустое название');
      team(s, a.teamId).name = name;
      return s;
    }
    case 'JOIN_TEAM': {
      assert(canActAs(a.by, a.teamId), 'Нельзя');
      const t = team(s, a.teamId);
      const p = String(a.player ?? '').trim().slice(0, 24);
      if (p && !t.members.includes(p)) t.members.push(p);
      return s;
    }
    case 'SET_ONLINE': {
      assert(a.by === 'host', 'Только ведущий');
      for (const t of s.teams) t.online = a.online?.[t.id] ?? 0;
      return s;
    }
    case 'REMOVE_TEAM':
      assert(s.phase === 'lobby', 'Игра уже идёт');
      s.teams = s.teams.filter((t) => t.id !== a.teamId);
      return s;
    case 'SET_MODE':
      assert(s.phase === 'lobby', 'Игра уже идёт');
      s.mode = a.mode === 'single' ? 'single' : 'multi';
      return s;
    case 'SET_CONFIG':
      assert(s.phase === 'lobby', 'Настройки партии меняются в лобби');
      s.config = a.config;
      return s;
    case 'SET_HISTORY':
      s.history = a.history;
      return s;
    case 'START_GAME':
      startGame(s, a, ctx);
      return s;
    case 'NEW_GAME': {
      const fresh = initialState(s.room, s.config);
      fresh.mode = s.mode;
      fresh.history = s.history;
      fresh.ageConfirmed = s.ageConfirmed;
      fresh.teams = s.teams.map((t) => ({ ...t, score: 0, timeline: [] }));
      return fresh;
    }

    // ---------- настройки по ходу партии (ИЗМ-17, ИЗМ-18, ИЗМ-22) ----------
    case 'CONFIRM_AGE':
      s.ageConfirmed = true;
      return s;
    case 'SET_LIVE':
      setLive(s, a.patch ?? {}, ctx);
      return s;

    // ---------- ход ----------
    case 'MODIFIER_DONE': {
      assert(s.phase === 'modifier' && s.turn, 'Нет модификатора');
      if (s.turn.modifier === 'skip') {
        s.turn.result = { deltas: {}, cards: [], burned: [], lines: [], headline: 'ПРОПУСК ХОДА', verdict: 'neutral', comment: 'skip_turn' };
        s.log.push({ no: s.turn.no, teamId: s.turn.teamId, kind: 'skip', deltas: {}, cards: [] });
        cue(s, 'skip_turn', s.turn.teamId);
        endTurn(s, ctx);
        return s;
      }
      drawNormal(s, ctx);
      return s;
    }
    case 'MUSIC': {
      assert(s.turn, 'Нет карточки');
      const answering = s.turn.special?.answerer ?? s.turn.teamId;
      assert(a.by === 'host' || a.by === answering || s.phase === 'special', 'Музыкой управляет ведущий или отвечающая команда');
      const cmd = a.cmd as 'play' | 'pause' | 'toggle' | 'restart' | 'skip';
      const m = s.music;
      const c = cmd === 'toggle' ? (m.status === 'playing' ? 'pause' : 'play') : cmd;
      if (c === 'play' || c === 'restart' || c === 'skip') {
        if (!m.startedAt) {
          m.startedAt = ctx.now;
          if (s.config.answer.seconds > 0 && s.phase === 'play') s.turn.answerDeadline = ctx.now + s.config.answer.seconds * 1000;
        }
        m.status = 'playing';
      }
      if (c === 'pause') m.status = 'paused';
      m.cmd = c;
      if (typeof a.index === 'number') m.index = a.index;
      m.seq++;
      return s;
    }
    case 'ANSWER': {
      assert(s.phase === 'play' && s.turn?.card, 'Сейчас не время отвечать');
      assert(canActAs(a.by, s.turn.teamId), 'Сейчас отвечает другая команда');
      const t = team(s, s.turn.teamId);
      validateAnswer(s, t.timeline, a.answer);
      const ans = { slot: a.answer.slot, year: a.answer.year, artist: s.turn.card.kind === 'song' ? String(a.answer.artist ?? '').slice(0, 80) : undefined, title: s.turn.card.kind === 'song' ? String(a.answer.title ?? '').slice(0, 80) : undefined };
      s.turn.answer = ans;
      const sug = textSuggestions(s.turn.card, ans);
      s.turn.suggestions = sug;
      s.turn.verdicts = { ...sug };
      s.turn.answerDeadline = null;
      if (s.teams.length > 1) {
        s.phase = 'challenge';
        s.turn.challengeDeadline = ctx.now + s.config.challenge.windowSeconds * 1000;
      } else toReveal(s);
      return s;
    }
    case 'CHALLENGE': {
      assert(s.phase === 'challenge' && s.turn, 'Окно вызова закрыто');
      const who = a.as ?? a.by;
      assert(canActAs(a.by, who) && who !== s.turn.teamId && s.teams.some((t) => t.id === who), 'Вызов бросает другая команда');
      assert(!s.turn.challenge, 'Вызов уже бросили');
      assert(!s.turn.challengeDeadline || ctx.now <= s.turn.challengeDeadline + 500, 'Окно вызова закрыто');
      s.turn.challenge = { by: who, pressedAt: ctx.now, deadline: ctx.now + s.config.challenge.yearInputSeconds * 1000, year: null, confirmed: false };
      s.turn.challengeDeadline = null;
      return s;
    }
    case 'CHALLENGE_YEAR': {
      const ch = s.turn?.challenge;
      assert(s.phase === 'challenge' && ch && !ch.confirmed && !ch.late, 'Нет вызова');
      assert(canActAs(a.by, ch.by), 'Это не ваш вызов');
      assert(ctx.now <= ch.deadline + 500, 'Время на ввод года вышло');
      const tl = team(s, s.turn!.teamId).timeline;
      const slot = Number(a.slot);
      assert(Number.isInteger(slot) && slot >= 0 && slot <= tl.length, 'Выберите место в ленте');
      const y = Number(a.year);
      assert(Number.isInteger(y), 'Введите точный год');
      const [lo, hi] = slotYearRange(tl, slot, s.config.yearRange.min, s.config.yearRange.max);
      assert(y >= lo && y <= hi, `Год должен быть в пределах выбранного места: ${lo}–${hi}`);
      ch.slot = slot;
      ch.year = y;
      ch.confirmed = true;
      return s;
    }
    case 'CLOSE_CHALLENGE':
    case 'REVEAL': {
      assert(s.phase === 'challenge', 'Сейчас нечего открывать');
      const ch = s.turn!.challenge;
      if (ch && !ch.confirmed) ch.late = true;
      toReveal(s);
      return s;
    }
    case 'SET_VERDICT': {
      assert(s.turn, 'Нет хода');
      const field = a.field === 'artist' ? 'artist' : 'title';
      if (s.phase === 'reveal') {
        s.turn.verdicts[field] = !!a.ok;
        computeReveal(s);
        return s;
      }
      if (s.phase === 'special' && s.turn.special) {
        specialModule(s.turn.special.kind).act(s, s.turn.special, { type: 'SP', by: 'host', op: 'verdict', field, ok: a.ok }, ctx);
        return s;
      }
      assert(false, 'Сейчас нечего подтверждать');
      return s;
    }
    case 'REPLACE_CARD': {
      assert(s.phase === 'play' && s.turn?.card && !s.turn.answer, 'Заменить можно до ответа');
      const old = s.turn.card;
      s.turn.card = extraCard(s, ctx, old.kind === 'song' ? 'song' : 'event');
      s.music = { status: 'idle', startedAt: null, seq: s.music.seq + 1, cmd: 'stop' };
      s.journal.push(`Ход ${s.turn.no}: карточка ${old.id} заменена на ${s.turn.card.id}`);
      return s;
    }
    case 'SP': {
      assert(s.phase === 'special' && s.turn?.special, 'Сейчас нет особой карточки');
      assert(!s.turn.result || s.turn.special.step === 'reveal' || a.op === 'override', 'Карточка уже сыграна');
      specialModule(s.turn.special.kind).act(s, s.turn.special, a, ctx);
      return s;
    }
    case 'TIMEOUT':
      timeouts(s, ctx);
      return s;
    case 'NEXT': {
      if (s.phase === 'reveal' || (s.phase === 'special' && s.turn?.result)) {
        commitTurn(s, ctx);
        return s;
      }
      if (s.phase === 'final_reveal') {
        commitFinal(s);
        return s;
      }
      if (s.phase === 'interstitial') { s.interstitial = null; beginTurn(s, ctx); return s; }
      assert(false, 'Сначала завершите ход');
      return s;
    }
    case 'INTERSTITIAL_DONE':
      assert(s.phase === 'interstitial', 'Нет вставки');
      s.interstitial = null;
      beginTurn(s, ctx);
      return s;

    // ---------- финал ----------
    case 'FINAL_BET': {
      assert(s.phase === 'final_bet' && s.finalBet, 'Сейчас не последняя ставка');
      const who = a.as ?? a.by;
      assert(canActAs(a.by, who), 'Нельзя');
      const t = team(s, who);
      const bet = Number(a.bet), slot = Number(a.slot);
      assert(Number.isInteger(bet) && bet >= 0 && bet <= t.score, `Ставка от 0 до ${t.score}`);
      assert(Number.isInteger(slot) && slot >= 0 && slot <= t.timeline.length, 'Выберите место в ленте');
      s.finalBet.bets[who] = { bet, slot };
      if (s.teams.every((x) => s.finalBet!.bets[x.id])) finalReveal(s);
      return s;
    }
    case 'FINAL_REVEAL':
      assert(s.phase === 'final_bet', 'Нет ставок');
      for (const t of s.teams) if (!s.finalBet!.bets[t.id]) s.finalBet!.bets[t.id] = { bet: 0, slot: 0 };
      finalReveal(s);
      return s;
  }
  throw new RuleError(`Неизвестное действие ${a.type}`);
}

// ======================================================================

function startGame(s: GameState, a: Action, ctx: Ctx) {
  assert(s.phase === 'lobby', 'Игра уже идёт');
  assert(s.teams.length >= s.config.teams.min, `Нужно минимум ${s.config.teams.min} команды`);
  s.seed = Number(a.seed) | 0 || 1;
  s.rng = s.seed;
  s.journal.push(`Старт партии: seed ${s.seed}, команд ${s.teams.length}, режим ${s.mode === 'single' ? 'одно устройство' : 'телефоны'}`);
  s.order = shuffle(s, s.teams.map((t) => t.id));
  for (const t of s.teams) { t.score = 0; t.timeline = []; }
  s.used = { cards: [], blitz: [], pairs: [], songs: [] };
  s.log = [];
  s.turnIdx = 0; s.turnNo = 0;
  s.final = { started: false, left: 0 };
  s.finalBet = null;
  const built = buildDeck(s, ctx.content, {
    config: s.config, teams: s.teams.length, adult: isAdult(s), exclude: new Set(), history: new Set(s.history.cards),
  });
  s.deck = built.deck;
  s.deckTotal = built.deck.length;
  s.warnings = built.warnings;
  if (built.historyReset) s.journal.push('Банк карточек пройден целиком — сыгранные раньше карточки снова в игре');
  for (const c of s.deck) if (c.kind !== 'marker') markUsed(s, c);
  // стартовая открытая карточка каждой команды — из банка сверх колоды
  for (const id of s.order) {
    const c = extraCard(s, ctx);
    team(s, id).timeline = [c];
  }
  const kinds = (Object.keys(SPECIALS) as SpecialKind[]).filter((k) => (s.config.special.copies[k] ?? 0) > 0);
  s.specials = buildSpecialPile(s, s.config, kinds);
  cue(s, 'game_start');
  beginTurn(s, ctx);
}

function newTurn(s: GameState, teamId: string): Turn {
  return {
    no: ++s.turnNo, teamId, deckPos: 0, modifier: null, final: s.final.started, card: null, answer: null,
    answerDeadline: null, challengeDeadline: null, challenge: null,
    verdicts: { artist: null, title: null }, suggestions: { artist: null, title: null }, special: null, result: null,
  };
}

function rollModifier(s: GameState): ModifierKind | null {
  const cfg = s.config.modifier;
  const p = cfg.probability[cfg.frequency] ?? 0;
  if (next(s) >= p) return null;
  const w: Partial<Record<ModifierKind, number>> = {};
  for (const [k, v] of Object.entries(cfg.weights) as [ModifierKind, number][]) if (cfg.enabled[k]) w[k] = v;
  return weighted(s, w);
}

export function beginTurn(s: GameState, ctx: Ctx) {
  s.music = { status: 'idle', startedAt: null, seq: s.music.seq + 1, cmd: 'stop' };
  if (!s.deck.length) {
    if (s.config.final.lastBet) {
      s.phase = 'final_bet';
      s.turn = null;
      s.finalBet = { card: extraCard(s, ctx), bets: {}, result: null };
    } else {
      s.phase = 'end';
      s.turn = null;
      cue(s, 'winner', ranking(s.teams)[0]?.id);
    }
    return;
  }
  if (!s.final.started && s.deck.length <= finalLen(s)) {
    s.final.started = true;
    s.journal.push(`Финальный круг: ${s.deck.length} карточек, все очки ×${s.config.final.roundMultiplier}`);
  }
  const tid = activeTeamId(s);
  s.turn = newTurn(s, tid);
  const top = s.deck[0];
  if (top.kind === 'marker') {
    s.deck.shift();
    s.turn.deckPos = s.deckTotal - s.deck.length;
    if (!s.specials.length) {
      const kinds = (Object.keys(SPECIALS) as SpecialKind[]).filter((k) => (s.config.special.copies[k] ?? 0) > 0);
      s.specials = buildSpecialPile(s, s.config, kinds);
    }
    const kind = s.specials.shift();
    if (!kind) { s.turn.deckPos = 0; drawNormal(s, ctx); return; }
    s.phase = 'special';
    s.turn.special = specialModule(kind).start(s, ctx);
    return;
  }
  const mod = s.final.started ? null : rollModifier(s);
  if (mod) {
    s.turn.modifier = mod;
    s.phase = 'modifier';
    cue(s, 'modifier', tid);
    return;
  }
  drawNormal(s, ctx);
}

function drawNormal(s: GameState, ctx: Ctx) {
  void ctx;
  const turn = s.turn!;
  const top = s.deck.shift() as Card;
  turn.card = top;
  turn.deckPos = s.deckTotal - s.deck.length;
  s.phase = 'play';
}

function toReveal(s: GameState) {
  s.phase = 'reveal';
  s.turn!.challengeDeadline = null;
  computeReveal(s);
}

function computeReveal(s: GameState) {
  const t = s.turn!;
  const ch = t.challenge && t.challenge.confirmed && t.challenge.year !== null && typeof t.challenge.slot === 'number' ? { teamId: t.challenge.by, slot: t.challenge.slot, year: t.challenge.year } : null;
  t.result = scoreNormalTurn({
    cfg: s.config, card: t.card!, timeline: team(s, t.teamId).timeline, answer: t.answer!, verdicts: t.verdicts,
    modifier: t.modifier, final: t.final, answeringId: t.teamId, challenge: ch,
  });
}

function commitTurn(s: GameState, ctx: Ctx) {
  const t = s.turn!;
  const r = t.result!;
  const kind = t.special ? t.special.kind : 'turn';
  const { leadChanged } = applyResult(s, r, { no: t.no, teamId: t.teamId, kind });
  let c: { key: Situation | null; team?: string };
  if (!t.special) {
    c = commentFor(r, t.teamId, leadChanged);
    if (c.key === 'correct_plain' && t.answer?.year === t.card?.year) c.key = 'exact_year';
  } else if (r.comment) c = { key: r.comment, team: r.commentTeam ?? t.teamId };
  else if (leadChanged) c = { key: 'lead_change', team: leadChanged };
  else if (r.verdict === 'correct') c = { key: 'correct_plain', team: r.commentTeam ?? t.teamId };
  else if (r.verdict === 'wrong') c = { key: 'miss', team: r.commentTeam ?? t.teamId };
  else c = { key: null };
  if (c.key) cue(s, c.key, c.team);
  endTurn(s, ctx);
}

function endTurn(s: GameState, ctx: Ctx) {
  s.turnIdx = (s.turnIdx + 1) % Math.max(1, s.order.length);
  s.music = { status: 'idle', startedAt: null, seq: s.music.seq + 1, cmd: 'stop' };
  // [ИЗМ-14] Вставки между ходами: состояние заложено, по умолчанию выключено и пропускается
  const ints = ctx.content.interstitials;
  const ic = s.config.interstitials;
  if (ic.enabled && ints.length && s.deck.length && s.turnNo % Math.max(1, ic.everyTurns) === 0) {
    s.phase = 'interstitial';
    s.interstitial = { id: ints[int(s, ints.length)].id };
    s.turn = null;
    return;
  }
  beginTurn(s, ctx);
}

function finalReveal(s: GameState) {
  const fb = s.finalBet!;
  const card = fb.card!;
  const deltas: Record<string, number> = {};
  const lines = s.teams.map((t) => {
    const b = fb.bets[t.id]!;
    const ok = isSlotCorrect(t.timeline, b.slot, card.year);
    deltas[t.id] = ok ? b.bet : -b.bet;
    return { label: t.name, pts: ok ? `+${b.bet}` : `−${b.bet}`, ok, teamId: t.id };
  });
  fb.result = {
    deltas, cards: [], burned: [], lines, headline: 'ПОСЛЕДНЯЯ СТАВКА', verdict: 'neutral', comment: null,
  };
  s.phase = 'final_reveal';
}

function commitFinal(s: GameState) {
  const fb = s.finalBet!;
  applyResult(s, fb.result!, { no: ++s.turnNo, teamId: 'all', kind: 'final_bet' });
  s.phase = 'end';
  cue(s, 'winner', ranking(s.teams)[0]?.id);
}

function timeouts(s: GameState, ctx: Ctx) {
  const t = s.turn;
  if (s.phase === 'challenge' && t) {
    if (t.challenge && !t.challenge.confirmed && !t.challenge.late && ctx.now >= t.challenge.deadline) {
      t.challenge.late = true;
      toReveal(s);
      return;
    }
    if (!t.challenge && t.challengeDeadline && ctx.now >= t.challengeDeadline) {
      toReveal(s);
      return;
    }
  }
  if (s.phase === 'special' && t?.special && t.special.deadline && ctx.now >= t.special.deadline) {
    specialModule(t.special.kind).timeout?.(s, t.special, ctx);
  }
}

/** Смена комментатора/мата/режима музыки/громкости прямо в партии (ИЗМ-17, ИЗМ-18, ИЗМ-22). */
function setLive(s: GameState, patch: any, ctx: Ctx) {
  const before = isAdult(s);
  const c = s.config;
  if (patch.commentatorMode) {
    if (patch.commentatorMode === 'adult' && !s.ageConfirmed) {
      assert(patch.ageConfirmed, 'Подтвердите возраст 18+');
      s.ageConfirmed = true;
    }
    c.commentator.mode = patch.commentatorMode;
  }
  if (typeof patch.profanity === 'boolean') c.commentator.profanity = patch.profanity;
  if (patch.musicMode === 'in_game' || patch.musicMode === 'qr') c.music.mode = patch.musicMode;
  if (patch.musicBg === 'off' || patch.musicBg === '8bit' || patch.musicBg === 'spotify') c.music.bg = patch.musicBg;
  if (patch.audio) Object.assign(c.audio, patch.audio);
  if (typeof patch.hostEnabled === 'boolean') c.host.enabled = patch.hostEnabled;
  if (typeof patch.answerSeconds === 'number') c.answer.seconds = Math.max(0, patch.answerSeconds | 0);
  if (typeof patch.songOrEventSeconds === 'number') c.songOrEvent.answerSeconds = Math.max(0, patch.songOrEventSeconds | 0);
  const changes = Object.keys(patch).filter((k) => k !== 'ageConfirmed' && k !== 'audio').map((k) => `${k}=${patch[k]}`);
  if (changes.length) s.journal.push(`Ход ${s.turnNo}: ${changes.join(', ')}`);
  const after = isAdult(s);
  if (before !== after && s.phase !== 'lobby') adjustExplicit(s, ctx, after);
}

/** [ИЗМ-18] Песни с матом: убрать из несыгранной части колоды или подмешать при включении 18+. */
export function adjustExplicit(s: GameState, ctx: Ctx, adult: boolean) {
  const used = new Set(s.used.cards);
  const replace = (idx: number, pool: Song[]) => {
    const fresh = pool.filter((x) => !used.has(x.id));
    if (!fresh.length) return false;
    const pickd = fresh[int(s, fresh.length)];
    used.add(pickd.id);
    markUsed(s, pickd);
    s.deck[idx] = pickd;
    return true;
  };
  if (!adult) {
    const clean = ctx.content.songs.filter((x) => x.lang === 'ru' && songAllowed(x, s.config, false));
    s.deck.forEach((c, i) => { if (c.kind === 'song' && c.explicit) replace(i, clean); });
  } else {
    const ruAll = ctx.content.songs.filter((x) => x.lang === 'ru' && songAllowed(x, s.config, true));
    const explicit = ruAll.filter((x) => x.explicit);
    if (!explicit.length || !ruAll.length) return;
    const idxs = s.deck.map((c, i) => (c.kind === 'song' && c.lang === 'ru' && !c.explicit ? i : -1)).filter((i) => i >= 0);
    const k = Math.round((idxs.length * explicit.length) / ruAll.length);
    for (const i of sample(s, idxs, k)) replace(i, explicit);
  }
}

export { scorePlain };
