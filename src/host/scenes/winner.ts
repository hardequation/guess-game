import type { Scene } from './types';
import { beer, bgStudio, bind, C, confetti, desk, head, p, sleeves, torso } from '../parts';
// конфетти, оба бокала вверх, смеётся
export const winner: Scene = {
  name: 'Победитель', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves();
    const up = ((t * 3) | 0) % 2;
    p(8, 26, 6, 14, C.sk); p(50, 26, 6, 14, C.sk); beer(5, 14 + up); beer(53, 14 + (1 - up)); p(4, 24, 8, 4, C.sk); p(52, 24, 8, 4, C.sk);
    head({ eyes: 'wide', brow: 1, mouth: 'open' }); desk(); confetti(t);
  },
};
