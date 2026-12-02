import type { Scene } from './types';
import { armsDesk, bgStudio, bind, blink, C, desk, head, p, sleeves, talk, torso } from '../parts';
// машет рукой, говорит
export const game_start: Scene = {
  name: 'Начало игры', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves();
    const wave = t < 1.6;
    if (wave) {
      p(10, 41, 5, 4, C.sk); const a = ((t * 6) | 0) % 2;
      p(4 + a, 24, 6, 14, C.sk); p(4 + a, 22, 6, 3, C.sk); p(5 + a, 18, 1, 4, C.sk); p(7 + a, 17, 1, 5, C.sk); p(9 + a, 18, 1, 4, C.sk);
      p(48, 41, 6, 12, C.sk); p(43, 50, 8, 3, C.sk);
    } else armsDesk();
    head({ eyes: blink(t, 0) ? 'shut' : 'half', mouth: t > 0.3 && t < 2.6 ? talk(t) : 'flat', look: t > 2.6 ? 1 : 0 });
    desk();
  },
};
