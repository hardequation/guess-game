import type { Card } from '../engine/types';

/** Лента годов-плашек команды. В режиме выбора между плашками — кнопки-слоты. */
export function TimelineChips({ timeline, color, size = 14, pick, onPick, highlight }: {
  timeline: { year: number; id?: string }[]; color: string; size?: number;
  pick?: number | null; onPick?: (slot: number) => void; highlight?: string | null;
}) {
  const chip = (c: { year: number; id?: string }, i: number) => (
    <div key={c.id ?? i} className="chip" style={{ background: color, fontSize: size, boxShadow: highlight && c.id === highlight ? `0 0 16px ${color}` : undefined }}>{c.year}</div>
  );
  if (!onPick) return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{timeline.map(chip)}</div>;
  const slotBtn = (i: number) => (
    <button key={`s${i}`} type="button" onClick={() => onPick(i)} aria-pressed={pick === i} aria-label={`Место ${i + 1}`}
      style={{
        minWidth: 46, height: size * 3, borderRadius: 10, border: `3px dashed ${pick === i ? '#FFD23F' : '#4b4f88'}`,
        background: pick === i ? '#FFD23F' : 'transparent', color: '#0A0A26', fontWeight: 800, fontSize: size,
      }}>{pick === i ? '▼' : '+'}</button>
  );
  const out = [];
  for (let i = 0; i <= timeline.length; i++) { out.push(slotBtn(i)); if (i < timeline.length) out.push(chip(timeline[i], i)); }
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{out}</div>;
}

export function cardTitle(c: Partial<Card> | null | undefined): string {
  if (!c) return '';
  if (c.kind === 'song') return (c as any).title ?? '';
  if (c.kind === 'event') return (c as any).text ?? '';
  return (c as any).caption ?? '';
}
