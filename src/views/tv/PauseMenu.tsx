// Меню паузы: режим комментатора, мат, звук, мьют, режим песни, ведущий — без сброса партии (ИЗМ-17, ИЗМ-22).
import type { TvGame } from '../../state/tvStore';
import { QR } from '../../ui/QR';
import { hostUrl, joinUrl } from './links';
import { SpotifyBadge } from './Lobby';
import type { SpotifyStatus } from '../../audio/spotify';

export function liveSet(g: TvGame, patch: any) {
  if (patch.commentatorMode === 'adult' && !g.state.ageConfirmed) {
    if (!window.confirm('Комментатор 18+: шутки для взрослых. Всем в комнате есть 18 лет?')) return;
    patch = { ...patch, ageConfirmed: true };
  }
  g.dispatch({ type: 'SET_LIVE', by: 'host', patch });
}

export function PauseMenu({ g, spotify, onClose }: { g: TvGame; spotify: { s: SpotifyStatus; d: string }; onClose: () => void }) {
  const s = g.state, c = s.config;
  const vol = (k: 'music' | 'sfx' | 'voice' | 'song', label: string) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 19 }}>
      <span style={{ width: 160 }}>{label}</span>
      <input type="range" min={0} max={100} value={Math.round(c.audio[k] * 100)} onChange={(e) => liveSet(g, { audio: { [k]: Number(e.target.value) / 100 } })} style={{ flex: 1, accentColor: '#FF3EA5' }} />
      <b style={{ width: 50 }}>{Math.round(c.audio[k] * 100)}</b>
    </label>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, background: 'rgba(5,5,26,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div className="panel" style={{ width: 1500, padding: 34, display: 'grid', gridTemplateColumns: '1fr 1fr 360px', gap: 34 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="head" style={{ fontSize: 40 }}>Пауза</div>
          <div style={{ fontWeight: 800, color: '#B8BBE0' }}>КОММЕНТАТОР</div>
          <div className="seg">
            {(['classic', 'adult', 'off'] as const).map((m, i) => <button key={m} type="button" aria-pressed={c.commentator.mode === m} onClick={() => liveSet(g, { commentatorMode: m, ...(m !== 'adult' ? { profanity: false } : {}) })}>{['Классический', '18+', 'Выключен'][i]}</button>)}
          </div>
          {c.commentator.mode === 'adult' && (
            <div className="seg"><button type="button" aria-pressed={!c.commentator.profanity} onClick={() => liveSet(g, { profanity: false })}>Без мата</button><button type="button" aria-pressed={c.commentator.profanity} onClick={() => liveSet(g, { profanity: true })}>С матом</button></div>
          )}
          <div style={{ fontWeight: 800, color: '#B8BBE0' }}>ПЕСНИ</div>
          <div className="seg">
            <button type="button" aria-pressed={c.music.mode === 'in_game'} onClick={() => liveSet(g, { musicMode: 'in_game' })}>В игре</button>
            <button type="button" aria-pressed={c.music.mode === 'qr'} onClick={() => liveSet(g, { musicMode: 'qr' })}>По QR</button>
          </div>
          <SpotifyBadge status={spotify.s} detail={spotify.d} />
          <div style={{ fontSize: 15, color: '#7D80A8' }}>Новый режим действует со следующей песни; текущую можно перезапустить кнопкой «Сначала».</div>
          <div style={{ fontWeight: 800, color: '#B8BBE0' }}>ФОН ВО ВРЕМЯ ОТВЕТОВ</div>
          <div className="seg">
            {(['spotify', '8bit', 'off'] as const).map((m, i) => <button key={m} type="button" aria-pressed={(c.music.bg ?? 'off') === m} onClick={() => liveSet(g, { musicBg: m })}>{['Spotify', '8-бит', 'Выкл'][i]}</button>)}
          </div>
          <div className="seg"><button type="button" aria-pressed={c.host.enabled} onClick={() => liveSet(g, { hostEnabled: !c.host.enabled })}>Пиксельный ведущий: {c.host.enabled ? 'вкл' : 'выкл'}</button></div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontWeight: 800, color: '#B8BBE0', marginTop: 58 }}>ЗВУК</div>
          <button type="button" className={`btn sm ${c.audio.muted ? 'red' : 'ghost'}`} onClick={() => liveSet(g, { audio: { muted: !c.audio.muted } })}>{c.audio.muted ? 'Звук выключен — включить' : 'Выключить звук'}</button>
          {vol('music', 'Музыка')}{vol('sfx', 'Эффекты')}{vol('voice', 'Голос')}{vol('song', 'Музыка песни')}
          <div style={{ fontWeight: 800, color: '#B8BBE0', marginTop: 8 }}>ЖУРНАЛ ПАРТИИ</div>
          <div style={{ fontSize: 14, color: '#B8BBE0', maxHeight: 140, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {s.journal.slice(-12).reverse().map((j, i) => <div key={i}>{j}</div>)}
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 'auto' }}>
            <button type="button" className="btn xs ghost" onClick={() => { if (window.confirm('Закончить партию и вернуться в лобби? Команды останутся.')) { g.dispatch({ type: 'NEW_GAME', by: 'host' }); onClose(); } }}>В лобби (новая партия)</button>
            <button type="button" className="btn xs ghost" onClick={() => { if (window.confirm('Сбросить всё: новая комната, без команд?')) { g.resetAll(); onClose(); } }}>Сбросить всё</button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          {s.mode === 'multi' && (<>
            <div style={{ fontWeight: 800, color: '#B8BBE0' }}>ПУЛЬТ ВЕДУЩЕГО</div>
            <QR value={hostUrl(s.room, g.hostKey)} size={220} />
            <div style={{ fontWeight: 800, color: '#B8BBE0' }}>ПОДКЛЮЧИТЬ ТЕЛЕФОН</div>
            <QR value={joinUrl(s.room)} size={160} />
            <div className="digit" style={{ color: '#FF3EA5' }}>{s.room}</div>
          </>)}
          <button type="button" className="btn" style={{ marginTop: 'auto', width: '100%' }} onClick={onClose}>ПРОДОЛЖИТЬ</button>
        </div>
      </div>
    </div>
  );
}
