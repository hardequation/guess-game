import { useState } from 'react';

/** Выбор суммы ставки/вклада: −/+ и быстрые значения. */
export function Amount({ max, min = 0, step = 5, onSubmit, label, submit = 'ПОДТВЕРДИТЬ', initial = 0 }: {
  max: number; min?: number; step?: number; onSubmit: (v: number) => void; label: string; submit?: string; initial?: number;
}) {
  const [v, setV] = useState(Math.min(max, Math.max(min, initial)));
  const set = (x: number) => setV(Math.max(min, Math.min(max, Math.round(x))));
  const quick = [...new Set([min, Math.round(max / 4), Math.round(max / 2), max])].filter((x) => x >= min && x <= max);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="muted" style={{ fontWeight: 600 }}>{label} (от {min} до {max})</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn ghost sm" style={{ width: 70 }} onClick={() => set(v - step)}>−{step}</button>
        <div className="digit" style={{ flex: 1, textAlign: 'center', fontSize: 30, color: '#FFD23F' }}>{v}</div>
        <button type="button" className="btn ghost sm" style={{ width: 70 }} onClick={() => set(v + step)}>+{step}</button>
      </div>
      <input type="range" min={min} max={Math.max(min, max)} step={1} value={v} onChange={(e) => set(Number(e.target.value))} style={{ width: '100%', accentColor: '#FF3EA5', height: 28 }} />
      <div className="seg">{quick.map((q) => <button key={q} type="button" aria-pressed={v === q} onClick={() => set(q)}>{q}</button>)}</div>
      <button type="button" className="btn" onClick={() => onSubmit(v)}>{submit}</button>
    </div>
  );
}
