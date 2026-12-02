// Последняя ставка, её открытие и экран победителя (ТЗ §12).
import { useState } from 'react';
import type { TvGame } from '../../state/tvStore';
import type { PublicState } from '../../engine/view';
import { ranking } from '../../engine/core';
import { Confetti, Logo } from '../../ui/Decor';
import { CupIcon } from '../../ui/Icons';
import { SlotPick } from '../../ui/AnswerForm';
import { Amount } from '../shared/Amount';
import { HiddenCardView, ResultBlock, cardName } from './Center';
import { FlipYear } from './parts';
import { colorOf, nameOf } from '../shared/util';
import type { SpotifyStatus } from '../../audio/spotify';

export function FinalBet({ g, v, spotify }: { g: TvGame; v: PublicState; spotify: SpotifyStatus }) {
  const fb = v.finalBet!;
  const reveal = v.phase === 'final_reveal';
  const [handed, setHanded] = useState<string | null>(null);
  const [bet, setBet] = useState<number | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const pending = v.teams.filter((t) => !fb.bets[t.id]);
  const me = pending[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, width: '100%' }}>
      <div style={{ color: '#FFD23F', fontWeight: 800, letterSpacing: 2, fontSize: 18 }}>ФИНАЛ · ПОСЛЕДНЯЯ КАРТОЧКА</div>
      <div className="head" style={{ fontSize: 60, color: '#FFD23F', textShadow: '0 0 30px rgba(255,210,63,.6)' }}>ПОСЛЕДНЯЯ СТАВКА</div>
      {!reveal && <div style={{ fontSize: 21, color: '#C9CCE0', textAlign: 'center' }}>Каждая команда тайно ставит любую часть своих очков и выбирает место в своей ленте. Верно — ставка прибавляется, неверно — сгорает.</div>}
      {reveal ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          <FlipYear year={(fb.card as any).year} size={80} />
          <div className="head" style={{ fontSize: 30, maxWidth: 560 }}>{cardName(fb.card).title}<div style={{ fontSize: 22, color: '#C9B3FF' }}>{cardName(fb.card).sub}</div></div>
        </div>
      ) : <HiddenCardView g={g} v={v} card={fb.card} spotify={spotify} compact slim={v.mode === 'single'} />}
      {!reveal && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          {v.teams.map((t) => (
            <div key={t.id} style={{ background: '#12123A', border: `3px solid ${t.color}`, borderRadius: 14, padding: '10px 18px', fontSize: 20 }}>
              {t.name} · <span className="digit" style={{ color: '#FFD23F', fontSize: 16 }}>{t.score}</span> · <b style={{ color: fb.bets[t.id] ? '#23E5DB' : '#B8BBE0' }}>{fb.bets[t.id] ? 'СТАВКА СДЕЛАНА' : 'думают…'}</b>
            </div>
          ))}
        </div>
      )}
      {reveal && fb.result && <div style={{ width: '100%', maxWidth: 1000 }}><ResultBlock v={v} r={fb.result} /></div>}
      {!reveal && v.mode === 'single' && me && (
        handed !== me.id ? (
          <div className="panel" style={{ padding: 20, display: 'flex', gap: 20, alignItems: 'center' }}>
            <div style={{ fontSize: 24 }}>Передайте экран команде <b style={{ color: me.color }}>«{me.name}»</b> — ставка тайная</div>
            <button type="button" className="btn sm" onClick={() => { setHanded(me.id); setBet(null); setSlot(null); }}>Мы готовы</button>
          </div>
        ) : (
          <div className="panel" style={{ padding: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, width: 1000 }}>
            <div>{bet === null ? <Amount label="Ставка" max={me.score} onSubmit={setBet} submit="ДАЛЬШЕ" /> : <div style={{ fontSize: 22 }}>Ставка: <b className="digit" style={{ color: '#FFD23F' }}>••</b> <button type="button" className="btn xs ghost" onClick={() => setBet(null)}>изменить</button></div>}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <SlotPick timeline={me.timeline} value={slot} onChange={setSlot} tv />
              <button type="button" className="btn" disabled={bet === null || slot === null} onClick={() => { g.dispatch({ type: 'FINAL_BET', by: 'host', as: me.id, bet, slot }); setHanded(null); }}>ПОДТВЕРДИТЬ</button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

export function Winner({ g, v }: { g: TvGame; v: PublicState }) {
  const r = ranking(v.teams);
  const podium = [r[1], r[0], r[2]];
  const heights = [300, 400, 230];
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 40, gap: 10 }}>
      <Confetti />
      <Logo size={44} />
      <div style={{ color: '#FFD23F', fontWeight: 800, letterSpacing: 3, fontSize: 22, marginTop: 10 }}>ПОБЕДИТЕЛЬ ВЕЧЕРА</div>
      <div className="head" style={{ fontSize: 88, color: r[0]?.color, textShadow: `0 0 40px ${r[0]?.color}`, animation: 'pop .7s' }}>{r[0]?.name.toUpperCase()}</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 24, marginTop: 'auto', marginBottom: 150 }}>
        {podium.map((t, i) => t && (
          <div key={t.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: 330 }}>
            {i === 1 && <CupIcon size={110} />}
            <div className="head" style={{ fontSize: 32, textAlign: 'center' }}>{t.name}</div>
            <div className="digit" style={{ fontSize: 30, color: '#FFD23F' }}>{t.score}</div>
            <div style={{ width: '100%', height: heights[i], background: `linear-gradient(180deg, ${t.color}, ${t.color}55)`, borderRadius: '18px 18px 0 0', display: 'flex', justifyContent: 'center', paddingTop: 18, boxShadow: `0 0 40px ${t.color}88` }}>
              <span className="digit" style={{ fontSize: 64, color: '#0A0A26' }}>{[2, 1, 3][i]}</span>
            </div>
          </div>
        ))}
      </div>
      {r.length > 3 && <div style={{ position: 'absolute', bottom: 100, fontSize: 24, color: '#C9CCE0' }}>{r.slice(3).map((t, i) => `${i + 4}. ${t.name} — ${t.score}`).join(' · ')}</div>}
      <div style={{ position: 'absolute', bottom: 24, display: 'flex', gap: 16 }}>
        <button type="button" className="btn sm" onClick={() => g.dispatch({ type: 'NEW_GAME', by: 'host' })}>НОВАЯ ИГРА</button>
      </div>
    </div>
  );
}

export { colorOf, nameOf };
