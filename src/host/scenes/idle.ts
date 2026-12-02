// Покой: студия, моргает; пока звучит реплика — говорит (talking).
import { armsDesk, bgStudio, bind, blink, desk, head, sleeves, talk, torso } from '../parts';
export const idle = (talking: boolean) => ({
  name: 'Покой', duration: Infinity,
  draw(ctx: CanvasRenderingContext2D, t: number) {
    bind(ctx); bgStudio(t); torso(); sleeves(); armsDesk();
    head({ eyes: blink(t, 0) ? 'shut' : 'half', mouth: talking ? talk(t) : 'flat', look: ((t / 4) | 0) % 3 === 2 ? 1 : 0 });
    desk();
  },
});
