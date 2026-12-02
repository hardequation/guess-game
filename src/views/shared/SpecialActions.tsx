// Действия особых карточек для конкретной команды. Используется на телефоне и на ТВ в режиме «одно устройство».
import { useState } from 'react';
import type { PublicState } from '../../engine/view';
import type { Answer } from '../../engine/types';
import { AnswerForm, SlotPick } from '../../ui/AnswerForm';
import { Countdown } from '../../ui/Countdown';
import { validYear, YearPad } from '../../ui/YearPad';
import { Amount } from './Amount';
import { nameOf, teamOf, type Send } from './util';
import { TvAnswer } from '../tv/TvAnswer';
import { LETTERS } from '../../engine/specials/blitz';
import { SPECIALS } from '../../engine/specials';

type Props = { v: PublicState; me: string; send: Send; now: () => number; tv?: boolean };

const Wait = ({ text }: { text: string }) => <div className="panel" style={{ padding: 18, textAlign: 'center', fontSize: 18 }}>{text}</div>;

function TeamPicker({ v, me, onPick, only, title }: { v: PublicState; me: string; onPick: (id: string) => void; only?: string[]; title: string }) {
  const list = v.teams.filter((t) => t.id !== me && (!only || only.includes(t.id)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="muted" style={{ fontWeight: 600 }}>{title}</div>
      {list.map((t) => (
        <button key={t.id} type="button" className="slot-btn" style={{ borderColor: t.color, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 16px' }} onClick={() => onPick(t.id)}>
          <span>{t.name}</span><span className="digit" style={{ color: '#FFD23F', fontSize: 14 }}>{t.score}</span>
        </button>
      ))}
    </div>
  );
}

function YearSecret({ onSubmit, v, label, compact }: { onSubmit: (y: number) => void; v: PublicState; label: string; compact?: boolean }) {
  const [y, setY] = useState<number | null>(null);
  const { min, max } = v.config.yearRange;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="muted" style={{ fontWeight: 600 }}>{label}</div>
      <YearPad compact={compact} value={y} onChange={setY} min={min} max={max} />
      <button type="button" className="btn" disabled={!validYear(y, min, max)} onClick={() => validYear(y, min, max) && onSubmit(y)}>ПОДТВЕРДИТЬ ГОД</button>
    </div>
  );
}

function Blitz({ v, me, send, now, tv }: Props) {
  const sp = v.turn!.special!;
  const [name, setName] = useState(sp.player ?? '');
  if (v.turn!.teamId !== me) return <Wait text={`Блиц у команды «${nameOf(v, v.turn!.teamId)}». Отвечает один игрок — не подсказывайте!`} />;
  if (sp.step === 'intro') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 17 }}>Выберите одного игрока: он один отвечает на все три вопроса, остальные молчат.</div>
        <label className="field">Кто отвечает<input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => send({ type: 'SP', op: 'player', name })} placeholder="Имя игрока" /></label>
        <button type="button" className="btn big yellow" onClick={() => { send({ type: 'SP', op: 'player', name }); send({ type: 'SP', op: 'start' }); }}>НАЧАТЬ БЛИЦ</button>
      </div>
    );
  }
  if (sp.step !== 'running') return null;
  return (
    <div style={{ display: 'flex', flexDirection: tv ? 'row' : 'column', gap: 16 }}>
      <div style={{ textAlign: 'center' }}><Countdown deadline={sp.deadline} now={now} size={tv ? 48 : 36} /></div>
      {sp.questions.map((q: any, i: number) => (
        <div key={q.id} className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
          <div style={{ fontWeight: 800, color: '#FFD23F' }}>{i + 1} · {q.type === 'order' ? 'Порядок' : q.type === 'year' ? 'Год' : 'Что / где'}</div>
          <div style={{ fontSize: 17 }}>{q.text || 'Расставьте по порядку, от раннего к позднему'}</div>
          {q.type === 'order' && <OrderInput items={q.items} value={sp.answers[i] ?? []} onChange={(val) => send({ type: 'SP', op: 'answer', index: i, value: val })} />}
          {q.type === 'year' && <BlitzYear compact={tv} value={sp.answers[i]} v={v} onChange={(val) => send({ type: 'SP', op: 'answer', index: i, value: val })} />}
          {q.type === 'where' && <BlitzText value={sp.answers[i] ?? ''} onChange={(val) => send({ type: 'SP', op: 'answer', index: i, value: val })} />}
        </div>
      ))}
      <button type="button" className="btn teal" onClick={() => send({ type: 'SP', op: 'done' })}>ГОТОВО</button>
    </div>
  );
}

function OrderInput({ items, value, onChange }: { items: { text: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const letters = items.map((_, i) => LETTERS[i]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((it, i) => {
        const pos = value.indexOf(letters[i]);
        return (
          <button key={i} type="button" className="slot-btn" aria-pressed={pos >= 0} style={{ textAlign: 'left', padding: '8px 12px', display: 'flex', gap: 10, alignItems: 'center' }}
            onClick={() => onChange(pos >= 0 ? value.filter((x) => x !== letters[i]) : [...value, letters[i]])}>
            <b className="digit" style={{ fontSize: 14 }}>{letters[i]}</b><span style={{ flex: 1 }}>{it.text}</span>{pos >= 0 && <b>{pos + 1}</b>}
          </button>
        );
      })}
      <div className="muted" style={{ fontSize: 14 }}>Нажимайте от раннего к позднему: {value.length ? value.join(' → ') : '—'}</div>
    </div>
  );
}

function BlitzYear({ value, onChange, v, compact }: { value: number | null; onChange: (v: number | null) => void; v: PublicState; compact?: boolean }) {
  return <YearPad compact={compact} value={value} onChange={(y) => onChange(y)} min={v.config.yearRange.min} max={v.config.yearRange.max} />;
}

function BlitzText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [t, setT] = useState(value);
  return <input className="input" value={t} placeholder="Ответ" onChange={(e) => setT(e.target.value)} onBlur={() => onChange(t)} onKeyDown={(e) => e.key === 'Enter' && onChange(t)} />;
}

function SongOrEvent({ v, me, send }: Props) {
  const sp = v.turn!.special!;
  if (v.turn!.teamId !== me) return <Wait text={`«${nameOf(v, v.turn!.teamId)}» решают, что было раньше.`} />;
  if (sp.step !== 'answer') return null;
  const song = sp.pair?.a?.kind === 'song' ? sp.pair.a : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 18 }}>Что было раньше?</div>
      {song?.qrUrl && <a className="btn ghost sm" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={song.qrUrl} target="_blank" rel="noreferrer">Открыть песню «А»</a>}
      <div style={{ display: 'flex', gap: 12 }}>
        <button type="button" className="btn big violet" style={{ flex: 1, height: 110, fontSize: 48 }} onClick={() => send({ type: 'SP', op: 'pick', choice: 'a' })}>А</button>
        <button type="button" className="btn big teal" style={{ flex: 1, height: 110, fontSize: 48 }} onClick={() => send({ type: 'SP', op: 'pick', choice: 'b' })}>Б</button>
      </div>
    </div>
  );
}

function AnswerOn({ v, owner, send, tv, label }: { v: PublicState; owner: string; send: Send; tv?: boolean; label?: string }) {
  const sp = v.turn!.special!;
  const tl = teamOf(v, owner)!.timeline;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {label && <div style={{ fontSize: 18 }}>{label}</div>}
      {tv ? (
        <TvAnswer timeline={tl} color={teamOf(v, owner)!.color} isSong={sp.card?.kind === 'song'} yearMin={v.config.yearRange.min} yearMax={v.config.yearRange.max}
          onSubmit={(answer: Answer) => send({ type: 'SP', op: 'answer', answer })} />
      ) : (
        <AnswerForm timeline={tl} isSong={sp.card?.kind === 'song'} yearMin={v.config.yearRange.min} yearMax={v.config.yearRange.max}
          onSubmit={(answer: Answer) => send({ type: 'SP', op: 'answer', answer })} />
      )}
    </div>
  );
}

function Gift({ v, me, send, tv }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  if (sp.step === 'choose') return me === A ? <TeamPicker v={v} me={me} title="Кому дарим карточку?" onPick={(id) => send({ type: 'SP', op: 'target', teamId: id })} /> : <Wait text={`«${nameOf(v, A)}» выбирают, кому подарить карточку.`} />;
  if (sp.step === 'answer') return me === sp.target ? <AnswerOn v={v} owner={me} send={send} tv={tv} label="Вам подарили карточку — поставьте её в свою ленту" /> : <Wait text={`Отвечают «${nameOf(v, sp.target)}».`} />;
  return null;
}

function Duel({ v, me, send, tv }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  if (sp.step === 'choose') return me === A ? <TeamPicker v={v} me={me} title="Кого вызываете на дуэль?" onPick={(id) => send({ type: 'SP', op: 'target', teamId: id })} /> : <Wait text={`«${nameOf(v, A)}» выбирают соперника.`} />;
  if (sp.step === 'respond') {
    if (me !== sp.target) return <Wait text={`«${nameOf(v, sp.target)}» решают, принять ли дуэль.`} />;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 18 }}>«{nameOf(v, A)}» вызывают вас на дуэль! Ближе к году — +{v.config.duel.reward}, дальше — −{v.config.duel.penalty}.</div>
        <button type="button" className="btn big" onClick={() => send({ type: 'SP', op: 'accept' })}>ПРИНЯТЬ</button>
        <button type="button" className="btn ghost" onClick={() => send({ type: 'SP', op: 'refuse' })}>Отказаться (−{v.config.duel.refuseCost})</button>
      </div>
    );
  }
  if (sp.step === 'years') {
    if (me !== A && me !== sp.target) return <Wait text="Дуэлянты тайно называют год." />;
    if (sp.years?.[me] !== undefined) return <Wait text="Ваш год принят. Ждём соперника." />;
    return <YearSecret compact={tv} v={v} label="Назовите точный год (тайно)" onSubmit={(year) => send({ type: 'SP', op: 'year', year, as: me })} />;
  }
  return null;
}

function Stake({ v, me, send, tv }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  if (me !== A) return <Wait text={`«${nameOf(v, A)}» ${sp.step === 'bet' ? 'делают ставку' : 'отвечают'}.`} />;
  if (sp.step === 'bet') {
    const max = Math.min(v.config.stake.max, teamOf(v, A)!.score);
    return <Amount label="Ваша ставка" max={max} onSubmit={(amount) => send({ type: 'SP', op: 'bet', amount })} />;
  }
  if (sp.step === 'answer') return <AnswerOn v={v} owner={A} send={send} tv={tv} label={`Ставка ${sp.bet}. Поставьте карточку в ленту.`} />;
  return null;
}

function Double({ v, me, send, tv }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  const [slots, setSlots] = useState<(number | null)[]>([null, null]);
  if (me !== A) return <Wait text={`«${nameOf(v, A)}» ставят две карточки сразу.`} />;
  if (sp.step !== 'answer') return null;
  const tl = teamOf(v, A)!.timeline;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: tv ? 'row' : 'column', gap: 16 }}>
        {sp.cards.map((c: any, i: number) => (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800 }}>Карточка {i + 1}: {c.kind === 'song' ? 'песня' : c.text}</div>
            <SlotPick timeline={tl} value={slots[i]} tv={tv} onChange={(x) => setSlots(slots.map((s, j) => (j === i ? x : s)))} />
          </div>
        ))}
      </div>
      <button type="button" className="btn" disabled={slots.some((x) => x === null)} onClick={() => send({ type: 'SP', op: 'answer', slots })}>ОТВЕТИТЬ</button>
    </div>
  );
}

function Auction({ v, me, send, now, tv }: Props) {
  const sp = v.turn!.special!;
  const [custom, setCustom] = useState('');
  if (sp.step === 'bidding') {
    const cur = sp.leader ? sp.bids[sp.leader] : 0;
    const score = Math.max(teamOf(v, me)?.score ?? 0, v.config.auction.steps[0] ?? 0);
    const bid = (amount: number) => send({ type: 'SP', op: 'bid', amount, as: me });
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Лидер: <b>{sp.leader ? `${nameOf(v, sp.leader)} — ${cur}` : 'пока никого'}</b></span>
          <Countdown deadline={sp.deadline} now={now} size={tv ? 28 : 22} />
        </div>
        {sp.leader === me ? <Wait text="Ваша ставка лидирует!" /> : (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              {v.config.auction.steps.map((st) => (
                <button key={st} type="button" className="btn yellow" style={{ flex: 1 }} disabled={cur + st > score} onClick={() => bid(cur + st)}>+{st}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <input className="input" inputMode="numeric" placeholder={`своя сумма (до ${score})`} value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} />
              <button type="button" className="btn sm" disabled={!custom || Number(custom) <= cur || Number(custom) > score} onClick={() => { bid(Number(custom)); setCustom(''); }}>Ставлю</button>
            </div>
            {score <= cur && <div className="muted">Больше {score} поставить нельзя.</div>}
          </>
        )}
      </div>
    );
  }
  if (sp.step === 'answer') return me === sp.leader ? <AnswerOn v={v} owner={me} send={send} tv={tv} label={`Вы выиграли торги (${sp.bids[me]}). Поставьте карточку в ленту.`} /> : <Wait text={`Отвечают победители торгов — «${nameOf(v, sp.leader)}».`} />;
  return null;
}

function Rewind({ v, me, send }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  if (me !== A) return <Wait text={`«${nameOf(v, A)}» выбирают, чей ход перемотать.`} />;
  if (sp.step === 'none') return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Wait text="Перематывать пока нечего — другие команды ещё не ходили." />
      <button type="button" className="btn" onClick={() => send({ type: 'SP', op: 'skip' })}>ДАЛЬШЕ</button>
    </div>
  );
  if (sp.step === 'choose') return <TeamPicker v={v} me={me} only={sp.eligible} title="Чей последний ход отменяем?" onPick={(id) => send({ type: 'SP', op: 'target', teamId: id })} />;
  return null;
}

function Union({ v, me, send, tv }: Props) {
  const sp = v.turn!.special!, A = v.turn!.teamId;
  if (sp.step === 'choose') return me === A ? <TeamPicker v={v} me={me} title="С кем заключаете союз?" onPick={(id) => send({ type: 'SP', op: 'partner', teamId: id })} /> : <Wait text={`«${nameOf(v, A)}» выбирают партнёра.`} />;
  if (sp.step === 'contrib') {
    if (me !== A && me !== sp.partner) return <Wait text="Союзники решают, сколько вложить." />;
    if (sp.contrib?.[me] !== undefined) return <Wait text={`Ваш вклад: ${sp.contrib[me]}. Ждём партнёра.`} />;
    return <Amount label="Ваш вклад" max={teamOf(v, me)!.score} onSubmit={(amount) => send({ type: 'SP', op: 'contrib', amount, as: me })} />;
  }
  if (sp.step === 'answer') return me === A || me === sp.partner ? <AnswerOn v={v} owner={A} send={send} tv={tv} label={`Отвечаете вместе по ленте «${nameOf(v, A)}»`} /> : <Wait text="Союз отвечает." />;
  return null;
}

const MAP: Record<string, (p: Props) => any> = { blitz: Blitz, songOrEvent: SongOrEvent, gift: Gift, duel: Duel, stake: Stake, double: Double, auction: Auction, rewind: Rewind, union: Union };

export function SpecialActions(p: Props) {
  const sp = p.v.turn?.special;
  if (!sp || p.v.phase !== 'special') return null;
  const C = MAP[sp.kind];
  return C ? <C {...p} /> : <Wait text={SPECIALS[sp.kind as keyof typeof SPECIALS]?.rule ?? ''} />;
}

/** Кто сейчас должен что-то ввести в особой карточке (для ТВ в режиме «одно устройство»). */
export function pendingActors(v: PublicState): string[] {
  const sp = v.turn?.special;
  if (!sp || v.phase !== 'special' || sp.step === 'result' || sp.step === 'reveal') return [];
  const A = v.turn!.teamId;
  switch (sp.kind) {
    case 'gift': return [sp.step === 'answer' ? sp.target : A];
    case 'duel': return sp.step === 'respond' ? [sp.target] : sp.step === 'years' ? [A, sp.target].filter((x) => sp.years?.[x] === undefined) : [A];
    case 'auction': return sp.step === 'answer' ? [sp.leader] : v.teams.map((t) => t.id);
    case 'union': return sp.step === 'contrib' ? [A, sp.partner].filter((x) => sp.contrib?.[x] === undefined) : [A];
    default: return [A];
  }
}

/** Ввод тайный: передайте устройство команде */
export function isSecretStep(v: PublicState) {
  const sp = v.turn?.special;
  return !!sp && sp.kind === 'duel' && sp.step === 'years';
}
