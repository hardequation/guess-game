import type { Scene } from './types';
import { beer, bgStudio, bind, C, desk, head, p, sleeves, torso } from '../parts';
// два бокала пива на столе, руки в стороны, взгляд вбок
export const miss: Scene = {
  name: 'Ошибка', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves();
    const k = Math.min(t / 0.4, 1), up = (k * 6) | 0;
    p(8, 40 - up, 6, 8, C.sk); p(50, 40 - up, 6, 8, C.sk); p(2, 36 - up, 8, 5, C.sk); p(54, 36 - up, 8, 5, C.sk);
    for (let i = 0; i < 4; i++) { p(2 + i * 2, 33 - up, 1, 3, C.sk); p(55 + i * 2, 33 - up, 1, 3, C.sk); }
    head({ dy: t > 0.6 ? 1 : 0, eyes: 'half', look: t > 0.5 ? -1 : 0, browR: t > 0.8 ? 1 : 0, mouth: 'flat' });
    desk(); beer(12, 42); beer(46, 42);
  },
};
