import type { Scene } from './types';
import { armsDesk, bgStudio, bind, desk, head, helmet, sleeves, torso } from '../parts';
// сверху падает шлем гладиатора с красным гребнем
export const modifier: Scene = {
  name: 'Модификатор', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves(); armsDesk();
    const k = Math.min(t / 0.55, 1), dy = -44 * (1 - k * k);
    const shake = t > 0.55 && t < 0.9 ? (((t * 30) | 0) % 2 ? 1 : -1) : 0;
    head({ dy: 0, eyes: t < 0.5 ? 'wide' : 'half', brow: t < 0.5 ? 1 : 0, look: t > 1.6 ? (((t * 1.5) | 0) % 2 ? 1 : -1) : 0 });
    helmet(dy + shake); desk();
  },
};
