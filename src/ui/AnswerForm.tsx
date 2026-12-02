import { useEffect, useState } from 'react';
import type { Answer, Card } from '../engine/types';
import { slotLabel, slotYearRange } from '../engine/timeline';
import { validYear, YearPad } from './YearPad';

/**
 * [ИЗМ-01, ИЗМ-03] Ответ: слот + обязательный точный год внутри слота; для песни — исполнитель и название по желанию.
 */
export function AnswerForm({ timeline, isSong, yearMin, yearMax, onSubmit, requireYear = true, textFields = true, submitLabel = 'ОТВЕТИТЬ', tv = false }: {
  timeline: Card[]; isSong: boolean; yearMin: number; yearMax: number; onSubmit: (a: Answer) => void;
  requireYear?: boolean; textFields?: boolean; submitLabel?: string; tv?: boolean;
}) {
  const [slot, setSlot] = useState<number | null>(timeline.length === 0 ? 0 : null);
  const [year, setYear] = useState<number | null>(null);
  const [artist, setArtist] = useState('');
  const [title, setTitle] = useState('');
  useEffect(() => { setYear(null); }, [slot]);
  const [lo, hi] = slot === null ? [yearMin, yearMax] : slotYearRange(timeline, slot, yearMin, yearMax);
  const ok = slot !== null && (!requireYear || validYear(year, lo, hi));
  const fs = tv ? 22 : 17;
  return (
    <div style={{ display: 'flex', flexDirection: tv ? 'row' : 'column', gap: tv ? 24 : 14, alignItems: 'stretch' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <div className="muted" style={{ fontWeight: 600, fontSize: tv ? 20 : 14 }}>1. Куда ставим карточку?</div>
        {Array.from({ length: timeline.length + 1 }, (_, i) => (
          <button key={i} type="button" className="slot-btn" style={{ fontSize: fs, minHeight: tv ? 58 : 52 }} aria-pressed={slot === i} onClick={() => setSlot(i)}>
            {slotLabel(timeline, i)}
          </button>
        ))}
      </div>
      {requireYear && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: tv ? 1 : undefined, opacity: slot === null ? 0.4 : 1, pointerEvents: slot === null ? 'none' : undefined }}>
          <div className="muted" style={{ fontWeight: 600, fontSize: tv ? 20 : 14 }}>2. Точный год (обязательно) · +10</div>
          <YearPad compact={tv} value={year} onChange={setYear} min={lo} max={hi} />
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: tv ? 1 : undefined, justifyContent: 'flex-end' }}>
        {isSong && textFields && (
          <>
            <div className="muted" style={{ fontWeight: 600, fontSize: tv ? 20 : 14 }}>3. Бонусы (по желанию)</div>
            <label className="field">Исполнитель · +5<input className="input" value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Кто поёт?" autoComplete="off" /></label>
            <label className="field">Название песни · +5<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Как называется?" autoComplete="off" /></label>
          </>
        )}
        <button type="button" className="btn big" disabled={!ok} style={{ marginTop: 8 }}
          onClick={() => ok && onSubmit({ slot: slot!, year: requireYear ? year : null, artist: artist.trim() || undefined, title: title.trim() || undefined })}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

/** Только выбор слота (Последняя ставка, Двойная) */
export function SlotPick({ timeline, value, onChange, tv = false }: { timeline: Card[]; value: number | null; onChange: (i: number) => void; tv?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {Array.from({ length: timeline.length + 1 }, (_, i) => (
        <button key={i} type="button" className="slot-btn" style={{ fontSize: tv ? 22 : 17 }} aria-pressed={value === i} onClick={() => onChange(i)}>
          {slotLabel(timeline, i)}
        </button>
      ))}
    </div>
  );
}
