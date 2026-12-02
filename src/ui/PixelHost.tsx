import { useEffect, useRef } from 'react';
import type { Situation } from '../engine/types';
import { sceneFor, type Scene } from '../host/scenes';
import { idle } from '../host/scenes/idle';
import { dance } from '../host/scenes/dance';

/**
 * Пиксельный ведущий 64×64 (ИЗМ-20). Сценка ≈3 с по ключу ситуации, потом покой: моргает, говорит, пока звучит реплика.
 * При prefers-reduced-motion — статичный кадр.
 */
export function PixelHost({ cue, talking, dancing, size = 260 }: { cue: { key: Situation; seq: number } | null; talking: boolean; dancing?: boolean; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<{ s: Scene; t0: number } | null>(null);
  const flags = useRef({ talking, dancing });
  flags.current = { talking, dancing: !!dancing };

  useEffect(() => {
    if (!cue) return;
    const s = sceneFor(cue.key);
    scene.current = s ? { s, t0: performance.now() } : null;
  }, [cue?.seq]);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const T = reduce ? 2.5 : (now - t0) / 1000;
      ctx.clearRect(0, 0, 64, 64);
      const cur = scene.current;
      if (cur) {
        const t = (now - cur.t0) / 1000;
        if (t < cur.s.duration) cur.s.draw(ctx, reduce ? Math.min(2.5, cur.s.duration - 0.1) : t);
        else scene.current = null;
      }
      if (!scene.current) {
        if (flags.current.dancing && !flags.current.talking) dance.draw(ctx, T);
        else idle(flags.current.talking).draw(ctx, T);
      }
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // при reduced-motion перерисовываем раз в секунду, чтобы учесть новую сценку
    const iv = reduce ? setInterval(() => frame(performance.now()), 1000) : 0;
    return () => { cancelAnimationFrame(raf); clearInterval(iv as any); };
  }, []);

  return <canvas ref={ref} width={64} height={64} aria-label="Пиксельный ведущий" style={{ width: size, height: size, imageRendering: 'pixelated', borderRadius: 14, background: '#000', display: 'block' }} />;
}
