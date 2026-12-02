import { useEffect, useState } from 'react';

/** Ввод точного года кнопками (телефон, ТВ). min/max — пределы выбранного слота. */
export function YearPad({ value, onChange, min, max, compact = false }: {
  value: number | null; onChange: (v: number | null) => void; min: number; max: number; compact?: boolean;
}) {
  const [txt, setTxt] = useState(value ? String(value) : '');
  useEffect(() => { setTxt(value ? String(value) : ''); }, [value]);
  const push = (d: string) => {
    const t = (txt + d).slice(0, 4);
    setTxt(t);
    onChange(t.length === 4 ? Number(t) : null);
  };
  const back = () => { const t = txt.slice(0, -1); setTxt(t); onChange(null); };
  const full = txt.length === 4 ? Number(txt) : null;
  const bad = full !== null && (full < min || full > max);
  return (
    <div className={`yearpad${compact ? ' compact' : ''}`}>
      <div className={`disp${bad ? ' bad' : ''}`} aria-live="polite">{txt.padEnd(4, '·')}</div>
      <div className="hint">{bad ? `Год должен быть от ${min} до ${max}` : `от ${min} до ${max}`}</div>
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" onClick={() => push(d)}>{d}</button>)}
        <button type="button" onClick={back} aria-label="Стереть">←</button>
        <button type="button" onClick={() => push('0')}>0</button>
        <button type="button" onClick={() => { setTxt(''); onChange(null); }} aria-label="Очистить">C</button>
      </div>
    </div>
  );
}

export function validYear(v: number | null, min: number, max: number): v is number {
  return v !== null && Number.isInteger(v) && v >= min && v <= max;
}
