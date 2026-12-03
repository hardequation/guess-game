// Поиск прямых ссылок Spotify для песен, у которых в таблице только ссылка на поиск (ИЗМ-19).
// Работает через вход ведущего в Spotify, ключи не нужны. Найденное хранится в браузере ТВ
// и сразу подставляется в контент; список можно скачать и перенести в таблицу.
import type { Song } from '../engine/types';
import { isTrackUrl } from '../engine/deck';
import { spotifyFindTrack } from './spotify';

const KEY = 'tm.spotify.found';
/** id песни → id трека ('' — искали, не нашли) */
export type Found = Record<string, string>;

export function loadFound(): Found {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch { return {}; }
}
function saveFound(f: Found) { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* */ } }

export const trackUrl = (id: string) => `https://open.spotify.com/track/${id}`;

/** Подставить найденные треки в песни без прямой ссылки. Возвращает, сколько подставлено. */
export function applyFound(songs: Song[], f: Found = loadFound()): number {
  let n = 0;
  for (const s of songs) if (!isTrackUrl(s.spotifyUrl) && f[s.id]) { s.spotifyUrl = trackUrl(f[s.id]); n++; }
  return n;
}

export const missing = (songs: Song[]) => songs.filter((s) => !isTrackUrl(s.spotifyUrl));

export async function findMissing(songs: Song[], onProgress: (done: number, total: number, found: number) => void, retryNotFound = false) {
  const f = loadFound();
  const todo = missing(songs).filter((s) => retryNotFound || !(s.id in f));
  let found = 0;
  for (let i = 0; i < todo.length; i++) {
    const s = todo[i];
    const id = await spotifyFindTrack(s.title, s.artist);
    if (id === 'limit') break;
    f[s.id] = id ?? '';
    if (id) found++;
    if (i % 5 === 4 || i === todo.length - 1) saveFound(f);
    onProgress(i + 1, todo.length, found);
    await new Promise((ok) => setTimeout(ok, 120));
  }
  saveFound(f);
  applyFound(songs, f);
  return f;
}

/** CSV для таблицы: id, лист, строка, исполнитель, название, найденная ссылка. */
export function foundCsv(songs: Song[], f: Found = loadFound()): string {
  const q = (x: string) => `"${String(x).replace(/"/g, '""')}"`;
  const rows = songs.filter((s) => s.id in f).map((s) => [s.id, s.artist, s.title, f[s.id] ? trackUrl(f[s.id]) : 'не найдено'].map(q).join(','));
  return ['id,artist,title,spotify', ...rows].join('\n');
}
