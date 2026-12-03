// Настройки партии (ТЗ §10): пресеты, состав колоды, темы, зарубежные, фильтры, особые карточки, модификаторы,
// финал, комментатор (18+ и мат), звук, режим песни. Свои настройки сохраняются под именем.
import { useMemo, useState, type ReactNode } from 'react';
import { cloneConfig, DEFAULTS, type Config } from '../../config/defaults';
import { applyPreset, PRESETS, type PresetId } from '../../config/presets';
import type { TvGame } from '../../state/tvStore';
import { planDeck, songAllowed } from '../../engine/deck';
import { SPECIALS } from '../../engine/specials';
import { MODIFIER_NAMES } from '../../engine/scoring';
import type { ModifierKind, SpecialKind, Theme } from '../../engine/types';
import { KEYS, load, save } from '../../state/storage';

const Sec = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="panel" style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div className="head" style={{ fontSize: 23 }}>{title}</div>
    {children}
  </div>
);

function Slider({ label, value, min, max, step = 5, suffix = '%', onChange }: { label: ReactNode; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 18 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><b style={{ color: '#FFD23F' }}>{value}{suffix}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: '#FF3EA5', height: 26 }} />
    </label>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!on)} aria-pressed={on} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'transparent', border: 'none', fontSize: 18, padding: 0, textAlign: 'left' }}>
      <span style={{ width: 54, height: 30, borderRadius: 15, background: on ? '#23E5DB' : '#34386A', position: 'relative', flex: 'none', transition: 'background .2s' }}>
        <span style={{ position: 'absolute', top: 3, left: on ? 27 : 3, width: 24, height: 24, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
      </span>
      {label}
    </button>
  );
}

const THEMES: { k: Theme; name: string; c: string }[] = [
  { k: 'pop', name: 'Поп-культура', c: '#FF3EA5' }, { k: 'sport', name: 'Спорт', c: '#23E5DB' }, { k: 'history', name: 'История', c: '#FFD23F' }, { k: 'video', name: 'Видео', c: '#9B5CFF' },
];
const DECADES = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

export function Settings({ g, onClose }: { g: TvGame; onClose: () => void }) {
  const [c, setC] = useState<Config>(() => cloneConfig(g.state.config));
  const [presetName, setPresetName] = useState('');
  const [saved, setSaved] = useState<{ name: string; config: Config }[]>(() => load(KEYS.presets, []));
  const upd = (f: (x: Config) => void) => setC((old) => { const n = cloneConfig(old); f(n); return n; });
  const teams = Math.max(2, g.state.teams.length);
  const hasVideos = g.content.videos.length > 0;
  const plan = planDeck(c, teams, hasVideos);
  const presetId: PresetId = (PRESETS.find((p) => p.songShare === c.deck.songShare && c.deck.specialShare === DEFAULTS.deck.specialShare)?.id ?? 'custom') as PresetId;
  const mins = plan.total * c.deck.minutesPerTurn;

  const warnings = useMemo(() => {
    const w: string[] = [];
    const adult = c.commentator.mode === 'adult';
    const songs = g.content.songs.filter((s) => songAllowed(s, c, adult));
    const f = songs.filter((s) => s.lang === 'foreign').length;
    const r = songs.filter((s) => s.lang === 'ru').length;
    if (c.deck.foreignEnabled && f < plan.foreign) w.push(`Утверждённых зарубежных песен (${f}) меньше, чем нужно для доли (${plan.foreign}) — недостающие займут русские.`);
    if (r + f < plan.songs) w.push(`Песен под фильтры (${r + f}) меньше, чем нужно (${plan.songs}). Ослабьте фильтры десятилетий/эшелона.`);
    const themeSum = Object.values(c.deck.themeShare).reduce((a, b) => a + b, 0);
    if (Math.abs(themeSum - 1) > 0.01) w.push(`Сумма тем событий ${Math.round(themeSum * 100)}% — будет нормирована к 100%.`);
    return w;
  }, [c, plan, g.content]);

  const saveAll = () => {
    const err = g.dispatch({ type: 'SET_CONFIG', by: 'host', config: c });
    if (!err) onClose();
  };
  const ageOk = () => g.state.ageConfirmed || window.confirm('Комментатор 18+: шутки для взрослых. Всем в комнате есть 18 лет?');

  return (
    <div style={{ position: 'absolute', inset: 0, padding: '26px 44px', display: 'flex', flexDirection: 'column', gap: 16, overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="head" style={{ fontSize: 46 }}>Настройки партии</div>
        <div style={{ fontSize: 20, color: '#B8BBE0' }}>{teams} команд · колода <b className="digit" style={{ color: '#FFD23F', fontSize: 18 }}>{plan.total}</b> карточек · ~{Math.floor(mins / 60)} ч {mins % 60 ? `${mins % 60} мин` : ''} · {plan.songs} песен ({plan.foreign} заруб.), {plan.events} событий, {plan.markers} ★</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '400px 1fr 1fr 1fr', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#B8BBE0', letterSpacing: 1 }}>ПРЕСЕТ</div>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => p.songShare !== null && setC(applyPreset(c, p.id))}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', padding: '12px 18px', borderRadius: 14, ...(presetId === p.id ? { background: '#2A1240', border: '3px solid #FF3EA5', boxShadow: '0 0 20px rgba(255,62,165,.45)' } : { background: '#12123A', border: '3px solid #26265A' }) }}>
              <span className="head" style={{ fontSize: 22 }}>{p.name}</span>
              <span style={{ fontSize: 15, color: '#C9CCE0', marginTop: 4 }}>{p.desc}</span>
            </button>
          ))}
          {saved.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn xs ghost" style={{ flex: 1 }} onClick={() => setC(cloneConfig(p.config))}>«{p.name}»</button>
              <button type="button" className="btn xs ghost" aria-label="Удалить" onClick={() => { const n = saved.filter((_, j) => j !== i); setSaved(n); save(KEYS.presets, n); }}>✕</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" placeholder="Имя своих настроек" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
            <button type="button" className="btn xs teal" disabled={!presetName.trim()} onClick={() => { const n = [...saved.filter((x) => x.name !== presetName.trim()), { name: presetName.trim(), config: c }]; setSaved(n); save(KEYS.presets, n); setPresetName(''); }}>Сохранить</button>
          </div>
          <button type="button" className="btn xs ghost" onClick={() => setC(cloneConfig(DEFAULTS))}>Сбросить к стандартной</button>

          <div style={{ fontSize: 15, fontWeight: 800, color: '#B8BBE0', letterSpacing: 1, marginTop: 6 }}>ХОДОВ НА КОМАНДУ</div>
          <div className="seg">
            {[[8, 'Коротко · 8'], [9, 'Норм · 9'], [12, 'Долго · 12']].map(([n, l]) => (
              <button key={n} type="button" aria-pressed={c.deck.turnsPerTeam === n && !c.deck.exactSize} onClick={() => upd((x) => { x.deck.turnsPerTeam = n as number; x.deck.exactSize = 0; })}>{l}</button>
            ))}
          </div>
          <label className="field">Или точное число карточек<input className="input" inputMode="numeric" value={c.deck.exactSize || ''} placeholder="авто" onChange={(e) => upd((x) => { x.deck.exactSize = Math.min(300, Number(e.target.value.replace(/\D/g, '')) || 0); })} /></label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Sec title="Состав колоды">
            <Slider label="Песни / События" value={Math.round(c.deck.songShare * 100)} min={30} max={90} suffix={` / ${100 - Math.round(c.deck.songShare * 100)}`} onChange={(v) => upd((x) => { x.deck.songShare = v / 100; })} />
            <Slider label="Особые карточки ★" value={Math.round(c.deck.specialShare * 100)} min={0} max={30} onChange={(v) => upd((x) => { x.deck.specialShare = v / 100; })} />
            <div className="head" style={{ fontSize: 19, marginTop: 4 }}>События по темам</div>
            {THEMES.filter((t) => t.k !== 'video' || hasVideos).map((t) => (
              <Slider key={t.k} label={t.name} value={Math.round(c.deck.themeShare[t.k] * 100)} min={0} max={100} onChange={(v) => upd((x) => { x.deck.themeShare[t.k] = v / 100; })} />
            ))}
          </Sec>
          <Sec title="Зарубежные песни">
            <Toggle on={c.deck.foreignEnabled} onChange={(v) => upd((x) => { x.deck.foreignEnabled = v; })} label="Зарубежные песни в колоде" />
            {c.deck.foreignEnabled && (
              <div className="seg">
                {c.deck.foreignShareOptions.map((o) => <button key={o} type="button" aria-pressed={Math.abs(c.deck.foreignShare - o) < 0.001} onClick={() => upd((x) => { x.deck.foreignShare = o; })}>{Math.round(o * 100)}%</button>)}
              </div>
            )}
          </Sec>
          <Sec title="Песни: фильтры">
            <div style={{ fontSize: 15, color: '#B8BBE0' }}>Что может попасть в колоду (не квоты). Пусто — все десятилетия.</div>
            <div className="seg">
              {DECADES.map((d) => {
                const on = c.deck.decades.includes(d);
                return <button key={d} type="button" aria-pressed={on} style={{ flex: '0 0 auto', minWidth: 70 }} onClick={() => upd((x) => { x.deck.decades = on ? x.deck.decades.filter((y) => y !== d) : [...x.deck.decades, d]; })}>{String(d).slice(2)}-е</button>;
              })}
            </div>
            <div className="seg">
              {[1, 2].map((t) => {
                const on = c.deck.tiers.includes(t);
                return <button key={t} type="button" aria-pressed={on} onClick={() => upd((x) => { x.deck.tiers = on ? x.deck.tiers.filter((y) => y !== t) : [...x.deck.tiers, t]; })}>Эшелон {t}</button>;
              })}
            </div>
          </Sec>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Sec title="Особые карточки в стопке">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(1, minmax(0,1fr))', gap: 6 }}>
              {(Object.keys(SPECIALS) as SpecialKind[]).map((k) => {
                const n = c.special.copies[k] ?? 0;
                return (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ flex: 1, fontSize: 17, color: n ? '#FFD23F' : '#7D80A8', textDecoration: n ? undefined : 'line-through' }}>{SPECIALS[k].name}</span>
                    <button type="button" className="btn xs ghost" onClick={() => upd((x) => { x.special.copies[k] = Math.max(0, n - 1); })}>−</button>
                    <b className="digit" style={{ width: 30, textAlign: 'center', fontSize: 15 }}>{n}</b>
                    <button type="button" className="btn xs ghost" onClick={() => upd((x) => { x.special.copies[k] = Math.min(9, n + 1); })}>+</button>
                  </div>
                );
              })}
            </div>
          </Sec>
          <Sec title="Модификаторы">
            <div className="seg">
              {(['rare', 'medium', 'often'] as const).map((f, i) => <button key={f} type="button" aria-pressed={c.modifier.frequency === f} onClick={() => upd((x) => { x.modifier.frequency = f; })}>{['Редко', 'Средне', 'Часто'][i]}</button>)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {(Object.keys(MODIFIER_NAMES) as ModifierKind[]).map((m) => <Toggle key={m} on={c.modifier.enabled[m]} onChange={(v) => upd((x) => { x.modifier.enabled[m] = v; })} label={MODIFIER_NAMES[m]} />)}
            </div>
          </Sec>
          <Sec title="Финал">
            <div style={{ fontSize: 17, color: '#C9CCE0' }}>Финальный круг ×{c.final.roundMultiplier}: по одной карточке на команду</div>
            <Toggle on={c.final.lastBet} onChange={(v) => upd((x) => { x.final.lastBet = v; })} label="Последняя ставка" />
          </Sec>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Sec title="Комментатор и ведущий">
            <div className="seg">
              {(['classic', 'adult', 'off'] as const).map((m, i) => (
                <button key={m} type="button" aria-pressed={c.commentator.mode === m} onClick={() => { if (m === 'adult' && !ageOk()) return; if (m === 'adult') g.dispatch({ type: 'CONFIRM_AGE', by: 'host' }); upd((x) => { x.commentator.mode = m; if (m !== 'adult') x.commentator.profanity = false; }); }}>{['Классический', '18+', 'Выключен'][i]}</button>
              ))}
            </div>
            {c.commentator.mode === 'adult' && <Toggle on={c.commentator.profanity} onChange={(v) => upd((x) => { x.commentator.profanity = v; })} label="С матом" />}
            <Toggle on={c.host.enabled} onChange={(v) => upd((x) => { x.host.enabled = v; })} label="Пиксельный ведущий на столе" />
          </Sec>
          <Sec title="Песни: воспроизведение">
            <div className="seg">
              <button type="button" aria-pressed={c.music.mode === 'in_game'} onClick={() => upd((x) => { x.music.mode = 'in_game'; })}>В игре (Spotify)</button>
              <button type="button" aria-pressed={c.music.mode === 'qr'} onClick={() => upd((x) => { x.music.mode = 'qr'; })}>По QR</button>
            </div>
            {c.music.mode === 'in_game' && <Toggle on={c.music.inGameTrackOnly} onChange={(v) => upd((x) => { x.music.inGameTrackOnly = v; })} label="Брать только песни с прямой ссылкой на трек" />}
            <div style={{ fontWeight: 700, marginTop: 6 }}>Фон, пока команды думают и отвечают вслух</div>
            <div className="seg">
              {(['spotify', '8bit', 'off'] as const).map((m, i) => <button key={m} type="button" aria-pressed={(c.music.bg ?? 'off') === m} onClick={() => upd((x) => { x.music.bg = m; })}>{['Плейлист Spotify', '8-бит', 'Выкл'][i]}</button>)}
            </div>
            {c.music.bg === 'spotify' && (<>
              <input className="input" placeholder="Ссылка на плейлист Spotify (пусто — подберём сами)" value={c.music.bgPlaylist} onChange={(e) => { const v = e.target.value; upd((x) => { x.music.bgPlaylist = v.trim(); }); }} />
              <Slider label="Громкость фона, % от песни" value={Math.round(c.music.bgVolume * 100)} min={10} max={100} step={5} onChange={(v) => upd((x) => { x.music.bgVolume = v / 100; })} />
              <div style={{ fontSize: 14, color: '#7D80A8' }}>Играет в Spotify, когда песня на столе не звучит: карточка-событие, пауза, особая карточка. Без Spotify — 8-бит.</div>
            </>)}
          </Sec>
          <Sec title="Звук">
            <Slider label="Музыка" value={Math.round(c.audio.music * 100)} min={0} max={100} onChange={(v) => upd((x) => { x.audio.music = v / 100; })} />
            <Slider label="Эффекты" value={Math.round(c.audio.sfx * 100)} min={0} max={100} onChange={(v) => upd((x) => { x.audio.sfx = v / 100; })} />
            <Slider label="Голос" value={Math.round(c.audio.voice * 100)} min={0} max={100} onChange={(v) => upd((x) => { x.audio.voice = v / 100; })} />
            <Slider label="Музыка песни" value={Math.round(c.audio.song * 100)} min={0} max={100} onChange={(v) => upd((x) => { x.audio.song = v / 100; })} />
          </Sec>
          <Sec title="Таймеры">
            <div style={{ fontSize: 16 }}>«Песня или событие» — время на ответ</div>
            <div className="seg">
              {[0, 60, 90, 120].map((t) => <button key={t} type="button" aria-pressed={c.songOrEvent.answerSeconds === t} onClick={() => upd((x) => { x.songOrEvent.answerSeconds = t; })}>{t ? `${t} с` : 'выкл'}</button>)}
            </div>
          </Sec>
        </div>
      </div>
      {warnings.map((w) => <div key={w} style={{ color: '#FFD23F', fontSize: 18 }}>Внимание: {w}</div>)}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 16, paddingBottom: 10 }}>
        <button type="button" className="btn ghost" onClick={onClose}>Отмена</button>
        <button type="button" className="btn" onClick={saveAll}>СОХРАНИТЬ И В ЛОББИ</button>
      </div>
    </div>
  );
}
