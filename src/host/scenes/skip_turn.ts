import type { Scene } from './types';
import { armsDesk, bgStudio, bind, C, desk, head, p, sleeves, tea, torso } from '../parts';
// чай в подстаканнике, брови вверх, отпивает
export const skip_turn: Scene = {
  name: 'Пропуск хода', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgStudio(t); torso(); sleeves(); armsDesk();
    const sip = t > 1.2 && t < 2.2, X = sip ? 26 : 46, Y = sip ? 19 : 28;
    p(49, 41, 5, 12, C.sk); p(sip ? 36 : 48, sip ? 33 : 38, 6, 6, C.sk);
    head({ eyes: sip ? 'shut' : 'wide', brow: sip ? 0 : 2, mouth: sip ? 'o' : 'flat' });
    tea(X, Y); p(sip ? 33 : 52, sip ? 27 : 36, 4, 5, C.sk); desk();
  },
};
