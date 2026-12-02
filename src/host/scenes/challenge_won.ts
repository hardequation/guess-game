import type { Scene } from './types';
import { bgStudio, bind, C, desk, dumbbell, head, p, rightArmDesk, sleeves, torso } from '../parts';
// тёмные очки, сгибает руку с гантелью (challenge_won, blitz_win)
export const challenge_won: Scene = {
  name: 'Вызов выигран / Блиц пройден', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves(); rightArmDesk();
    const up = ((t * 2.5) | 0) % 2;
    p(6, 34, 8, 6, C.sk); p(5, up ? 18 : 22, 6, up ? 16 : 12, C.sk); p(4, up ? 27 : 29, 3, up ? 6 : 4, C.sk2); p(4, up ? 24 : 27, 8, up ? 6 : 4, '#ecb995');
    dumbbell(-1, up ? 16 : 20); head({ glasses: 1, mouth: 'smirk', eyes: 'half' }); desk();
  },
};
