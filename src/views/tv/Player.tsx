// [ИЗМ-22] Экран песни: вместо названия — анимация проигрывателя; «▶ Запустить» / «⏸ Пауза», «↺ Сначала», «+15 с».
import { useEffect, useState } from 'react';
import { spotifyProgress } from '../../audio/spotify';
import { ForwardIcon, PauseIcon, PlayIcon, RestartIcon } from '../../ui/Icons';
import { QR } from '../../ui/QR';
import type { SongSource } from '../shared/util';

export function Vinyl({ spinning, size = 200 }: { spinning: boolean; size?: number }) {
  return (
    <div aria-hidden style={{
      width: size, height: size, borderRadius: '50%', flex: 'none',
      background: 'radial-gradient(circle, #FF3EA5 0 13%, #0A0A26 13.5% 15%, #1a1a1a 15.5%, #2b2b2b 30%, #151515 31%, #2b2b2b 45%, #111 46%, #2a2a2a 62%, #101010 63%, #262626 100%)',
      boxShadow: '0 0 40px rgba(155,92,255,.5), inset 0 0 0 3px #333',
      animation: spinning ? 'spin 1.8s linear infinite' : undefined,
    }} />
  );
}

export function Equalizer({ on, bars = 14, h = 70 }: { on: boolean; bars?: number; h?: number }) {
  const cols = ['#FF3EA5', '#23E5DB', '#FFD23F', '#9B5CFF', '#FF8A3D'];
  return (
    <div aria-hidden style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: h }}>
      {Array.from({ length: bars }, (_, i) => (
        <div key={i} style={{ width: 12, height: h, background: cols[i % 5], borderRadius: 3, transformOrigin: 'bottom', transform: on ? undefined : 'scaleY(.12)', animation: on ? `eq ${0.5 + (i % 4) * 0.17}s ease-in-out ${(i * 0.09).toFixed(2)}s infinite` : undefined }} />
      ))}
    </div>
  );
}

function Progress({ active }: { active: boolean }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(async () => { const r = await spotifyProgress(); if (r && r.dur) setP(r.pos / r.dur); }, 500);
    return () => clearInterval(t);
  }, [active]);
  return <div style={{ height: 10, borderRadius: 5, background: '#26265A', overflow: 'hidden', width: '100%' }}><div style={{ height: '100%', width: `${(p * 100).toFixed(1)}%`, background: 'linear-gradient(90deg,#9B5CFF,#FF3EA5)' }} /></div>;
}

export type MusicCmd = 'toggle' | 'restart' | 'skip';

export function MusicButtons({ status, onCmd, showExtra = true, big = true, skipSeconds = 15 }: { status: string; onCmd: (c: MusicCmd) => void; showExtra?: boolean; big?: boolean; skipSeconds?: number }) {
  const playing = status === 'playing';
  const first = status === 'idle';
  return (
    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
      <button type="button" className={`btn ${playing ? 'ghost' : 'teal'}${big ? '' : ' sm'}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => onCmd('toggle')}>
        {playing ? <PauseIcon size={big ? 26 : 20} /> : <PlayIcon size={big ? 26 : 20} color="#0A0A26" />}{playing ? 'ПАУЗА' : first ? 'ЗАПУСТИТЬ' : 'ДАЛЬШЕ'}
      </button>
      {showExtra && !first && (
        <>
          <button type="button" className={`btn ghost${big ? '' : ' sm'}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => onCmd('restart')}><RestartIcon size={22} />Сначала</button>
          <button type="button" className={`btn ghost${big ? '' : ' sm'}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => onCmd('skip')}><ForwardIcon size={22} />+{skipSeconds} с</button>
        </>
      )}
    </div>
  );
}

/** Карточка песни на ТВ: «В игре» — пластинка, эквалайзер, кнопки; «По QR» — QR + та же анимация (кнопка только запускает таймер). */
export function SongPlayer({ src, mode, status, onCmd, qrSize = 230, compact = false, slim = false, fallbackNote, skipSeconds }: {
  src: SongSource | null; mode: 'in_game' | 'qr'; status: string; onCmd: (c: MusicCmd) => void; qrSize?: number; compact?: boolean; slim?: boolean; fallbackNote?: string; skipSeconds: number;
}) {
  const playing = status === 'playing';
  if (slim) {
    // Узкая строка для режима «одно устройство»: место нужно под форму ответа.
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
        {mode === 'qr' && src ? <QR value={src.url} size={110} /> : <Vinyl spinning={playing} size={90} />}
        <Equalizer on={playing} bars={8} h={40} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          {mode === 'qr' && src && <div style={{ fontSize: 15, color: '#C9CCE0' }}>QR откроет: <b>{src.label}</b></div>}
          {fallbackNote && <div style={{ fontSize: 15, color: '#FFD23F', fontWeight: 600 }}>{fallbackNote}</div>}
          <MusicButtons status={status} onCmd={onCmd} showExtra={mode === 'in_game'} big={false} skipSeconds={skipSeconds} />
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 10 : 16, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        {mode === 'qr' && src ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <QR value={src.url} size={qrSize} />
            <div style={{ fontSize: 17, color: '#C9CCE0' }}>Откроется: <b>{src.label}</b></div>
          </div>
        ) : <Vinyl spinning={playing} size={compact ? 140 : 210} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          {mode === 'qr' && <Vinyl spinning={playing} size={compact ? 90 : 120} />}
          <Equalizer on={playing} bars={compact ? 10 : 14} h={compact ? 50 : 70} />
        </div>
      </div>
      {fallbackNote && <div style={{ background: '#3A3210', border: '2px solid #FFD23F', color: '#FFD23F', padding: '8px 16px', borderRadius: 10, fontWeight: 600 }}>{fallbackNote}</div>}
      {mode === 'in_game' && <div style={{ width: compact ? 420 : 560 }}><Progress active={playing} /></div>}
      {status === 'idle' && <div style={{ fontSize: 19, color: '#C9CCE0' }}>{mode === 'in_game' ? 'Нажмите, когда команда готова слушать' : 'Отсканируйте код и включите трек, потом нажмите «Запустить»'}</div>}
      <MusicButtons status={status} onCmd={onCmd} showExtra={mode === 'in_game'} big={!compact} skipSeconds={skipSeconds} />
    </div>
  );
}
