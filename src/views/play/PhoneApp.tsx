// Телефон команды (390×844): вход в комнату, ответ, «ВЫЗОВ!», ставки и действия особых карточек.
import { useEffect, useMemo, useState } from 'react';
import { ClientGame, useClient } from '../../state/clientStore';
import type { PublicState } from '../../engine/view';
import { AnswerForm, SlotPick } from '../../ui/AnswerForm';
import { Countdown } from '../../ui/Countdown';
import { BoltIcon, NoteIcon, ThemeIcon } from '../../ui/Icons';
import { validYear, YearPad } from '../../ui/YearPad';
import { slotBounds, slotYearRange } from '../../engine/timeline';
import { atStake, MODIFIER_NAMES } from '../../engine/scoring';
import { SpecialActions } from '../shared/SpecialActions';
import { Amount } from '../shared/Amount';
import { colorOf, nameOf, teamOf } from '../shared/util';
import { Logo } from '../../ui/Decor';
import { ranking } from '../../engine/core';
import { MusicButtons } from '../tv/Player';

/** Понятная причина, почему нет связи (для диагностики). */
export function netReason(status: string, detail: string, room: string) {
  if (status === 'online') return 'связь с экраном есть, но он не отвечает — перезагрузите страницу на экране';
  if (detail.includes('host-offline') || detail.includes('peer-unavailable')) return `экран с комнатой ${room} не в сети — откройте или перезагрузите игру на экране и проверьте код`;
  if (detail.includes('connect-timeout')) return 'экран найден, но соединение не установилось — проверьте интернет';
  if (detail) return `нет связи с серверами комнат (${detail})`;
  return 'ищем экран…';
}

export function PhoneApp({ room }: { room: string }) {
  const c = useClient(useMemo(() => new ClientGame(room, 'team'), [room]));
  (window as any).__tmc = c; // для отладки и автотестов
  const v = c.view;
  if (!v) return <Shell><div className="phone-body"><Logo size={30} /><h2>Подключаемся к комнате {room}…</h2><div className="muted">{Date.now() - c.since > 15000
    ? 'Не получается достучаться до экрана. Проверьте, что экран показывает «Комната открыта», а код совпадает. Если телефон в рабочем Wi-Fi — переключитесь на мобильный интернет.'
    : 'Если долго — проверьте код комнаты на экране.'}</div>
    {Date.now() - c.since > 15000 && <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>Причина: {netReason(c.status, c.detail, room)}</div>}</div></Shell>;
  const me = c.you.teamId;
  if (!me || !teamOf(v, me)) return <Shell err={c.error}><Join c={c} v={v} /></Shell>;
  return <Shell err={c.error} status={c.status}><InGame c={c} v={v} me={me} /></Shell>;
}

function Shell({ children, err, status }: { children: any; err?: string; status?: string }) {
  return (
    <div className="phone">
      {children}
      {status && status !== 'online' && <div style={{ position: 'fixed', top: 0, left: 0, right: 0, background: '#FF8A3D', color: '#0A0A26', textAlign: 'center', fontWeight: 700, padding: 4, fontSize: 14 }}>Переподключаемся…</div>}
      {err && <div className="err-toast">{err}</div>}
    </div>
  );
}

function Join({ c, v }: { c: ClientGame; v: PublicState }) {
  const [team, setTeam] = useState('');
  const [player, setPlayer] = useState('');
  return (
    <div className="phone-body">
      <Logo size={30} />
      <h2>Комната {v.room}</h2>
      <label className="field">Ваше имя<input className="input" value={player} maxLength={24} onChange={(e) => setPlayer(e.target.value)} placeholder="Как вас зовут?" /></label>
      {v.teams.length > 0 && <div className="muted" style={{ fontWeight: 600 }}>Присоединиться к команде</div>}
      {v.teams.map((t) => (
        <button key={t.id} type="button" className="slot-btn" style={{ borderColor: t.color, textAlign: 'left', padding: '0 16px' }} onClick={() => c.send({ t: 'join_team', teamId: t.id, player })}>
          {t.name} <span className="muted" style={{ fontSize: 14 }}>{t.members.join(', ')}</span>
        </button>
      ))}
      {v.phase === 'lobby' && (
        <>
          <div className="muted" style={{ fontWeight: 600, marginTop: 8 }}>Или создайте новую</div>
          <input className="input" value={team} maxLength={24} onChange={(e) => setTeam(e.target.value)} placeholder="Название команды" />
          <button type="button" className="btn" disabled={!team.trim()} onClick={() => c.send({ t: 'create_team', name: team.trim(), player })}>СОЗДАТЬ КОМАНДУ</button>
        </>
      )}
    </div>
  );
}

function Top({ v, me, mine }: { v: PublicState; me: string; mine: boolean }) {
  const t = teamOf(v, me)!;
  return (
    <div className="phone-top" style={{ background: mine ? '#FFD23F' : t.color, color: '#0A0A26' }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1 }}>{mine ? 'ВАШ ХОД' : v.phase === 'lobby' ? 'ЖДЁМ НАЧАЛА' : 'ВЫ'}</div>
        <div className="head" style={{ fontSize: 24 }}>{t.name}</div>
      </div>
      <div className="digit" style={{ fontSize: 20 }}>{t.score}</div>
    </div>
  );
}

function ModPill({ v }: { v: PublicState }) {
  const t = v.turn;
  if (!t?.modifier || t.modifier === 'skip') return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start', background: '#FF5A1F', padding: '7px 14px', borderRadius: 999 }} className="head">
      <BoltIcon size={16} />{MODIFIER_NAMES[t.modifier].toUpperCase()} — на кону {atStake(v.config, t.modifier, t.final)}
    </div>
  );
}

function CardMini({ v, card }: { v: PublicState; card: any }) {
  if (!card) return null;
  const song = card.kind === 'song';
  return (
    <div className="card-mini" style={{ borderColor: song ? '#9B5CFF' : '#23E5DB' }}>
      {song ? <NoteIcon size={28} color="#9B5CFF" /> : <ThemeIcon theme={card.theme} size={28} color="#23E5DB" />}
      <div>
        <div className="head" style={{ fontSize: 18 }}>{song ? 'Звучит песня…' : card.text}</div>
        <div style={{ fontSize: 14, color: '#B8BBE0' }}>{song ? 'Слушайте и выбирайте место' : 'Событие · год скрыт'}</div>
      </div>
    </div>
  );
}

function InGame({ c, v, me }: { c: ClientGame; v: PublicState; me: string }) {
  const t = v.turn;
  const mine = t?.teamId === me && ['play', 'challenge', 'reveal', 'special', 'modifier'].includes(v.phase);
  const act = (a: any) => c.act(a);
  const now = () => c.now();
  const [y, setY] = useState<number | null>(null);
  const [chSlot, setChSlot] = useState<number | null>(null);
  useEffect(() => { setY(null); setChSlot(null); }, [t?.no]);
  let body: any = null;

  if (v.phase === 'lobby') {
    body = (<>
      <h2>Вы в студии!</h2>
      <div className="muted">Команда: {teamOf(v, me)!.members.join(', ') || '—'}. Ждём, когда ведущий начнёт игру.</div>
      <button type="button" className="btn ghost sm" onClick={() => c.send({ t: 'leave_team' })}>Сменить команду</button>
    </>);
  } else if (v.phase === 'modifier') {
    body = <div className="head" style={{ fontSize: 34, color: '#FF5A1F', textAlign: 'center', marginTop: 30 }}>МОДИФИКАТОР {MODIFIER_NAMES[t!.modifier!].toUpperCase()}!<div className="muted" style={{ fontSize: 16, marginTop: 10 }}>Смотрите на экран</div></div>;
  } else if (v.phase === 'play' && t) {
    if (mine) {
      body = (<>
        <ModPill v={v} />
        <CardMini v={v} card={t.card} />
        {t.card?.kind === 'song' && <MusicButtons status={v.music.status} big={false} onCmd={(cmd) => act({ type: 'MUSIC', cmd })} showExtra={v.config.music.mode === 'in_game'} skipSeconds={v.config.music.skipSeconds} />}
        <AnswerForm key={t.no} timeline={teamOf(v, me)!.timeline} isSong={t.card?.kind === 'song'} yearMin={v.config.yearRange.min} yearMax={v.config.yearRange.max}
          onSubmit={(answer) => act({ type: 'ANSWER', answer })} />
      </>);
    } else {
      body = (<><ModPill v={v} /><h2>Отвечают «{nameOf(v, t.teamId)}»</h2><CardMini v={v} card={t.card} /><div className="muted">Готовьте красную кнопку: после ответа можно бросить вызов.</div></>);
    }
  } else if (v.phase === 'challenge' && t) {
    const ch = t.challenge;
    const ans: any = t.answer;
    const tl = teamOf(v, t.teamId)!.timeline;
    const [L, R] = slotBounds(tl, ans.slot);
    const where = `${Number.isFinite(L) ? L : 'начало'} — сюда — ${Number.isFinite(R) ? R : 'конец'}`;
    const [chLo, chHi] = chSlot === null ? [v.config.yearRange.min, v.config.yearRange.max] : slotYearRange(tl, chSlot, v.config.yearRange.min, v.config.yearRange.max);
    if (mine) body = (<><ModPill v={v} /><h2>Ответ принят!</h2><div className="muted">Остальные могут бросить вызов. Смотрите на экран.</div>{!ch && <Countdown deadline={t.challengeDeadline} now={now} size={30} />}</>);
    else if (!ch) {
      body = (<>
        <ModPill v={v} />
        <div style={{ fontSize: 17 }}>Отвечают <b style={{ color: colorOf(v, t.teamId) }}>«{nameOf(v, t.teamId)}»</b>. Поставили: <b>{where}</b>. Их год закрыт.</div>
        <button type="button" onClick={() => act({ type: 'CHALLENGE' })} aria-label="ВЫЗОВ!"
          style={{ margin: '10px auto', width: 250, height: 250, borderRadius: '50%', border: '6px solid #fff', background: 'radial-gradient(circle at 35% 30%, #ff8095, #FF2E4D 45%, #a3001b)', boxShadow: '0 0 60px rgba(255,46,77,.8)', fontFamily: 'var(--f-head)', fontSize: 42, color: '#fff', animation: 'pulse 1.2s infinite' }}>
          ВЫЗОВ!
        </button>
        <div style={{ textAlign: 'center' }}><Countdown deadline={t.challengeDeadline} now={now} size={28} /></div>
        <div className="muted" style={{ textAlign: 'center' }}>Не согласны? Жмите, выберите своё место в их ленте и год. Не угадаете место — минус {atStake(v.config, t.modifier, t.final)}.</div>
      </>);
    } else if (ch.by === me) {
      body = ch.confirmed ? <><h2>Ваш вызов принят</h2><div className="muted">Ждём открытия ответа.</div></>
        : ch.late ? <><h2>Не успели</h2><div className="muted">Вызов не засчитан.</div></>
          : (<>
            <div style={{ background: '#FF2E4D', borderRadius: 12, padding: '10px 14px', fontWeight: 800 }}>ВАШ ВЫЗОВ ПРИНЯТ</div>
            <ModPill v={v} />
            <h2>1. Место в ленте «{nameOf(v, t.teamId)}»</h2>
            <div className="muted">Любое, в том числе то же, что у них. Угадаете место — карточку заберёт тот, чей год ближе.</div>
            <SlotPick timeline={tl} value={chSlot} onChange={(i) => { setChSlot(i); setY(null); }} />
            {chSlot !== null && (<>
              <h2>2. Точный год</h2>
              <YearPad value={y} onChange={setY} min={chLo} max={chHi} />
            </>)}
            <button type="button" className="btn" disabled={chSlot === null || !validYear(y, chLo, chHi)} onClick={() => act({ type: 'CHALLENGE_YEAR', slot: chSlot, year: y })}>
              ПОДТВЕРДИТЬ · <Countdown deadline={ch.deadline} now={now} size={18} color="#fff" />
            </button>
          </>);
    } else {
      body = (<><ModPill v={v} /><div className="head" style={{ fontSize: 30, color: '#7D80A8', textAlign: 'center' }}>ВЫЗОВ</div><h2 style={{ textAlign: 'center' }}>Вызов уже бросили «{nameOf(v, ch.by)}»</h2><div className="muted">За ход играет один вызов — первой нажавшей команды. Смотрите на большой экран.</div></>);
    }
  } else if ((v.phase === 'reveal' || v.phase === 'special') && t?.result && (v.phase === 'reveal' || ['result', 'reveal'].includes(t.special?.step ?? ''))) {
    const d = t.result.deltas[me];
    body = (<><h2>{t.result.headline}</h2>{d !== undefined && <div className="digit" style={{ fontSize: 36, color: d < 0 ? '#FF8A9B' : '#FFD23F' }}>{d > 0 ? '+' : ''}{d}</div>}<div className="muted">Смотрите разбор на экране.</div></>);
  } else if (v.phase === 'special' && t) {
    const songs = t.special?.card?.kind === 'song';
    body = (<>
      <div style={{ color: '#FFD23F', fontWeight: 800 }}>★ {nameOf(v, t.teamId)}</div>
      {songs && (t.special?.answerer === me || mine) && <MusicButtons status={v.music.status} big={false} onCmd={(cmd) => act({ type: 'MUSIC', cmd })} showExtra={v.config.music.mode === 'in_game'} skipSeconds={v.config.music.skipSeconds} />}
      <SpecialActions v={v} me={me} send={act} now={now} />
    </>);
  } else if (v.phase === 'final_bet') {
    body = <FinalBetPhone v={v} me={me} act={act} />;
  } else if (v.phase === 'final_reveal' || v.phase === 'end') {
    const r = ranking(v.teams);
    const pos = r.findIndex((x) => x.id === me) + 1;
    body = (<><h2>{v.phase === 'end' ? (pos === 1 ? 'Вы победили!' : `Вы на ${pos}-м месте`) : 'Последняя карточка открыта'}</h2>
      {v.finalBet?.result && <div className="digit" style={{ fontSize: 30, color: '#FFD23F' }}>{(v.finalBet.result.deltas[me] ?? 0) > 0 ? '+' : ''}{v.finalBet.result.deltas[me] ?? 0}</div>}
      {r.map((x, i) => <div key={x.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, color: x.id === me ? '#FFD23F' : undefined }}><span>{i + 1}. {x.name}</span><span className="digit" style={{ fontSize: 14 }}>{x.score}</span></div>)}</>);
  } else if (t) {
    body = <h2>Ход «{nameOf(v, t.teamId)}»</h2>;
  }
  return (<><Top v={v} me={me} mine={!!mine} /><div className="phone-body">{body}</div></>);
}

function FinalBetPhone({ v, me, act }: { v: PublicState; me: string; act: (a: any) => void }) {
  const fb = v.finalBet!;
  const [bet, setBet] = useState<number | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const t = teamOf(v, me)!;
  if (fb.bets[me]) return <><h2>Ставка принята</h2><div className="muted">Карточка откроется, когда все команды сделают ставки.</div></>;
  return (<>
    <h2>Последняя ставка</h2>
    <CardMini v={v} card={fb.card} />
    {bet === null ? <Amount label="Тайная ставка" max={t.score} onSubmit={setBet} submit="ДАЛЬШЕ" /> : (<>
      <div>Ставка: <b className="digit" style={{ color: '#FFD23F' }}>{bet}</b> <button type="button" className="btn xs ghost" style={{ width: 'auto', height: 36 }} onClick={() => setBet(null)}>изменить</button></div>
      <div className="muted" style={{ fontWeight: 600 }}>Место в вашей ленте</div>
      <SlotPick timeline={t.timeline} value={slot} onChange={setSlot} />
      <button type="button" className="btn" disabled={slot === null} onClick={() => act({ type: 'FINAL_BET', bet, slot })}>ПОДТВЕРДИТЬ</button>
    </>)}
  </>);
}
