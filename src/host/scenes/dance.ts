// Пока играет песня — ведущий слегка пританцовывает (ИЗМ-22).
import type { Scene } from './types';
import { bgStudio, bind, blink, C, desk, head, p, sleeves, torso } from '../parts';
export const dance: Scene = {
  name: 'Пританцовывает', duration: Infinity,
  draw(ctx, t) {
    bind(ctx); bgStudio(t * 2);
    const b = ((t * 4) | 0) % 2;
    torso(); sleeves();
    p(10, 41 - b * 3, 5, 12, C.sk); p(49, 41 - (1 - b) * 3, 5, 12, C.sk); p(13, 50 - b * 3, 8, 3, C.sk); p(43, 50 - (1 - b) * 3, 8, 3, C.sk);
    head({ dy: b, eyes: blink(t, 0.4) ? 'shut' : 'half', mouth: 'smirk', look: b ? 1 : -1 });
    desk();
  },
};
