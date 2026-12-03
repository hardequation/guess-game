import { findMissing, foundCsv, loadFound, missing } from '../../audio/trackFinder';
import { useEffect, useState } from 'react';
import type { TvGame } from '../../state/tvStore';
import { Beams, DanceFloor, DiscoBall, Logo } from '../../ui/Decor';
import { QR } from '../../ui/QR';
import { PhoneIcon } from '../../ui/Icons';
import { planDeck } from '../../engine/deck';
import { PRESETS } from '../../config/presets';
import { joinUrl, hostUrl } from './links';
import { STATUS_TEXT, setSpotifyClientId, spotifyConfigured, spotifyDeviceName, spotifyDevices, spotifyLogin, spotifyLogout, spotifyMode, spotifyRedirectUri, spotifyUseDevice, type SpotifyDevice, type SpotifyStatus } from '../../audio/spotify';
import { BRAND } from '../../config/brand';

export function deckSummary(g: TvGame) {
  const s = g.state;
  const n = Math.max(2, s.teams.length);
  const p = planDeck(s.config, n, g.content.videos.length > 0);
  const preset = PRESETS.find((x) => x.songShare === s.config.deck.songShare)?.name ?? 'Своя';
  const mins = p.total * s.config.deck.minutesPerTurn;
  const time = mins >= 60 ? `~${(mins / 60).toFixed(1).replace('.0', '').replace('.', ',')} ч` : `~${mins} мин`;
  return { p, preset, time };
}

export function SpotifyBadge({ status, detail, compact = false }: { status: SpotifyStatus; detail?: string; compact?: boolean }) {
  const ok = status === 'ready';
  const [setup, setSetup] = useState(false);
  const [pick, setPick] = useState(false);
  const connect = spotifyMode() === 'connect';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderRadius: 12, border: `2px solid ${ok ? '#23E5DB' : '#34386A'}`, background: '#0F0F33' }}>
      <span style={{ width: 14, height: 14, borderRadius: '50%', background: ok ? '#23E5DB' : status === 'connecting' ? '#FFD23F' : '#7D80A8' }} />
      <span style={{ fontWeight: 600, fontSize: 17 }} title={detail}>{STATUS_TEXT[status]}{ok && connect ? ` · играет на «${spotifyDeviceName()}»` : ''}</span>
      {(status === 'choose_device' || (ok && connect)) && (
        <button type="button" className="btn xs teal" onClick={() => setPick(true)}>{ok ? 'Сменить' : 'Выбрать устройство'}</button>
      )}
      {pick && <DevicePicker reason={detail} onClose={() => setPick(false)} />}
      {!compact && status !== 'ready' && status !== 'connecting' && status !== 'choose_device' && (
        <button type="button" className="btn xs teal" onClick={() => (spotifyConfigured() ? spotifyLogin() : setSetup(true))}>Войти в Spotify</button>
      )}
      {!compact && status === 'ready' && <button type="button" className="btn xs ghost" onClick={() => spotifyLogout()}>Выйти</button>}
      {setup && <SpotifySetup onClose={() => setSetup(false)} />}
    </div>
  );
}

/** Найти прямые ссылки Spotify для песен, у которых в таблице только поиск. */
function TrackFinder({ g }: { g: TvGame }) {
  const songs = g.content.songs;
  const [, force] = useState(0);
  const [run, setRun] = useState<{ done: number; total: number; found: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const left = missing(songs);
  const f = loadFound();
  const untried = left.filter((s) => !(s.id in f)).length;
  const foundTotal = songs.filter((s) => f[s.id]).length;
  const go = async (retry: boolean) => {
    setBusy(true);
    await findMissing(songs, (done, total, found) => setRun({ done, total, found }), retry);
    setBusy(false); force((x) => x + 1);
  };
  const download = () => {
    const blob = new Blob(['\ufeff' + foundCsv(songs)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'spotify-links.csv'; a.click();
  };
  if (!left.length && !foundTotal) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, color: '#B8BBE0' }}>
      {busy && run ? <span>Ищу треки: {run.done} из {run.total} · найдено {run.found}</span>
        : untried > 0 ? <button type="button" className="btn xs teal" onClick={() => go(false)}>Найти треки для {untried} песен без ссылки</button>
          : <span>Без ссылки: {left.length}{foundTotal ? ` · найдено ${foundTotal}` : ''}</span>}
      {!busy && untried === 0 && left.length > 0 && <button type="button" className="btn xs ghost" onClick={() => go(true)}>Искать ещё раз</button>}
      {!busy && foundTotal > 0 && <button type="button" className="btn xs ghost" onClick={download}>Скачать ссылки (CSV)</button>}
    </div>
  );
}

/** Выбор устройства Spotify Connect: приложение Spotify на телевизоре, телефоне, колонке. */
function DevicePicker({ reason, onClose }: { reason?: string; onClose: () => void }) {
  const [list, setList] = useState<SpotifyDevice[] | null>(null);
  const refresh = () => { setList(null); spotifyDevices().then(setList); };
  useEffect(refresh, []);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(5,5,20,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div className="panel" style={{ width: 900, padding: '30px 38px', display: 'flex', flexDirection: 'column', gap: 16 }} onClick={(e) => e.stopPropagation()}>
        <div className="head" style={{ fontSize: 34, color: '#23E5DB' }}>Где играть музыку?</div>
        <div style={{ fontSize: 20, lineHeight: 1.45, color: '#C9CCE0' }}>
          {reason ? `${reason}. ` : ''}Игра будет включать песни на выбранном устройстве Spotify сама — без страницы Spotify и без названий на экране.
          Откройте приложение <b>Spotify на телевизоре</b> (или на телефоне, колонке) с тем же аккаунтом — оно появится в списке.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {list === null && <div className="muted" style={{ fontSize: 20 }}>Ищем устройства…</div>}
          {list?.length === 0 && <div style={{ fontSize: 20, color: '#FF8A3D' }}>Устройств не видно. Откройте Spotify на телевизоре или телефоне и нажмите «Обновить».</div>}
          {list?.map((d) => (
            <button key={d.id} type="button" className="slot-btn" style={{ fontSize: 22, minHeight: 60, textAlign: 'left', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              onClick={() => { spotifyUseDevice(d); onClose(); }}>
              <span>{d.name}</span><span className="muted" style={{ fontSize: 16 }}>{d.type}{d.active ? ' · сейчас играет' : ''}</span>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>Закрыть</button>
          <button type="button" className="btn teal" onClick={refresh}>Обновить</button>
        </div>
      </div>
    </div>
  );
}

/** Первый вход: Spotify пускает только через своё приложение разработчика, поэтому один раз
 *  нужен его Client ID. Он сохраняется в этом браузере, дальше вход — одной кнопкой. */
function SpotifySetup({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState('');
  const [copied, setCopied] = useState(false);
  const uri = spotifyRedirectUri();
  const valid = /^[0-9a-f]{32}$/i.test(id.trim());
  const copy = () => { navigator.clipboard?.writeText(uri).then(() => setCopied(true)).catch(() => {}); };
  const step = { fontSize: 20, lineHeight: 1.45 } as const;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(5,5,20,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div className="panel" style={{ width: 980, padding: '30px 38px', display: 'flex', flexDirection: 'column', gap: 16 }} onClick={(e) => e.stopPropagation()}>
        <div className="head" style={{ fontSize: 34, color: '#23E5DB' }}>Вход в Spotify</div>
        <div style={{ ...step, color: '#C9CCE0' }}>Нужен Spotify Premium. Один раз (≈3 минуты) создайте своё приложение Spotify — так Spotify разрешает играм включать музыку:</div>
        <ol style={{ ...step, margin: 0, paddingLeft: 28, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>Откройте <b>developer.spotify.com/dashboard</b>, войдите и нажмите <b>Create app</b>. Имя и описание — любые.</li>
          <li>В <b>Redirect URIs</b> вставьте этот адрес и нажмите Add:
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}>
              <code style={{ background: '#0A0A26', border: '2px solid #34386A', borderRadius: 8, padding: '6px 12px', fontSize: 18, color: '#FFD23F' }}>{uri}</code>
              <button type="button" className="btn xs ghost" onClick={copy}>{copied ? 'Скопировано' : 'Копировать'}</button>
            </div>
          </li>
          <li>Отметьте <b>Web API</b> и <b>Web Playback SDK</b>, сохраните.</li>
          <li>В приложении: <b>User Management</b> — добавьте email своего Spotify.</li>
          <li>Скопируйте <b>Client ID</b> из Settings приложения и вставьте сюда:</li>
        </ol>
        <input className="input" autoFocus value={id} onChange={(e) => setId(e.target.value)} placeholder="Client ID (32 символа)" style={{ fontSize: 20 }} />
        <div style={{ display: 'flex', gap: 14, justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>Отмена</button>
          <button type="button" className="btn teal" disabled={!valid} onClick={() => { setSpotifyClientId(id); spotifyLogin(); }}>Сохранить и войти</button>
        </div>
      </div>
    </div>
  );
}

export function Lobby({ g, spotify, onSettings }: { g: TvGame; spotify: { s: SpotifyStatus; d: string }; onSettings: () => void }) {
  const s = g.state;
  const [name, setName] = useState('');
  const [showHost, setShowHost] = useState(false);
  const single = s.mode === 'single';
  const { p, preset, time } = deckSummary(g);
  const add = () => { if (g.dispatch({ type: 'ADD_TEAM', by: 'host', name }) === '') setName(''); };
  const players = s.teams.reduce((n, t) => n + t.members.length, 0);
  const canStart = s.teams.length >= s.config.teams.min;
  return (
    <>
      <Beams />
      <DanceFloor height={72} />
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '34px 64px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <DiscoBall size={80} />
          <div><Logo size={62} /><div style={{ color: '#B8BBE0', fontSize: 20, marginTop: 6 }}>{BRAND.subtitle}</div></div>
        </div>
        <div className="seg" style={{ width: 460 }}>
          <button type="button" aria-pressed={!single} onClick={() => g.dispatch({ type: 'SET_MODE', by: 'host', mode: 'multi' })}>Телефоны команд</button>
          <button type="button" aria-pressed={single} onClick={() => g.dispatch({ type: 'SET_MODE', by: 'host', mode: 'single' })}>Одно устройство</button>
        </div>
      </div>

      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '560px 1fr', gap: 56, padding: '30px 64px 0' }}>
        <div style={{ background: '#12123A', border: '3px dashed #23E5DB', borderRadius: 24, padding: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, minHeight: 660 }}>
          {!single ? (
            <>
              <div className="head" style={{ fontSize: 34, color: '#23E5DB' }}>Подключайтесь!</div>
              <QR value={joinUrl(s.room)} size={320} />
              <div style={{ fontSize: 20, color: '#C9CCE0' }}>или введите код комнаты</div>
              <div style={{ display: 'flex', gap: 12 }}>
                {s.room.split('').map((ch, i) => (
                  <div key={i} className="digit" style={{ width: 72, height: 84, borderRadius: 12, background: '#0A0A26', border: '3px solid #FF3EA5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, color: '#FF3EA5' }}>{ch}</div>
                ))}
              </div>
              <div style={{ fontSize: 15, color: g.extras.netStatus === 'online' ? '#23E5DB' : '#FF8A3D' }}>
                {g.extras.netStatus === 'online' ? `Комната открыта · устройств на связи: ${g.connectedCount()}` : g.extras.netStatus === 'error' ? `Нет связи с сервером комнат${g.extras.netDetail ? ` (${g.extras.netDetail})` : ''}, пробуем ещё…` : 'Открываем комнату…'}
              </div>
            </>
          ) : (
            <>
              <div className="head" style={{ fontSize: 34, color: '#23E5DB' }}>Одно устройство</div>
              <div style={{ fontSize: 22, color: '#C9CCE0', textAlign: 'center', lineHeight: 1.5 }}>Все ответы вводятся на этом экране.<br />Сеть не нужна.</div>
              <PhoneIcon size={140} color="#34386A" />
            </>
          )}
          <div style={{ marginTop: 'auto', display: 'flex', gap: 10, width: '100%' }}>
            <input className="input" placeholder="Название команды" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
            <button type="button" className="btn sm teal" onClick={add} disabled={s.teams.length >= s.config.teams.max}>Добавить</button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div className="head" style={{ fontSize: 34 }}>Команды в студии</div>
            <div style={{ fontSize: 20, color: '#B8BBE0' }}>{s.teams.length} {s.teams.length === 1 ? 'команда' : s.teams.length < 5 && s.teams.length > 1 ? 'команды' : 'команд'}{players ? ` · ${players} игроков` : ''} · от {s.config.teams.min} до {s.config.teams.max}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 470, maxHeight: 520, overflow: 'auto' }}>
            {!s.teams.length && <div style={{ fontSize: 22, color: '#7D80A8', padding: 24 }}>Пока никого. {single ? 'Добавьте команды слева.' : 'Отсканируйте QR телефоном — или добавьте команду вручную.'}</div>}
            {s.teams.map((t) => {
              const ready = single || t.online > 0;
              return (
                <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 20px', borderRadius: 14, background: '#12123A', border: `3px solid ${t.color}`, animation: 'slideIn .3s' }}>
                  <div style={{ width: 20, height: 20, borderRadius: 4, background: t.color, boxShadow: `0 0 10px ${t.color}` }} />
                  <div className="head" style={{ fontSize: 26, width: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                  <div style={{ flex: 1, fontSize: 19, color: '#C9CCE0' }}>{t.members.join(', ') || (single ? '' : 'ждём игроков')}</div>
                  <div style={{ fontWeight: 800, fontSize: 15, padding: '6px 12px', borderRadius: 6, ...(ready ? { background: '#23E5DB', color: '#0A0A26' } : { border: '2px dashed #7D80A8', color: '#C9CCE0' }) }}>{ready ? 'ГОТОВЫ' : 'ЖДЁМ'}</div>
                  <button type="button" className="btn xs ghost" aria-label={`Убрать ${t.name}`} onClick={() => g.dispatch({ type: 'REMOVE_TEAM', by: 'host', teamId: t.id })}>✕</button>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <SpotifyBadge status={spotify.s} detail={spotify.d} />
            {spotify.s === 'ready' && <TrackFinder g={g} />}
            <button type="button" className="btn xs ghost" onClick={() => setShowHost(!showHost)}>Пульт ведущего</button>
            <div style={{ fontSize: 18, color: '#B8BBE0' }}>Колода: {preset} · {p.total} карточек · {time}</div>
          </div>
          {g.lastError && <div style={{ color: '#FF8A9B', fontSize: 18 }}>{g.lastError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 16, marginTop: 4 }}>
            <button type="button" className="btn ghost" onClick={onSettings}>Настройки партии</button>
            <button type="button" className="btn" disabled={!canStart} onClick={() => g.dispatch({ type: 'START_GAME', by: 'host' })}>НАЧАТЬ ИГРУ</button>
          </div>
        </div>
      </div>
      {showHost && (
        <div onClick={() => setShowHost(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(5,5,26,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 20 }}>
          <div className="panel" style={{ padding: 36, display: 'flex', gap: 32, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
            <QR value={hostUrl(s.room, g.hostKey)} size={300} />
            <div style={{ maxWidth: 520, fontSize: 21, lineHeight: 1.5 }}>
              <div className="head" style={{ fontSize: 30, color: '#FFD23F' }}>Пульт ведущего</div>
              Отсканируйте этим кодом телефон ведущего: на нём «Открыть ответ», ✅/❌ текстовых ответов, «Следующий ход», музыка, мьют и режим комментатора.<br />
              <span className="muted">Не показывайте этот код командам.</span>
              <div style={{ marginTop: 16 }}><button type="button" className="btn sm" onClick={() => setShowHost(false)}>Закрыть</button></div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
