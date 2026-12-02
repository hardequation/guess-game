// Основной экран (ТВ / ноутбук): лобби, настройки, стол, заставки, финал.
import { useEffect, useMemo, useState } from 'react';
import type { Content } from '../../engine/types';
import { getTvGame, useTv, type TvGame } from '../../state/tvStore';
import { viewFor, type PublicState } from '../../engine/view';
import { Stage } from '../../ui/Stage';
import { Beams, DanceFloor, DiscoBall, Logo } from '../../ui/Decor';
import { MenuIcon, MuteIcon } from '../../ui/Icons';
import { TimelineChips } from '../../ui/Timeline';
import { PixelHost } from '../../ui/PixelHost';
import { Lobby } from './Lobby';
import { Settings } from './Settings';
import { ChallengePanel, PlayPanel, RevealPanel, musicCmd } from './Center';
import { SpecialView } from './SpecialView';
import { FinalBet, Winner } from './Final';
import { ModifierSplash } from './ModifierSplash';
import { PauseMenu, liveSet } from './PauseMenu';
import { ModifierBadge, Bubble } from './parts';
import { useCommentary, usePhaseSfx, useSpotifyStatus, useTvAudio } from './hooks';
import { spotifyInit, type SpotifyStatus } from '../../audio/spotify';
import { unlockAudio } from '../../audio/ctx';

export function TvApp({ content }: { content: Content }) {
  const g = useTv(useMemo(() => getTvGame(content), [content]));
  (window as any).__tm = g; // для отладки и автотестов
  const spotify = useSpotifyStatus(g);
  const [settings, setSettings] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { g.startNetwork(); unlockAudio(); spotifyInit(); return () => g.stop(); }, [g]);
  useTvAudio(g, spotify.s);
  usePhaseSfx(g);
  const com = useCommentary(g);
  const v = viewFor(g.state, 'tv');

  // клавиатура: пробел — пауза/запуск песни, Enter — следующий ход / открыть ответ, Esc — меню
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space' && g.state.turn) { e.preventDefault(); musicCmd(g, 'toggle'); }
      if (e.key === 'Escape') setMenu((m) => !m);
      if (e.key === 'Enter') {
        const ph = g.state.phase;
        if (ph === 'challenge') g.dispatch({ type: 'REVEAL', by: 'host' });
        else if (ph === 'reveal' || ph === 'final_reveal' || (ph === 'special' && g.state.turn?.result)) g.dispatch({ type: 'NEXT', by: 'host' });
        else if (ph === 'modifier') g.dispatch({ type: 'MODIFIER_DONE', by: 'host' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [g]);

  let body;
  if (v.phase === 'lobby') body = settings ? <Settings g={g} onClose={() => setSettings(false)} /> : <Lobby g={g} spotify={spotify} onSettings={() => setSettings(true)} />;
  else if (v.phase === 'end') body = <Winner g={g} v={v} />;
  else body = <Table g={g} v={v} spotify={spotify.s} openMenu={() => setMenu(true)} />;

  const showHost = v.config.host.enabled && v.phase !== 'lobby';
  return (
    <Stage>
      {body}
      {v.phase === 'modifier' && <ModifierSplash g={g} v={v} />}
      {showHost && (
        <div style={{ position: 'absolute', right: 40, bottom: 100, zIndex: 25, display: 'flex', alignItems: 'flex-end', gap: 14, pointerEvents: 'none' }}>
          <div style={{ border: '4px solid #2a1d48', borderRadius: 18, boxShadow: '0 0 0 3px #0b0614, 0 18px 40px -12px #000' }}>
            <PixelHost cue={com.hostCue} talking={com.talking} dancing={v.music.status === 'playing'} size={v.phase === 'end' ? 300 : 210} />
          </div>
        </div>
      )}
      {com.bubble && v.phase !== 'lobby' && (
        <div style={{ position: 'absolute', top: 18, left: '50%', transform: 'translateX(-50%)', zIndex: 26, maxWidth: 820, pointerEvents: 'none' }}><Bubble text={com.bubble.text} /></div>
      )}
      {menu && <PauseMenu g={g} spotify={spotify} onClose={() => setMenu(false)} />}
      {g.lastError && v.phase !== 'lobby' && <div className="err-toast" style={{ position: 'absolute' }}>{g.lastError}</div>}
    </Stage>
  );
}

function Podium({ v, t }: { v: PublicState; t: PublicState['teams'][number] }) {
  const active = v.turn?.teamId === t.id && v.phase !== 'final_bet' && v.phase !== 'final_reveal';
  const n = v.teams.length;
  const chip = n > 6 || t.timeline.length > 10 ? 12 : 14;
  return (
    <div style={{
      background: '#12123A', borderRadius: 18, padding: '12px 16px', border: `3px solid ${active ? '#FFD23F' : t.color}`,
      ...(active ? { animation: 'pulse 1.4s ease-in-out infinite' } : { boxShadow: `0 0 18px ${t.color}55` }), flex: '1 1 0', minHeight: 0, overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{ width: 16, height: 16, borderRadius: 4, background: t.color, boxShadow: `0 0 10px ${t.color}`, flex: 'none' }} />
          <div className="head" style={{ fontSize: 24, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
          {active && <div style={{ background: '#FFD23F', color: '#0A0A26', fontWeight: 800, fontSize: 13, padding: '4px 8px', borderRadius: 6, flex: 'none' }}>ХОДИТ</div>}
          {v.mode === 'multi' && !t.online && <div title="Телефон не подключён" style={{ width: 10, height: 10, borderRadius: '50%', background: '#FF2E4D', flex: 'none' }} />}
        </div>
        <div className="digit" style={{ fontSize: 26, color: '#FFD23F', textShadow: '0 0 12px rgba(255,210,63,.6)' }}>{t.score}</div>
      </div>
      <div style={{ marginTop: 10 }}><TimelineChips timeline={t.timeline} color={t.color} size={chip} /></div>
    </div>
  );
}

function HostBar({ g, v }: { g: TvGame; v: PublicState }) {
  const t = v.turn;
  const H = (type: string, extra: any = {}) => g.dispatch({ type, by: 'host', ...extra });
  const btns: [string, () => void, string?][] = [];
  if (v.phase === 'play' && t?.card && !t.answer) btns.push(['Заменить карточку', () => H('REPLACE_CARD'), 'ghost']);
  if (v.phase === 'challenge') btns.push(['ОТКРЫТЬ ОТВЕТ', () => H('REVEAL'), 'yellow']);
  if (v.phase === 'reveal' || (v.phase === 'special' && t?.result)) btns.push([v.deckLeft ? 'СЛЕДУЮЩИЙ ХОД' : 'К ФИНАЛУ', () => H('NEXT')]);
  if (v.phase === 'special' && t?.special?.kind === 'blitz' && t.special.step === 'running') btns.push(['Подсказка — 0', () => H('SP', { op: 'hint' }), 'ghost']);
  if (v.phase === 'special' && t?.special?.kind === 'auction' && t.special.step === 'bidding') btns.push(['Закрыть торги', () => H('SP', { op: 'close' }), 'ghost']);
  if (v.phase === 'final_bet') btns.push(['Открыть карточку', () => H('FINAL_REVEAL'), 'ghost']);
  if (v.phase === 'final_reveal') btns.push(['К ИТОГАМ', () => H('NEXT')]);
  if (v.phase === 'interstitial') btns.push(['Пропустить', () => H('INTERSTITIAL_DONE'), 'ghost']);
  if (!btns.length) return null;
  return (
    <div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
      {btns.map(([l, f, c]) => <button key={l} type="button" className={`btn sm ${c ?? ''}`} onClick={f}>{l}</button>)}
    </div>
  );
}

function Table({ g, v, spotify, openMenu }: { g: TvGame; v: PublicState; spotify: SpotifyStatus; openMenu: () => void }) {
  const now = () => Date.now();
  const half = Math.ceil(v.teams.length / 2);
  const left = v.teams.slice(0, half), right = v.teams.slice(half);
  const t = v.turn;
  const p = { g, v, spotify, now };
  let center = null;
  if (v.phase === 'play') center = <PlayPanel {...p} />;
  else if (v.phase === 'challenge') center = <ChallengePanel {...p} />;
  else if (v.phase === 'reveal') center = <RevealPanel {...p} />;
  else if (v.phase === 'special') center = <SpecialView {...p} />;
  else if (v.phase === 'final_bet' || v.phase === 'final_reveal') center = <FinalBet g={g} v={v} spotify={spotify} />;
  else if (v.phase === 'interstitial') center = <div className="head" style={{ fontSize: 50 }}>Рекламная пауза</div>;
  const wide = v.phase === 'reveal' || v.phase === 'special' || v.phase === 'final_bet' || v.phase === 'final_reveal';
  return (
    <>
      <Beams />
      <DanceFloor />
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '22px 40px 0', height: 92 }}>
        <Logo size={40} />
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {t?.final && <div style={{ padding: '10px 18px', background: '#FF3EA5', borderRadius: 10, fontWeight: 800, fontSize: 18 }}>ФИНАЛЬНЫЙ КРУГ ×{v.config.final.roundMultiplier}</div>}
          {v.config.commentator.mode === 'adult' && <div style={{ padding: '8px 14px', border: '2px solid #FF2E4D', color: '#FF2E4D', borderRadius: 10, fontWeight: 800, fontSize: 18 }}>18+</div>}
          {t && t.deckPos > 0 && <div style={{ padding: '10px 18px', border: '2px solid #23E5DB', borderRadius: 10, fontSize: 18, fontWeight: 600 }}>Карточка <span className="digit" style={{ fontSize: 16, color: '#FFD23F' }}>{t.deckPos} / {v.deckTotal}</span></div>}
          {v.mode === 'multi' && <div style={{ padding: '10px 18px', border: '2px solid #FF3EA5', borderRadius: 10, fontSize: 18, fontWeight: 600 }}>Комната <span className="digit" style={{ fontSize: 16, color: '#FF3EA5' }}>{v.room}</span></div>}
          <button type="button" className="btn xs ghost" aria-label="Звук" style={{ height: 48, width: 56 }} onClick={() => liveSet(g, { audio: { muted: !v.config.audio.muted } })}><MuteIcon muted={v.config.audio.muted} /></button>
          <button type="button" className="btn xs ghost" aria-label="Меню" style={{ height: 48, width: 56 }} onClick={openMenu}><MenuIcon /></button>
        </div>
      </div>
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: wide ? '330px 1fr 330px' : '410px 1fr 410px', gap: 26, padding: '14px 36px 0', height: 1080 - 92 - 84 - 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, paddingBottom: 10 }}>{left.map((x) => <Podium key={x.id} v={v} t={x} />)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, minHeight: 0, overflow: 'hidden' }}>
          {!wide && !(v.mode === 'single' && ['play', 'challenge', 'special'].includes(v.phase)) && <><div aria-hidden style={{ width: 2, height: 10, background: '#8C90B0', marginTop: -14 }} /><DiscoBall size={70} /></>}
          {t && <ModifierBadge m={t.modifier} cfg={v.config} final={t.final} />}
          <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', overflow: 'auto' }}>{center}</div>
          <div style={{ paddingBottom: 12 }}><HostBar g={g} v={v} /></div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, paddingBottom: v.config.host.enabled ? 240 : 10 }}>{right.map((x) => <Podium key={x.id} v={v} t={x} />)}</div>
      </div>
    </>
  );
}
