import type { Scene } from './types';
import { armsDesk, beer, bgPool, bind, C, head, p, sleeves, torso } from '../parts';
// у бассейна, очки съезжают на глаза, пиво в руке
export const lead_change: Scene = {
  name: 'Смена лидера', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgPool(); torso(); sleeves(); armsDesk();
    const k = Math.min(t / 0.9, 1), gy = -6 + ((k * 6) | 0);
    head({ glasses: 1, glY: gy, eyes: 'half', mouth: t > 1 ? 'smirk' : 'flat', look: 1 });
    p(48, 40, 6, 10, C.sk); beer(50, 30); p(48, 38, 8, 4, C.sk); p(0, 53, 64, 11, '#e6e2da'); p(0, 53, 64, 1, '#bdb7ab');
  },
};
