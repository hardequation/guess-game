// Ввод ответа на ТВ в режиме «одно устройство»: лента со слотами + точный год + бонусы.
import { useEffect, useState } from 'react';
import type { Answer, Card } from '../../engine/types';
import { slotLabel, slotYearRange } from '../../engine/timeline';
import { TimelineChips } from '../../ui/Timeline';
import { validYear, YearPad } from '../../ui/YearPad';

export function TvAnswer({ timeline, color, isSong, yearMin, yearMax, onSubmit, requireYear = true, submitLabel = 'ОТВЕТИТЬ' }: {
  timeline: Card[]; color: string; isSong: boolean; yearMin: number; yearMax: number; onSubmit: (a: Answer) => void; requireYear?: boolean; submitLabel?: string;
}) {
  const [slot, setSlot] = useState<number | null>(timeline.length ? null : 0);
  const [year, setYear] = useState<number | null>(null);
  const [artist, setArtist] = useState('');
  const [title, setTitle] = useState('');
  useEffect(() => setYear(null), [slot]);
  const [lo, hi] = slot === null ? [yearMin, yearMax] : slotYearRange(timeline, slot, yearMin, yearMax);
  const ok = slot !== null && (!requireYear || validYear(year, lo, hi));
  return (
    <div className="panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <b style={{ fontSize: 19, color: '#B8BBE0', flex: 'none' }}>1. Место:</b>
        <TimelineChips timeline={timeline} color={color} size={16} pick={slot} onPick={setSlot} />
        {slot !== null && <span style={{ fontSize: 19, color: '#FFD23F', flex: 'none' }}>{slotLabel(timeline, slot)}</span>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: requireYear ? '330px 1fr' : '1fr', gap: 18, opacity: slot === null ? 0.45 : 1, pointerEvents: slot === null ? 'none' : undefined }}>
        {requireYear && <div><b style={{ fontSize: 17, color: '#B8BBE0' }}>2. Точный год · +10</b><YearPad value={year} onChange={setYear} min={lo} max={hi} compact /></div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'flex-end' }}>
          {isSong && (
            <>
              <label className="field" style={{ fontSize: 16 }}>Исполнитель · +5<input className="input" value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Кто поёт?" /></label>
              <label className="field" style={{ fontSize: 16 }}>Название · +5<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Как называется?" /></label>
            </>
          )}
          <button type="button" className="btn" disabled={!ok} onClick={() => ok && onSubmit({ slot: slot!, year: requireYear ? year : null, artist: artist.trim() || undefined, title: title.trim() || undefined })}>{submitLabel}</button>
        </div>
      </div>
    </div>
  );
}
