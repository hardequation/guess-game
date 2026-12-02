// Заставка модификатора — на весь экран: лучи, огромная надпись, что будет при верном ответе и при ошибке.
import { useEffect } from 'react';
import type { TvGame } from '../../state/tvStore';
import type { PublicState } from '../../engine/view';
import { BoltIcon } from '../../ui/Icons';
import { MODIFIER_NAMES, modifierEffect } from '../../engine/scoring';
import { nameOf } from '../shared/util';

export function ModifierSplash({ g, v }: { g: TvGame; v: PublicState }) {
  const m = v.turn!.modifier!;
  const e = modifierEffect(v.config, m);
  const P = v.config.score.placement;
  useEffect(() => {
    const t = setTimeout(() => { if (g.state.phase === 'modifier') g.dispatch({ type: 'MODIFIER_DONE', by: 'host' }); }, 5200);
    return () => clearTimeout(t);
  }, [v.turn!.no]);
  const win = m === 'skip' ? 'команда не отвечает' : e.win > 1 ? `все очки за ход ×${e.win}` : 'обычные очки';
  const lose = m === 'skip' ? 'карточка остаётся в колоде' : e.lose ? `минус ${e.lose * P} очков` : '0 очков';
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0A0A26', zIndex: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26, overflow: 'hidden', animation: 'pop .4s' }}>
      <div aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: 2600, height: 2600, transform: 'translate(-50%,-50%)', background: 'repeating-conic-gradient(rgba(255,90,31,.22) 0 10deg, rgba(255,90,31,0) 10deg 20deg)', animation: 'rays 18s linear infinite' }} />
      <div style={{ position: 'relative', color: '#FFD23F', fontWeight: 800, letterSpacing: 3, fontSize: 26 }}>МОДИФИКАТОР · {nameOf(v, v.turn!.teamId).toUpperCase()}</div>
      <div className="head" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 30, fontSize: 170, color: '#fff', textShadow: '0 0 60px #FF5A1F, 0 8px 0 #FF5A1F' }}>
        <BoltIcon size={150} color="#FFD23F" />{MODIFIER_NAMES[m].toUpperCase()}
      </div>
      <div style={{ position: 'relative', display: 'flex', gap: 40 }}>
        <div style={{ background: '#12123A', border: '3px solid #23E5DB', borderRadius: 20, padding: '20px 36px', textAlign: 'center' }}>
          <div style={{ fontSize: 22, color: '#23E5DB', fontWeight: 800 }}>УГАДАЛИ</div><div className="head" style={{ fontSize: 34 }}>{win}</div>
        </div>
        <div style={{ background: '#12123A', border: '3px solid #FF2E4D', borderRadius: 20, padding: '20px 36px', textAlign: 'center' }}>
          <div style={{ fontSize: 22, color: '#FF2E4D', fontWeight: 800 }}>ОШИБЛИСЬ</div><div className="head" style={{ fontSize: 34 }}>{lose}</div>
        </div>
      </div>
      <div style={{ position: 'relative', fontSize: 22, color: '#C9CCE0' }}>Открывается до ответа · вызов тоже идёт по ставке ×{e.stake}</div>
      <button type="button" className="btn" style={{ position: 'relative' }} onClick={() => g.dispatch({ type: 'MODIFIER_DONE', by: 'host' })}>ДАЛЬШЕ</button>
    </div>
  );
}
