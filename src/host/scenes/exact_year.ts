import type { Scene } from './types';
import { armsDesk, bgCarpet, bind, head, p, sleeves, torso } from '../parts';
// тюбетейка на фоне ковра, мудрый кивок, в конце приподнимает бровь
export const exact_year: Scene = {
  name: 'Точный год', duration: 3.4,
  draw(ctx, t) {
    bind(ctx); bgCarpet(); torso(); sleeves(); armsDesk();
    const nod = ((t * 1.2) | 0) % 2 && t < 2.4 ? 1 : 0;
    head({ dy: nod, hat: 'tub', eyes: t < 1.2 ? 'shut' : 'half', browR: t > 2.4 ? 1 : 0, mouth: t > 2.4 ? 'smirk' : 'flat' });
    p(0, 53, 64, 11, '#4a1215'); for (let i = 0; i < 64; i += 4) p(i, 54, 2, 1, '#d9b45a'); p(0, 53, 64, 1, '#d9b45a');
  },
};
