// Реестр особых карточек. Новая карточка: модуль в этой папке + строка здесь + копии в config.special.copies.
import type { SpecialKind } from '../types';
import type { SpecialModule } from './types';
import { blitz } from './blitz';
import { songOrEvent } from './songOrEvent';
import { gift } from './gift';
import { duel } from './duel';
import { stake } from './stake';
import { double } from './double';
import { auction } from './auction';
import { rewind } from './rewind';
import { union } from './union';

export const SPECIALS: Record<SpecialKind, SpecialModule> = {
  blitz, songOrEvent, gift, duel, stake, double, auction, rewind, union,
};

export function specialModule(kind: string): SpecialModule {
  return (SPECIALS as Record<string, SpecialModule>)[kind];
}

export type { SpecialModule };
