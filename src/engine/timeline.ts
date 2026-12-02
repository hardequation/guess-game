import type { Card } from './types';

/** Слот i — между timeline[i-1] и timeline[i]. Слотов N+1. Верен, если L ≤ year ≤ R. */
export function slotBounds(timeline: { year: number }[], slot: number): [number, number] {
  const L = slot > 0 ? timeline[slot - 1]?.year ?? -Infinity : -Infinity;
  const R = slot < timeline.length ? timeline[slot]?.year ?? Infinity : Infinity;
  return [L, R];
}

export function isSlotCorrect(timeline: { year: number }[], slot: number, year: number): boolean {
  if (slot < 0 || slot > timeline.length) return false;
  const [L, R] = slotBounds(timeline, slot);
  return L <= year && year <= R;
}

/** Допустимый диапазон ввода года для слота (UI не даёт ввести год вне слота). */
export function slotYearRange(timeline: { year: number }[], slot: number, min: number, max: number): [number, number] {
  const [L, R] = slotBounds(timeline, slot);
  return [Number.isFinite(L) ? Math.max(L, min) : min, Number.isFinite(R) ? Math.min(R, max) : max];
}

export function yearInSlot(timeline: { year: number }[], slot: number, year: number): boolean {
  return isSlotCorrect(timeline, slot, year);
}

export function insertSorted(timeline: Card[], card: Card): Card[] {
  const t = timeline.slice();
  let i = 0;
  while (i < t.length && t[i].year <= card.year) i++;
  t.splice(i, 0, card);
  return t;
}

export function slotLabel(timeline: { year: number }[], slot: number): string {
  const [L, R] = slotBounds(timeline, slot);
  if (!timeline.length) return 'Первая карточка';
  if (!Number.isFinite(L)) return `Раньше ${R}`;
  if (!Number.isFinite(R)) return `Позже ${L}`;
  return `Между ${L} и ${R}`;
}

export function cardText(c: Partial<Card> | null | undefined): string {
  if (!c) return '';
  if (c.kind === 'song') return `${(c as any).artist ?? ''} — «${(c as any).title ?? ''}»`;
  if (c.kind === 'event') return (c as any).text ?? '';
  if (c.kind === 'video') return (c as any).caption ?? '';
  return '';
}
