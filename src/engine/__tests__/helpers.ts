import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Content, Song, EventCard } from '../types';

const dir = resolve(__dirname, '../../../public/content');
const load = (f: string) => JSON.parse(readFileSync(resolve(dir, f), 'utf8'));

export function realContent(): Content {
  return {
    songs: load('songs.json'), events: load('events.json'), videos: load('videos.json'), blitz: load('blitz.json'),
    beforeAfter: load('before-after.json'), interstitials: load('interstitials.json').items ?? [],
  };
}

export const song = (year: number, extra: Partial<Song> = {}): Song => ({
  id: `s${year}${extra.title ?? ''}`, kind: 'song', title: 'Песня', artist: 'Артист', year, spotifyUrl: 'https://open.spotify.com/track/x',
  lang: 'ru', tier: 1, yearVerified: true, ...extra,
});
export const ev = (year: number): EventCard => ({ id: `e${year}`, kind: 'event', text: `Событие ${year}`, year, theme: 'pop', yearVerified: true });
