// Экраны особых карточек на ТВ: Блиц, Песня или событие, Подарок, Дуэль, Ставка, Двойная, Аукцион, Перемотка, Союз.
import { useState } from 'react';
import type { TvGame } from '../../state/tvStore';
import type { PublicState } from '../../engine/view';
import { SPECIALS } from '../../engine/specials';
import { blitzAnswerText } from '../../engine/specials/blitz';
import { Countdown } from '../../ui/Countdown';
import { StarIcon, ThemeIcon } from '../../ui/Icons';
import { QR } from '../../ui/QR';
import { FlipYear, Mark } from './parts';
import { cardName, HiddenCardView, musicCmd, ResultBlock } from './Center';
import { SongPlayer } from './Player';
import { effectiveMode } from './hooks';
import { colorOf, nameOf, songSource, teamOf } from '../shared/util';
import { isSecretStep, pendingActors, SpecialActions } from '../shared/SpecialActions';
import type { SpotifyStatus } from '../../audio/spotify';

type P = { g: TvGame; v: PublicState; spotify: SpotifyStatus; now: () => number };

function Header({ v, dense }: { v: PublicState; dense?: boolean }) {
  const sp = v.turn!.special!;
  const mod = SPECIALS[sp.kind as keyof typeof SPECIALS];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#FFD23F', fontWeight: 800, letterSpacing: 2, fontSize: 18 }}>
        <StarIcon size={22} /> ОСОБАЯ КАРТОЧКА · {nameOf(v, v.turn!.teamId).toUpperCase()}
      </div>
      <div className="head" style={{ fontSize: dense ? 40 : 64, color: '#FFD23F', textShadow: '0 0 30px rgba(255,210,63,.6)', animation: 'pop .5s' }}>{mod.name.toUpperCase()}!</div>
      {!dense && <div style={{ fontSize: 21, color: '#C9CCE0', textAlign: 'center', maxWidth: 900 }}>{mod.rule}</div>}
    </div>
  );
}

function RevealedCard({ card }: { card: any }) {
  if (!card || card.hidden) return null;
  const nm = cardName(card);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
      <FlipYear year={card.year} size={60} />
      <div style={{ maxWidth: 520 }}>
        <div className="head" style={{ fontSize: 26 }}>{nm.title}</div>
        {nm.sub && <div style={{ fontSize: 20, color: '#C9B3FF' }}>{nm.sub}</div>}
      </div>
    </div>
  );
}

function Blitz({ g, v, now }: P) {
  const sp = v.turn!.special!;
  const team = teamOf(v, v.turn!.teamId)!;
  if (sp.step === 'intro') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div style={{ fontSize: 26 }}>Отвечает один игрок: <b style={{ color: team.color }}>{team.name}{sp.player ? ` · ${sp.player}` : ''}</b></div>
        <div style={{ display: 'flex', gap: 20 }}>
          {['Порядок', 'Год', 'Что / где'].map((x, i) => (
            <div key={i} className="panel" style={{ width: 230, height: 150, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <div className="digit" style={{ fontSize: 44, color: '#34386A' }}>?</div><div className="muted">{x}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 19, color: '#B8BBE0' }}>Вопросы откроются по кнопке «Начать Блиц» · {v.config.blitz.totalSeconds} секунд на все три · только 3 из 3 — +{v.config.blitz.reward}</div>
      </div>
    );
  }
  const result = sp.step === 'result';
  // «Одно устройство»: вопросы и таймер уже на форме ввода ниже — не дублируем.
  if (!result && v.mode === 'single') return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%' }}>
      {!result && <Countdown deadline={sp.deadline} now={now} size={60} tick />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 16, width: '100%' }}>
        {sp.questions.map((q: any, i: number) => (
          <div key={q.id} className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, borderColor: result ? (sp.oks?.[i] ? '#23E5DB' : '#FF2E4D') : '#34386A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#FFD23F', fontWeight: 800 }}>
              <span>{i + 1} · {q.type === 'order' ? 'Порядок' : q.type === 'year' ? 'Год' : 'Что / где'}</span><span className="muted" style={{ fontWeight: 600 }}>{q.direction}</span>
            </div>
            <div style={{ fontSize: 21, lineHeight: 1.3 }}>{q.text || 'Расставьте по порядку, от раннего к позднему'}</div>
            {q.type === 'order' && q.items?.map((it: any, j: number) => <div key={j} style={{ fontSize: 18 }}><b>{'АБВ'[j]}</b> · {it.text}</div>)}
            {result && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 19, marginTop: 4 }}><Mark ok={sp.oks?.[i]} />Ответ: <b>{blitzAnswerText(q)}</b></div>
                <div style={{ fontSize: 16, color: '#B8BBE0' }}>Дали: {Array.isArray(sp.answers[i]) ? sp.answers[i].join(' → ') || '—' : sp.answers[i] ?? '—'}</div>
                {q.tricky && <div style={{ fontSize: 16, color: '#FF8A3D' }}>Чем каверзный: {q.tricky}</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn xs ghost" onClick={() => g.dispatch({ type: 'SP', by: 'host', op: 'override', index: i, ok: true })}>засчитать</button>
                  <button type="button" className="btn xs ghost" onClick={() => g.dispatch({ type: 'SP', by: 'host', op: 'override', index: i, ok: false })}>не засчитывать</button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {!result && v.mode !== 'single' && <div style={{ fontSize: 19, color: '#B8BBE0' }}>Ответ вводится на телефоне игрока. Остальные молчат!</div>}
    </div>
  );
}

function SongOrEvent({ g, v, spotify }: P) {
  const dense = v.mode === 'single' && v.turn!.special!.step !== 'result';
  const sp = v.turn!.special!;
  const p = sp.pair;
  if (!p) return <div style={{ fontSize: 24 }}>Пары «Что было раньше?» закончились — ход дальше.</div>;
  const result = sp.step === 'result';
  const side = (s: any, letter: 'А' | 'Б', i: number) => {
    const isSong = s.kind === 'song';
    const src = isSong ? songSource(s.qrUrl, s.qrType) : null;
    const mode = isSong ? effectiveMode(g, spotify, src) : 'qr';
    const chosen = sp.choice === (i ? 'b' : 'a');
    return (
      <div style={{ flex: 1, background: '#16164A', border: `3px solid ${isSong ? '#9B5CFF' : '#23E5DB'}`, borderRadius: 22, padding: dense ? 12 : 22, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, boxShadow: chosen ? '0 0 40px #FFD23F' : undefined }}>
        <div className="head" style={{ fontSize: dense ? 22 : 28, color: isSong ? '#C9B3FF' : '#23E5DB' }}>{letter} · {isSong ? 'ПЕСНЯ' : 'СОБЫТИЕ'}</div>
        {result ? <FlipYear year={s.year} size={58} /> : !dense && <div className="digit" style={{ fontSize: 30, color: '#7D80A8' }}>????</div>}
        {isSong && !result && (mode === 'in_game'
          ? <SongPlayer src={src} mode="in_game" status={v.music.status} onCmd={(c) => musicCmd(g, c, 0)} compact slim={dense} skipSeconds={v.config.music.skipSeconds} />
          : src && (<><QR value={src.url} size={dense ? 150 : 310} /><div style={{ fontSize: 19, color: '#C9CCE0' }}>Сканируйте и слушайте: <b>{src.label}</b></div></>))}
        {(!isSong || result) && <div className="head" style={{ fontSize: dense ? 24 : 30, textAlign: 'center', lineHeight: 1.25 }}>{!isSong && <ThemeIcon theme="pop" size={26} color="#23E5DB" />} {s.text}</div>}
      </div>
    );
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%', alignItems: 'center' }}>
      {!dense && <div className="head" style={{ fontSize: 40 }}>ЧТО БЫЛО РАНЬШЕ?</div>}
      <div style={{ display: 'flex', gap: 24, width: '100%', alignItems: 'stretch' }}>{side(p.a, 'А', 0)}{side(p.b, 'Б', 1)}</div>
      {!result && <div style={{ fontSize: 20, color: '#B8BBE0' }}>Тема: {p.theme} · Команда выбирает А или Б · верно — +{v.config.songOrEvent.reward}{sp.deadline ? ' · ' : ''}{sp.deadline && <Countdown deadline={sp.deadline} now={() => Date.now()} size={22} />}</div>}
    </div>
  );
}

function Participants({ v }: { v: PublicState }) {
  const sp = v.turn!.special!;
  const A = v.turn!.teamId;
  const B = sp.target ?? sp.partner ?? null;
  const box = (id: string, label: string, extra?: string) => (
    <div style={{ background: '#12123A', border: `3px solid ${colorOf(v, id)}`, borderRadius: 18, padding: '14px 22px', minWidth: 260, textAlign: 'center' }}>
      <div style={{ fontSize: 16, color: '#B8BBE0', fontWeight: 800, letterSpacing: 1 }}>{label}</div>
      <div className="head" style={{ fontSize: 28 }}>{nameOf(v, id)}</div>
      <div className="digit" style={{ color: '#FFD23F', fontSize: 20, marginTop: 6 }}>{teamOf(v, id)?.score}</div>
      {extra && <div style={{ fontSize: 18, marginTop: 6 }}>{extra}</div>}
    </div>
  );
  if (sp.kind === 'duel' && B) {
    const st = (id: string) => (sp.step === 'years' ? (sp.years?.[id] !== undefined ? 'Год принят' : 'Думает…') : sp.step === 'respond' && id === B ? 'Решает…' : '');
    return <div style={{ display: 'flex', gap: 30, alignItems: 'center' }}>{box(A, 'ВЫЗЫВАЕТ', st(A))}<div className="head" style={{ fontSize: 44, color: '#FF2E4D' }}>VS</div>{box(B, 'ПРИНИМАЕТ ВЫЗОВ', st(B))}</div>;
  }
  if (sp.kind === 'union' && B) {
    const c = (id: string) => (sp.contrib?.[id] !== undefined ? `Вклад: ${sp.contrib[id]}` : 'Вклад: думают…');
    return <div style={{ display: 'flex', gap: 30, alignItems: 'center' }}>{box(A, 'СОЮЗ', c(A))}<div className="head" style={{ fontSize: 44, color: '#23E5DB' }}>+</div>{box(B, 'СОЮЗ', c(B))}</div>;
  }
  if (sp.kind === 'gift' && B) return <div style={{ display: 'flex', gap: 30, alignItems: 'center' }}>{box(A, 'ДАРИТ')}{box(B, 'ОТВЕЧАЕТ')}</div>;
  if (sp.kind === 'stake' && sp.step !== 'bet') return <div style={{ fontSize: 26 }}>Ставка «{nameOf(v, A)}»: <b className="digit" style={{ color: '#FFD23F' }}>{sp.bet}</b></div>;
  return null;
}

function Auction({ v, now }: P) {
  const sp = v.turn!.special!;
  const bids = Object.entries(sp.bids ?? {}).sort((a: any, b: any) => b[1] - a[1]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      {sp.step === 'bidding' && <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 22 }}>До конца торгов <Countdown deadline={sp.deadline} now={now} size={44} tick /></div>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        {bids.length ? bids.map(([id, b]: any) => (
          <div key={id} style={{ background: '#12123A', border: `3px solid ${colorOf(v, id)}`, borderRadius: 14, padding: '10px 18px', fontSize: 21, display: 'flex', gap: 12, alignItems: 'center' }}>
            {nameOf(v, id)} <b className="digit" style={{ color: '#FFD23F' }}>{b}</b>{sp.leader === id && <span style={{ background: '#FFD23F', color: '#0A0A26', borderRadius: 6, padding: '2px 8px', fontWeight: 800, fontSize: 14 }}>ЛИДЕР</span>}
          </div>
        )) : <div style={{ fontSize: 20, color: '#B8BBE0' }}>Ставки делаются с телефонов: +5, +10 или своя сумма</div>}
      </div>
    </div>
  );
}

function SingleInputs({ g, v, now }: P) {
  const sp = v.turn!.special!;
  const actors = pendingActors(v);
  const [handed, setHanded] = useState<string | null>(null);
  if (!actors.length) return null;
  const send = (a: any) => g.dispatch({ ...a, by: 'host' });
  if (sp.kind === 'auction' && sp.step === 'bidding') {
    return (
      <div className="panel" style={{ padding: 14, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10, width: '100%' }}>
        {v.teams.map((t) => {
          const cur = sp.leader ? sp.bids[sp.leader] : 0;
          const cap = Math.max(t.score, v.config.auction.steps[0] ?? 0);
          return (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 18 }}>
              <span style={{ flex: 1, color: t.color, fontWeight: 700 }}>{t.name} ({t.score})</span>
              {v.config.auction.steps.map((s) => <button key={s} type="button" className="btn xs yellow" disabled={cur + s > cap || sp.leader === t.id} onClick={() => send({ type: 'SP', op: 'bid', amount: cur + s, as: t.id })}>+{s}</button>)}
            </div>
          );
        })}
      </div>
    );
  }
  const me = actors[0];
  if (isSecretStep(v) && handed !== me) {
    return (
      <div className="panel" style={{ padding: 20, display: 'flex', gap: 20, alignItems: 'center' }}>
        <div style={{ fontSize: 24 }}>Передайте экран команде <b style={{ color: colorOf(v, me) }}>«{nameOf(v, me)}»</b> — ввод тайный</div>
        <button type="button" className="btn sm" onClick={() => setHanded(me)}>Мы готовы</button>
      </div>
    );
  }
  return (
    <div className="panel" style={{ padding: 18, width: '100%', maxWidth: 1000 }}>
      <div style={{ fontSize: 18, color: colorOf(v, me), fontWeight: 800, marginBottom: 10 }}>Вводит: {nameOf(v, me)}</div>
      <SpecialActions v={v} me={me} send={send} now={now} tv />
    </div>
  );
}

export function SpecialView(p: P) {
  const { v } = p;
  const sp = v.turn!.special!;
  const r = v.turn!.result;
  const showResult = !!r && (sp.step === 'result' || sp.step === 'reveal');
  const card = sp.card;
  // «Одно устройство»: под карточкой форма ввода — сжимаем шапку и карточки.
  const dense = v.mode === 'single' && !showResult;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: dense ? 10 : 16, width: '100%' }}>
      <Header v={v} dense={dense} />
      {!(dense && (card || Array.isArray(sp.cards)) && !['choose', 'respond'].includes(sp.step)) && <Participants v={v} />}
      {sp.kind === 'blitz' && <Blitz {...p} />}
      {sp.kind === 'songOrEvent' && <SongOrEvent {...p} />}
      {sp.kind === 'auction' && <Auction {...p} />}
      {sp.kind === 'rewind' && !showResult && <div style={{ fontSize: 22, color: '#C9CCE0' }}>«{nameOf(v, v.turn!.teamId)}» выбирают команду, чей последний ход отменить.</div>}
      {card && !showResult && (sp.kind !== 'duel' || sp.step === 'years') && <HiddenCardView g={p.g} v={v} card={card} spotify={p.spotify} compact slim={dense} />}
      {Array.isArray(sp.cards) && !showResult && (
        <div style={{ display: 'flex', gap: 18, width: '100%' }}>{sp.cards.map((c: any, i: number) => <HiddenCardView key={i} g={p.g} v={v} card={c} spotify={p.spotify} compact slim={dense} width="50%" index={i} />)}</div>
      )}
      {showResult && card && <RevealedCard card={card} />}
      {showResult && Array.isArray(sp.cards) && <div style={{ display: 'flex', gap: 30 }}>{sp.cards.map((c: any, i: number) => <RevealedCard key={i} card={c} />)}</div>}
      {showResult && sp.step === 'reveal' && sp.card?.kind === 'song' && sp.answer && (sp.answer.artist || sp.answer.title) && (
        <div className="panel" style={{ padding: 12, display: 'flex', gap: 16, alignItems: 'center', fontSize: 18 }}>
          {(['artist', 'title'] as const).filter((f) => sp.answer[f]).map((f) => (
            <span key={f} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{f === 'artist' ? 'Исполнитель' : 'Название'}: «{sp.answer[f]}»
              <button type="button" className={`btn xs ${sp.verdicts?.[f] ? 'teal' : 'ghost'}`} onClick={() => p.g.dispatch({ type: 'SET_VERDICT', by: 'host', field: f, ok: true })}>✓</button>
              <button type="button" className={`btn xs ${sp.verdicts?.[f] === false ? 'red' : 'ghost'}`} onClick={() => p.g.dispatch({ type: 'SET_VERDICT', by: 'host', field: f, ok: false })}>✕</button>
            </span>
          ))}
        </div>
      )}
      {showResult && <div style={{ width: '100%', maxWidth: 1000 }}><ResultBlock v={v} r={r!} focus={v.turn!.teamId} /></div>}
      {v.mode === 'single' && !showResult && <SingleInputs {...p} />}
    </div>
  );
}
