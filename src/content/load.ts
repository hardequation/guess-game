// Загрузка JSON колоды из public/content и простая валидация.
import type { Content } from '../engine/types';

const base = import.meta.env.BASE_URL || './';

async function get<T>(name: string, fallback: T): Promise<T> {
  try {
    const r = await fetch(`${base}content/${name}`, { cache: 'no-cache' });
    if (!r.ok) return fallback;
    return (await r.json()) as T;
  } catch {
    return fallback;
  }
}

let cache: Promise<Content> | null = null;

export function loadContent(): Promise<Content> {
  cache ??= (async () => {
    const [songs, events, videos, blitz, beforeAfter, inter] = await Promise.all([
      get('songs.json', []), get('events.json', []), get('videos.json', []), get('blitz.json', []),
      get('before-after.json', []), get<{ items?: any[] }>('interstitials.json', { items: [] }),
    ]);
    const content: Content = { songs, events, videos, blitz, beforeAfter, interstitials: inter.items ?? [] };
    const problems = validateContent(content);
    if (problems.length) console.warn('[content]', problems.slice(0, 20));
    return content;
  })();
  return cache;
}

export function validateContent(c: Content): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const x of [...c.songs, ...c.events, ...c.videos]) {
    if (ids.has(x.id)) out.push(`Дубликат id ${x.id}`);
    ids.add(x.id);
    if (!x.year || x.year < 1900 && x.kind !== 'song') out.push(`${x.id}: год ${x.year}`);
  }
  for (const s of c.songs) if (!s.spotifyUrl) out.push(`${s.id}: пустая ссылка Spotify`);
  return out;
}
