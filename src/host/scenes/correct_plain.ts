import type { Scene } from './types';
import { bgStudio, bind, blink, C, cone, desk, head, p, rightArmDesk, sleeves, torso } from '../parts';
// с каменным лицом лижет мороженое
export const correct_plain: Scene = {
  name: 'Место угадано', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves(); rightArmDesk();
    const lick = ((t * 1.4) | 0) % 2, cx = lick ? 20 : 17, cy = lick ? 18 : 21;
    p(10, 40, 5, 5, C.sk); p(12, 36, 6, 6, C.sk); p(cx + 1, cy + 11, 6, 5, C.sk); cone(cx, cy);
    head({ eyes: blink(t, 0.7) ? 'shut' : 'half', mouth: lick ? 'tongue' : 'flat' }); desk();
  },
};
