// Звук на основном экране: фоновая музыка, песня Spotify, комментатор, эффекты по событиям.
import { useEffect, useRef, useState } from 'react';
import type { TvGame } from '../../state/tvStore';
import { setVolumes } from '../../audio/ctx';
import { startMusic, stopMusic } from '../../audio/music';
import { sfx } from '../../audio/sfx';
import { pickLine, speak } from '../../audio/commentator';
import {
  onDeviceLost, onSpotifyStatus, setMediaLabel, spotifyPause, spotifyPlay, spotifyResume, spotifySkip, spotifyStop, spotifyVolume,
  type SpotifyStatus,
} from '../../audio/spotify';
import { viewFor } from '../../engine/view';
import { currentSongs } from '../shared/util';
import type { Situation } from '../../engine/types';

export function useSpotifyStatus(g: TvGame) {
  const [st, setSt] = useState<{ s: SpotifyStatus; d: string }>({ s: 'off', d: '' });
  useEffect(() => { const off = onSpotifyStatus((s, d) => { setSt({ s, d }); g.setSpotifyStatus(s); }); return () => { off(); }; }, [g]);
  return st;
}

/** Эффективный режим песни на столе: «В игре» только если Spotify готов и есть прямая ссылка на трек. */
export function effectiveMode(g: TvGame, spotify: SpotifyStatus, url?: { kind: string } | null): 'in_game' | 'qr' {
  return g.state.config.music.mode === 'in_game' && spotify === 'ready' && url?.kind === 'track' ? 'in_game' : 'qr';
}

export function useTvAudio(g: TvGame, spotify: SpotifyStatus) {
  const s = g.state;
  const a = s.config.audio;
  useEffect(() => {
    setVolumes({ music: a.music, sfx: a.sfx, voice: a.voice, song: a.song, muted: a.muted });
    spotifyVolume(a.muted ? 0 : a.song);
  }, [a.music, a.sfx, a.voice, a.song, a.muted]);

  // фоновая 8-битная музыка: меню, лобби, настройки, финал; тишина во время песен и видео
  const menuPhase = ['lobby', 'final_bet', 'final_reveal', 'end'].includes(s.phase);
  useEffect(() => {
    if (menuPhase && !a.muted && a.music > 0) startMusic(); else stopMusic();
  }, [menuPhase, a.muted, a.music > 0]);
  useEffect(() => () => stopMusic(), []);

  // песня: команды из state.music
  const loaded = useRef<string | null>(null);
  const seq = useRef(s.music.seq);
  useEffect(() => {
    onDeviceLost(() => g.dispatch({ type: 'SET_LIVE', by: 'host', patch: { musicMode: 'qr' } }));
  }, [g]);
  useEffect(() => {
    if (s.music.seq === seq.current) return;
    seq.current = s.music.seq;
    const songs = currentSongs(viewFor(s, 'tv'));
    const src = songs[s.music.index ?? 0] ?? songs[0];
    const mode = effectiveMode(g, spotify, src);
    const cmd = s.music.cmd;
    if (cmd === 'stop') { loaded.current = null; spotifyStop(); return; }
    if (mode !== 'in_game' || !src?.trackId) return;
    setMediaLabel(`Timeless memories — карточка ${s.turn?.deckPos || ''}`.trim());
    if (cmd === 'play') {
      if (loaded.current === src.trackId) spotifyResume();
      else { loaded.current = src.trackId; spotifyPlay(src.trackId, s.config.music.startPositionMs); }
    } else if (cmd === 'restart') { loaded.current = src.trackId; spotifyPlay(src.trackId, 0); }
    else if (cmd === 'pause') spotifyPause();
    else if (cmd === 'skip') spotifySkip(s.config.music.skipSeconds);
  }, [s.music.seq]);
}

/** Комментатор + пиксельный ведущий: по каждому новому cue — реплика, голос и сценка. */
export function useCommentary(g: TvGame) {
  const s = g.state;
  const [bubble, setBubble] = useState<{ text: string; seq: number } | null>(null);
  const [talking, setTalking] = useState(false);
  const [hostCue, setHostCue] = useState<{ key: Situation; seq: number } | null>(null);
  const last = useRef(s.cue?.seq ?? 0);
  useEffect(() => {
    const c = s.cue;
    if (!c || c.seq === last.current) return;
    last.current = c.seq;
    // эффекты по ситуации
    const fx: Partial<Record<Situation, () => void>> = {
      exact_year: sfx.exact, correct_plain: sfx.correct, miss: sfx.wrong, challenge_won: sfx.correct, challenge_lost: sfx.wrong,
      blitz_win: sfx.exact, blitz_fail: sfx.wrong, lead_change: sfx.coin, winner: sfx.confetti, skip_turn: sfx.wrong,
    };
    fx[c.key]?.();
    if (s.config.host.enabled) setHostCue({ key: c.key, seq: c.seq });
    const mode = s.config.commentator.mode;
    const team = s.teams.find((t) => t.id === c.teamId);
    const line = pickLine(c.key, mode, s.config.commentator.profanity, !!team);
    if (!line) return;
    const text = line.text.replace(/\{команда\}/g, team ? `«${team.name}»` : '');
    setTimeout(() => speak(line, () => { setBubble({ text, seq: c.seq }); setTalking(true); }, () => {
      setTalking(false);
      setTimeout(() => setBubble((b) => (b?.seq === c.seq ? null : b)), 2500);
    }), c.key === 'modifier' ? 300 : 900);
  }, [s.cue?.seq]);
  return { bubble, talking, hostCue };
}

/** Эффекты на смену фазы */
export function usePhaseSfx(g: TvGame) {
  const s = g.state;
  const prev = useRef(s.phase);
  const prevCh = useRef(!!s.turn?.challenge);
  useEffect(() => {
    if (prev.current !== s.phase) {
      if (s.phase === 'play') sfx.card();
      if (s.phase === 'special') sfx.star();
      if (s.phase === 'modifier') sfx.modifier();
      if (s.phase === 'reveal' || s.phase === 'final_reveal') sfx.drumroll();
      prev.current = s.phase;
    }
    const ch = !!s.turn?.challenge;
    if (ch && !prevCh.current) sfx.siren();
    prevCh.current = ch;
  });
  const teams = s.teams.length;
  const prevTeams = useRef(teams);
  useEffect(() => { if (teams > prevTeams.current) sfx.join(); prevTeams.current = teams; }, [teams]);
}
