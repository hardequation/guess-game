import type { Scene } from './types';
import { bgStudio, bind, C, desk, head, p, sleeves, torso } from '../parts';
// рука-лицо (challenge_lost, blitz_fail)
export const challenge_lost: Scene = {
  name: 'Вызов проигран / Блиц провален', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves();
    const k = Math.min(t / 0.5, 1); p(49, 41, 5, 12, C.sk); p(43, 50, 8, 3, C.sk);
    head({ dy: 1, eyes: 'shut', mouth: 'flat', brow: -1 });
    const n = Math.round(k * 6);
    for (let i = 0; i <= n; i++) { p(12 + i * 2, 40 - i * 3, 6, 6, C.sk); p(12 + i * 2, 45 - i * 3, 6, 1, C.sk2); }
    if (k >= 1) { p(24, 12, 13, 7, '#d9a07c'); p(24, 12, 13, 1, C.sk2); p(24, 18, 13, 1, C.sk2); p(36, 12, 1, 7, C.sk2); for (let i = 1; i < 4; i++) p(24 + i * 3, 13, 1, 5, C.sk2); p(22, 16, 3, 6, '#d9a07c'); }
    desk();
  },
};
