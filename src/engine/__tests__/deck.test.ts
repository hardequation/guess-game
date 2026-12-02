import { describe, expect, it } from 'vitest';
import { DEFAULTS, cloneConfig } from '../../config/defaults';
import { buildDeck, planDeck } from '../deck';
import { realContent } from './helpers';

const content = realContent();

describe('сборка колоды', () => {
  it('пример ТЗ: 5 команд × 9 = 45 → 23 песни, 15 событий, 7 ★', () => {
    const p = planDeck(cloneConfig(DEFAULTS), 5, false);
    expect(p).toMatchObject({ total: 45, songs: 23, events: 15, markers: 7 });
    expect(p.themes.video).toBe(0);
  });
  it('финальный круг без маркеров, доля зарубежных, без мата без 18+', () => {
    for (let seed = 1; seed < 40; seed++) {
      const cfg = cloneConfig(DEFAULTS);
      const h = { rng: seed };
      const d = buildDeck(h, content, { config: cfg, teams: 5, adult: false, exclude: new Set(), history: new Set() });
      expect(d.deck).toHaveLength(45);
      expect(d.deck.slice(-5).some((c) => c.kind === 'marker')).toBe(false);
      const songs = d.deck.filter((c) => c.kind === 'song') as any[];
      expect(songs).toHaveLength(23);
      expect(songs.filter((s) => s.lang === 'foreign')).toHaveLength(Math.round(23 * 0.25));
      expect(songs.some((s) => s.explicit)).toBe(false);
      expect(songs.every((s) => /track\//.test(s.spotifyUrl))).toBe(true);
      expect(new Set(d.deck.map((c) => c.id)).size).toBe(45);
    }
  });
  it('[ИЗМ-13] зарубежные выключены — все песни русские', () => {
    const cfg = cloneConfig(DEFAULTS);
    cfg.deck.foreignEnabled = false;
    const d = buildDeck({ rng: 7 }, content, { config: cfg, teams: 4, adult: false, exclude: new Set(), history: new Set() });
    expect(d.deck.filter((c: any) => c.kind === 'song' && c.lang === 'foreign')).toHaveLength(0);
  });
  it('доля 50% и режим QR (ссылки на поиск тоже берутся)', () => {
    const cfg = cloneConfig(DEFAULTS);
    cfg.deck.foreignShare = 0.5;
    cfg.music.mode = 'qr';
    const d = buildDeck({ rng: 3 }, content, { config: cfg, teams: 8, adult: true, exclude: new Set(), history: new Set() });
    const songs = d.deck.filter((c: any) => c.kind === 'song') as any[];
    expect(songs.filter((s) => s.lang === 'foreign').length).toBe(Math.round(songs.length * 0.5));
  });
  it('сыгранные в прошлых партиях не выпадают, пока банк не пройден', () => {
    const cfg = cloneConfig(DEFAULTS);
    const first = buildDeck({ rng: 1 }, content, { config: cfg, teams: 5, adult: false, exclude: new Set(), history: new Set() });
    const hist = new Set(first.deck.map((c) => c.id));
    const second = buildDeck({ rng: 1 }, content, { config: cfg, teams: 5, adult: false, exclude: new Set(), history: hist });
    expect(second.deck.filter((c) => c.kind !== 'marker' && hist.has(c.id))).toHaveLength(0);
  });
});
