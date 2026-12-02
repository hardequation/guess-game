// Центр стола: карточка хода, окно вызова, открытие ответа.
import { useState } from 'react';
import type { TvGame } from '../../state/tvStore';
import type { PublicState } from '../../engine/view';
import { slotBounds } from '../../engine/timeline';
import { atStake } from '../../engine/scoring';
import { Countdown } from '../../ui/Countdown';
import { ThemeIcon } from '../../ui/Icons';
import { validYear, YearPad } from '../../ui/YearPad';
import { CardFrame, FlipYear, Mark } from './parts';
import { SongPlayer, type MusicCmd } from './Player';
import { TvAnswer } from './TvAnswer';
import { colorOf, nameOf, songSource, teamOf } from '../shared/util';
import { effectiveMode } from './hooks';
import type { SpotifyStatus } from '../../audio/spotify';
import type { Card, TurnResult } from '../../engine/types';

type P = { g: TvGame; v: PublicState; spotify: SpotifyStatus; now: () => number };

export function musicCmd(g: TvGame, c: MusicCmd, index?: number) {
  g.dispatch({ type: 'MUSIC', by: 'host', cmd: c, index });
}

/** Карточка на столе (скрытая): песня — плеер/QR, событие — текст и значок темы. */
export function HiddenCardView({ g, v, card, spotify, compact = false, slim = false, index, width }: { g: TvGame; v: PublicState; card: any; spotify: SpotifyStatus; compact?: boolean; slim?: boolean; index?: number; width?: number | string }) {
  const w = width ?? (slim ? 860 : compact ? 640 : 780);
  if (!card) return null;
  if (card.kind === 'song') {
    const src = songSource(card.spotifyUrl);
    const mode = effectiveMode(g, spotify, src);
    const note = v.config.music.mode === 'in_game' && spotify === 'ready' && src?.kind !== 'track' ? 'Эту песню включите по QR' : undefined;
    const active = (v.music.index ?? 0) === (index ?? 0);
    return (
      <CardFrame kind="song" width={w} slim={slim}>
        <SongPlayer src={src} mode={mode} status={active ? v.music.status : 'idle'} onCmd={(c) => musicCmd(g, c, index)} compact={compact} slim={slim} fallbackNote={note} skipSeconds={v.config.music.skipSeconds} qrSize={compact ? 150 : 240} />
      </CardFrame>
    );
  }
  return (
    <CardFrame kind={card.kind === 'video' ? 'video' : 'event'} theme={card.theme} width={w} slim={slim}>
      {!slim && <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: '#23E5DB', fontSize: 20, fontWeight: 600 }}>
        <ThemeIcon theme={card.theme} size={30} color="#23E5DB" />{card.subtheme ?? ''}
      </div>}
      <div className="head" style={{ fontSize: slim ? 28 : compact ? 36 : 46, textAlign: 'center', lineHeight: 1.2, padding: '6px 10px 10px' }}>{card.text}</div>
    </CardFrame>
  );
}

export function PlayPanel({ g, v, spotify }: P) {
  const t = v.turn!;
  const team = teamOf(v, t.teamId)!;
  const single = v.mode === 'single';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, width: '100%' }}>
      <HiddenCardView g={g} v={v} card={t.card} spotify={spotify} compact slim={single} />
      {single ? (
        <TvAnswer key={t.no} timeline={team.timeline} color={team.color} isSong={t.card?.kind === 'song'} yearMin={v.config.yearRange.min} yearMax={v.config.yearRange.max}
          onSubmit={(answer) => g.dispatch({ type: 'ANSWER', by: 'host', answer })} />
      ) : (
        <div style={{ fontSize: 24, color: '#C9CCE0', textAlign: 'center' }}>
          Команда <b style={{ color: team.color }}>«{team.name}»</b> выбирает место в своей ленте и вводит точный год…
        </div>
      )}
    </div>
  );
}

export function PlacedSlot({ v, teamId, slot, size = 18 }: { v: PublicState; teamId: string; slot: number; size?: number }) {
  const tl = teamOf(v, teamId)!.timeline;
  const [L, R] = slotBounds(tl, slot);
  const c = colorOf(v, teamId);
  const chip = (y: number) => <span className="chip" style={{ background: c, fontSize: size }}>{y}</span>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      {Number.isFinite(L) ? chip(L) : <span style={{ color: '#7D80A8' }}>начало</span>}
      <span style={{ border: '3px dashed #FFD23F', color: '#FFD23F', borderRadius: 8, padding: '6px 14px', fontWeight: 800, fontSize: size + 2 }}>сюда</span>
      {Number.isFinite(R) ? chip(R) : <span style={{ color: '#7D80A8' }}>конец</span>}
    </span>
  );
}

export function ChallengePanel({ g, v, spotify, now }: P) {
  const t = v.turn!;
  const A = t.teamId;
  const ch = t.challenge;
  const single = v.mode === 'single';
  const stake = atStake(v.config, t.modifier, t.final);
  const ans: any = t.answer;
  const [y, setY] = useState<number | null>(null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, width: '100%' }}>
      <HiddenCardView g={g} v={v} card={t.card} spotify={spotify} compact slim={single} />
      <div className="panel" style={{ padding: '18px 26px', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', width: '100%' }}>
        <div style={{ fontSize: 24 }}>«<b style={{ color: colorOf(v, A) }}>{nameOf(v, A)}</b>» поставили карточку: <PlacedSlot v={v} teamId={A} slot={ans.slot} /></div>
        <div style={{ fontSize: 22, color: '#C9CCE0' }}>
          Год: <b className="digit" style={{ color: '#FFD23F' }}>••••</b> <span className="muted">закрыт до открытия ответа</span>
          {t.card?.kind === 'song' && <> · исполнитель и название: <b>{ans.hasArtist || ans.hasTitle ? 'введены' : 'не введены'}</b></>}
        </div>
      </div>
      {!ch && (
        <div style={{ width: '100%', borderRadius: 20, border: '3px solid #FF2E4D', padding: '18px 26px', display: 'flex', alignItems: 'center', gap: 24, animation: 'siren 1.2s ease-in-out infinite' }}>
          <Countdown deadline={t.challengeDeadline} now={now} size={54} color="#fff" tick />
          <div style={{ flex: 1 }}>
            <div className="head" style={{ fontSize: 38, color: '#FF2E4D' }}>МОЖНО БРОСИТЬ ВЫЗОВ!</div>
            <div style={{ fontSize: 19, color: '#fff' }}>Не согласны? Жмите красную кнопку и введите свой точный год. Играет вызов команды, нажавшей первой. Ошибся вызывающий — минус «на кону»: <b>{stake}</b>.</div>
          </div>
        </div>
      )}
      {!ch && single && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          {v.teams.filter((x) => x.id !== A).map((x) => (
            <button key={x.id} type="button" className="btn red sm" style={{ border: `3px solid ${x.color}` }} onClick={() => g.dispatch({ type: 'CHALLENGE', by: 'host', as: x.id })}>ВЫЗОВ — {x.name}</button>
          ))}
        </div>
      )}
      {ch && (
        <div style={{ width: '100%', borderRadius: 20, background: '#2A0E1E', border: '3px solid #FF2E4D', padding: '18px 26px', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
          <div className="head" style={{ fontSize: 54, color: '#FF2E4D', textShadow: '0 0 30px rgba(255,46,77,.8)' }}>ВЫЗОВ!</div>
          <div style={{ fontSize: 26 }}>«<b style={{ color: colorOf(v, ch.by) }}>{nameOf(v, ch.by)}</b>» не согласны с «<b style={{ color: colorOf(v, A) }}>{nameOf(v, A)}</b>»</div>
          {ch.late ? <div style={{ fontSize: 22, color: '#FF8A9B' }}>Год не ввели вовремя — вызов не засчитан</div>
            : ch.confirmed ? <div style={{ fontSize: 22 }}>Год вызова принят: <b className="digit" style={{ color: '#FFD23F' }}>••••</b>. Другие вызовы закрыты · Ведущий: «Открыть ответ»</div>
              : <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 22 }}>Вводят свой точный год <Countdown deadline={ch.deadline} now={now} size={36} color="#fff" tick /></div>}
          {single && !ch.confirmed && !ch.late && (
            <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', width: 560 }}>
              <div style={{ flex: 1 }}><YearPad value={y} onChange={setY} min={v.config.yearRange.min} max={v.config.yearRange.max} compact /></div>
              <button type="button" className="btn" disabled={!validYear(y, v.config.yearRange.min, v.config.yearRange.max)} onClick={() => g.dispatch({ type: 'CHALLENGE_YEAR', by: 'host', year: y })}>ГОД</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function cardName(c: Card | any): { title: string; sub?: string } {
  if (!c) return { title: '' };
  if (c.kind === 'song') return { title: c.title, sub: c.artist };
  if (c.kind === 'event') return { title: c.text };
  return { title: c.caption };
}

/** Итог хода: строки очков, вызов, «было → стало» */
export function ResultBlock({ v, r, focus }: { v: PublicState; r: TurnResult; focus?: string }) {
  const ids = Object.keys(r.deltas);
  const color = r.verdict === 'correct' ? '#23E5DB' : r.verdict === 'wrong' ? '#FF2E4D' : '#FFD23F';
  const groups = ids.length ? ids : focus ? [focus] : [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
      <div className="head" style={{ fontSize: 48, color, textShadow: `0 0 24px ${color}99`, animation: 'pop .5s' }}>{r.headline}</div>
      {r.lines.length > 0 && (
        <div className="panel" style={{ padding: '6px 22px' }}>
          {r.lines.map((l, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: i < r.lines.length - 1 ? '1px solid #26265A' : undefined, gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 21 }}><Mark ok={l.ok} />{l.label}</div>
              <div className="digit" style={{ fontSize: 17, color: '#FFD23F', whiteSpace: 'nowrap' }}>{String(l.pts)}</div>
            </div>
          ))}
        </div>
      )}
      {r.challenge && (
        <div style={{ background: '#2A0E1E', border: '2px solid #FF2E4D', borderRadius: 16, padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 21 }}>
          <div>Вызов «<b style={{ color: colorOf(v, r.challenge.teamId) }}>{nameOf(v, r.challenge.teamId)}</b>» · год {r.challenge.year} — {r.challenge.delta > 0 ? 'в точку' : r.challenge.delta < 0 ? 'мимо' : 'без очков'}</div>
          <div className="digit" style={{ fontSize: 18, color: r.challenge.delta < 0 ? '#FF8A9B' : '#FFD23F' }}>{r.challenge.delta > 0 ? '+' : ''}{r.challenge.delta}</div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {groups.map((id) => {
          const t = teamOf(v, id);
          if (!t) return null;
          const d = r.deltas[id] ?? 0;
          const after = Math.max(v.config.score.floor, t.score + d);
          return (
            <div key={id} style={{ flex: 1, minWidth: 220, background: '#12123A', border: `3px solid ${t.color}`, borderRadius: 16, padding: '12px 18px' }}>
              <div style={{ fontSize: 17, color: '#B8BBE0' }}>{t.name}{r.cards.some((c) => c.teamId === id) ? ' · карточка в ленту' : ''}</div>
              <div className="digit" style={{ fontSize: 22, marginTop: 8 }}><span style={{ color: '#7D80A8' }}>{t.score}</span> <span style={{ color: after < t.score ? '#FF8A9B' : '#FFD23F' }}>→ {after}</span></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RevealPanel({ g, v }: P) {
  const t = v.turn!;
  const card: any = t.card;
  const r = t.result!;
  const nm = cardName(card);
  const ans: any = t.answer;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '520px 1fr', gap: 34, width: '100%', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div style={{ fontSize: 20, color: '#B8BBE0', fontWeight: 600 }}>«{nameOf(v, t.teamId)}» · ответ открыт</div>
        <FlipYear year={card.year} size={100} />
        <div style={{ background: '#16164A', border: `3px solid ${card.kind === 'song' ? '#9B5CFF' : '#23E5DB'}`, borderRadius: 20, padding: '18px 24px', width: '100%', textAlign: 'center' }}>
          <div className="head" style={{ fontSize: nm.title.length > 40 ? 26 : 34, lineHeight: 1.2 }}>{nm.title}</div>
          {nm.sub && <div style={{ fontSize: 24, color: '#C9B3FF', marginTop: 6 }}>{nm.sub}</div>}
          {card.fact && <div style={{ fontSize: 17, color: '#B8BBE0', marginTop: 8 }}>{card.fact}</div>}
        </div>
        <div style={{ fontSize: 19, color: '#C9CCE0' }}>Ответ: <PlacedSlot v={v} teamId={t.teamId} slot={ans.slot} size={14} /> · год <b className="digit" style={{ color: '#FFD23F', fontSize: 16 }}>{ans.year}</b></div>
        {card.kind === 'song' && (ans.artist || ans.title) && (
          <div className="panel" style={{ padding: 14, width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 15, color: '#B8BBE0' }}>Ведущий подтверждает текстовые ответы (игра предлагает):</div>
            {(['artist', 'title'] as const).filter((f) => ans[f]).map((f) => (
              <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 19 }}>
                <span style={{ flex: 1 }}>{f === 'artist' ? 'Исполнитель' : 'Название'}: «{ans[f]}»</span>
                <button type="button" className={`btn xs ${t.verdicts[f] ? 'teal' : 'ghost'}`} onClick={() => g.dispatch({ type: 'SET_VERDICT', by: 'host', field: f, ok: true })}>✓</button>
                <button type="button" className={`btn xs ${t.verdicts[f] === false ? 'red' : 'ghost'}`} onClick={() => g.dispatch({ type: 'SET_VERDICT', by: 'host', field: f, ok: false })}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <ResultBlock v={v} r={r} focus={t.teamId} />
    </div>
  );
}
