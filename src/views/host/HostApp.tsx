// Пульт ведущего: управление ходом, музыка, ✅/❌ текстовых ответов, «Следующий ход», замена карточки, мьют, комментатор.
// [ИЗМ-22] Ведущий тоже играет: название и исполнитель до открытия не показываются.
import { useMemo } from 'react';
import { ClientGame, useClient } from '../../state/clientStore';
import { Countdown } from '../../ui/Countdown';
import { Logo } from '../../ui/Decor';
import { MusicButtons } from '../tv/Player';
import { nameOf } from '../shared/util';
import { MODIFIER_NAMES } from '../../engine/scoring';
import { SPECIALS } from '../../engine/specials';
import { STATUS_TEXT } from '../../audio/spotify';

const PHASES: Record<string, string> = {
  lobby: 'Лобби', modifier: 'Модификатор', play: 'Ответ', challenge: 'Окно вызова', reveal: 'Открытие ответа', special: 'Особая карточка',
  interstitial: 'Вставка', final_bet: 'Последняя ставка', final_reveal: 'Итог ставки', end: 'Победитель',
};

export function HostApp({ room, hostKey }: { room: string; hostKey: string }) {
  const c = useClient(useMemo(() => new ClientGame(room, 'host', hostKey), [room, hostKey]));
  const v = c.view;
  const H = (type: string, extra: any = {}) => c.act({ type, ...extra });
  const live = (patch: any) => {
    if (patch.commentatorMode === 'adult' && !v?.ageConfirmed && !window.confirm('Комментатор 18+: всем в комнате есть 18 лет?')) return;
    H('SET_LIVE', { patch: { ...patch, ageConfirmed: patch.commentatorMode === 'adult' ? true : undefined } });
  };
  if (!v) return <div className="phone"><div className="phone-body"><Logo size={28} /><h2>Пульт ведущего · {room}</h2><div className="muted">{c.error || 'Подключаемся…'}</div></div></div>;
  const t = v.turn;
  const sp = t?.special;
  const cfg = v.config;
  const card: any = t?.card ?? sp?.card ?? null;
  const ans: any = t?.answer;
  const now = () => c.now();
  return (
    <div className="phone">
      <div className="phone-top" style={{ background: '#16164A' }}>
        <div><div style={{ fontSize: 13, fontWeight: 800, color: '#B8BBE0' }}>ПУЛЬТ ВЕДУЩЕГО · {v.room}</div><div className="head" style={{ fontSize: 22 }}>{PHASES[v.phase]}</div></div>
        <button type="button" className={`btn xs ${cfg.audio.muted ? 'red' : 'ghost'}`} onClick={() => live({ audio: { muted: !cfg.audio.muted } })}>{cfg.audio.muted ? 'Звук выкл' : 'Мьют'}</button>
      </div>
      <div className="phone-body">
        {v.phase === 'lobby' && (<>
          <div>Команд: {v.teams.length} — {v.teams.map((x) => `${x.name}${x.online ? '' : ' (без телефона)'}`).join(', ')}</div>
          <button type="button" className="btn" disabled={v.teams.length < cfg.teams.min} onClick={() => H('START_GAME')}>НАЧАТЬ ИГРУ</button>
        </>)}
        {t && (
          <div className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>Ход: <b>{nameOf(v, t.teamId)}</b>{t.deckPos ? ` · карточка ${t.deckPos}/${v.deckTotal}` : ''}{t.final ? ' · финальный круг' : ''}</div>
            {t.modifier && <div style={{ color: '#FF8A3D' }}>Модификатор: {MODIFIER_NAMES[t.modifier]}</div>}
            {sp && <div style={{ color: '#FFD23F' }}>★ {SPECIALS[sp.kind as keyof typeof SPECIALS]?.name} · {sp.step}</div>}
            {card && <div>Карточка: {card.kind === 'song' ? (card.hidden ? 'песня (название скрыто до открытия)' : `${card.artist} — «${card.title}» (${card.year})`) : `${card.text ?? card.caption}${card.hidden ? '' : ` (${card.year})`}`}</div>}
            {t.challengeDeadline && <div>Окно вызова: <Countdown deadline={t.challengeDeadline} now={now} size={16} /></div>}
            {t.challenge && <div style={{ color: '#FF8A9B' }}>Вызов: {nameOf(v, t.challenge.by)} {t.challenge.confirmed ? '· место и год введены' : t.challenge.late ? '· не успели' : '· выбирают место и год'}</div>}
          </div>
        )}
        {card?.kind === 'song' && ['play', 'challenge', 'reveal', 'special'].includes(v.phase) && (<>
          <MusicButtons status={v.music.status} big={false} onCmd={(cmd) => H('MUSIC', { cmd })} skipSeconds={cfg.music.skipSeconds} />
          {cfg.music.mode === 'qr' && card.spotifyUrl && <a className="btn ghost sm" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={card.spotifyUrl} target="_blank" rel="noreferrer">Открыть в Spotify</a>}
          {cfg.music.mode === 'qr' && <div className="muted" style={{ fontSize: 13 }}>В Spotify видно название — если играете сами, положите телефон экраном вниз.</div>}
        </>)}
        {v.phase === 'modifier' && <button type="button" className="btn" onClick={() => H('MODIFIER_DONE')}>ДАЛЬШЕ</button>}
        {v.phase === 'play' && t?.card && !t.answer && <button type="button" className="btn ghost sm" onClick={() => H('REPLACE_CARD')}>Заменить карточку</button>}
        {v.phase === 'challenge' && <button type="button" className="btn yellow" onClick={() => H('REVEAL')}>ОТКРЫТЬ ОТВЕТ</button>}
        {v.phase === 'reveal' && card?.kind === 'song' && ans && (['artist', 'title'] as const).filter((f) => ans[f]).map((f) => (
          <div key={f} className="panel" style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1 }}>{f === 'artist' ? 'Исполнитель' : 'Название'}: «{ans[f]}»<div className="muted" style={{ fontSize: 13 }}>Игра предлагает: {t!.suggestions[f] ? 'засчитать' : 'не засчитывать'}</div></div>
            <button type="button" className={`btn xs ${t!.verdicts[f] ? 'teal' : 'ghost'}`} style={{ width: 54 }} onClick={() => H('SET_VERDICT', { field: f, ok: true })}>✓</button>
            <button type="button" className={`btn xs ${t!.verdicts[f] === false ? 'red' : 'ghost'}`} style={{ width: 54 }} onClick={() => H('SET_VERDICT', { field: f, ok: false })}>✕</button>
          </div>
        ))}
        {sp?.kind === 'blitz' && sp.step === 'running' && <button type="button" className="btn ghost sm" onClick={() => H('SP', { op: 'hint' })}>Подсказка — 0</button>}
        {sp?.kind === 'auction' && sp.step === 'bidding' && <button type="button" className="btn ghost sm" onClick={() => H('SP', { op: 'close' })}>Закрыть торги</button>}
        {(v.phase === 'reveal' || (v.phase === 'special' && t?.result)) && <button type="button" className="btn" onClick={() => H('NEXT')}>СЛЕДУЮЩИЙ ХОД</button>}
        {v.phase === 'final_bet' && <button type="button" className="btn ghost sm" onClick={() => H('FINAL_REVEAL')}>Открыть карточку (не дожидаясь ставок)</button>}
        {v.phase === 'final_reveal' && <button type="button" className="btn" onClick={() => H('NEXT')}>К ИТОГАМ</button>}
        {v.phase === 'end' && <button type="button" className="btn" onClick={() => H('NEW_GAME')}>НОВАЯ ИГРА</button>}

        <div className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
          <div style={{ fontWeight: 800, color: '#B8BBE0' }}>КОММЕНТАТОР</div>
          <div className="seg">
            {(['classic', 'adult', 'off'] as const).map((m, i) => <button key={m} type="button" aria-pressed={cfg.commentator.mode === m} onClick={() => live({ commentatorMode: m, ...(m !== 'adult' ? { profanity: false } : {}) })}>{['Классика', '18+', 'Выкл'][i]}</button>)}
          </div>
          {cfg.commentator.mode === 'adult' && <div className="seg"><button type="button" aria-pressed={!cfg.commentator.profanity} onClick={() => live({ profanity: false })}>Без мата</button><button type="button" aria-pressed={cfg.commentator.profanity} onClick={() => live({ profanity: true })}>С матом</button></div>}
          <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>Голос<input type="range" min={0} max={100} value={Math.round(cfg.audio.voice * 100)} onChange={(e) => live({ audio: { voice: Number(e.target.value) / 100 } })} style={{ flex: 1, accentColor: '#FF3EA5' }} /></label>
          <div style={{ fontWeight: 800, color: '#B8BBE0' }}>ПЕСНИ</div>
          <div className="seg"><button type="button" aria-pressed={cfg.music.mode === 'in_game'} onClick={() => live({ musicMode: 'in_game' })}>В игре</button><button type="button" aria-pressed={cfg.music.mode === 'qr'} onClick={() => live({ musicMode: 'qr' })}>По QR</button></div>
          <div className="muted" style={{ fontSize: 13 }}>Spotify на экране: {STATUS_TEXT[(c.tv?.spotify ?? 'off') as keyof typeof STATUS_TEXT] ?? c.tv?.spotify}</div>
        </div>
      </div>
      {c.error && <div className="err-toast">{c.error}</div>}
    </div>
  );
}
