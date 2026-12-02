import { cloneConfig, DEFAULTS, type Config } from './defaults';

export type PresetId = 'less' | 'standard' | 'more' | 'custom';

export const PRESETS: { id: PresetId; name: string; desc: string; songShare: number | null }[] = [
  { id: 'less', name: 'Менее музыкальная', desc: 'Песни 50 / События 50', songShare: 0.5 },
  { id: 'standard', name: 'Стандартная', desc: 'Песни 60 / События 40', songShare: 0.6 },
  { id: 'more', name: 'Более музыкальная', desc: 'Песни 75 / События 25', songShare: 0.75 },
  { id: 'custom', name: 'Своя', desc: 'Всё настраиваете сами', songShare: null },
];

export function applyPreset(cfg: Config, id: PresetId): Config {
  const p = PRESETS.find((x) => x.id === id);
  if (!p || p.songShare === null) return cfg;
  const base = cloneConfig(DEFAULTS);
  // пресет меняет только состав колоды, остальное (режимы, звук, команды) оставляем
  const next = cloneConfig(cfg);
  next.deck.songShare = p.songShare;
  next.deck.specialShare = base.deck.specialShare;
  next.deck.themeShare = base.deck.themeShare;
  next.modifier.frequency = base.modifier.frequency;
  return next;
}
