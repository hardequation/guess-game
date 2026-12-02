// Сидируемый генератор (mulberry32). Состояние генератора хранится в GameState.rng,
// поэтому партию можно воспроизвести по seed из журнала.
export type RngHolder = { rng: number };

export function next(h: RngHolder): number {
  let t = (h.rng = (h.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function int(h: RngHolder, n: number): number {
  return Math.floor(next(h) * n);
}

export function pick<T>(h: RngHolder, arr: T[]): T {
  return arr[int(h, arr.length)];
}

/** Фишер — Йетс, на месте */
export function shuffle<T>(h: RngHolder, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = int(h, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Случайная выборка k элементов без повторов */
export function sample<T>(h: RngHolder, arr: T[], k: number): T[] {
  return shuffle(h, arr.slice()).slice(0, Math.max(0, k));
}

export function weighted<K extends string>(h: RngHolder, weights: Partial<Record<K, number>>): K | null {
  const entries = Object.entries(weights).filter(([, w]) => (w as number) > 0) as [K, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (!total) return null;
  let r = next(h) * total;
  for (const [k, w] of entries) {
    if ((r -= w) < 0) return k;
  }
  return entries[entries.length - 1][0];
}

/** Случайный seed из crypto.getRandomValues (ИЗМ-12) */
export function cryptoSeed(): number {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] | 0;
}
