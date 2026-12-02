import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';

export function useNow(fn: () => number = Date.now, ms = 200) {
  const [n, setN] = useState(fn());
  useEffect(() => { const t = setInterval(() => setN(fn()), ms); return () => clearInterval(t); }, [fn, ms]);
  return n;
}

export function secondsLeft(deadline: number | null | undefined, now: number) {
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}

export function Countdown({ deadline, now, size = 64, tick = false, color = '#FFD23F' }: {
  deadline: number | null | undefined; now: () => number; size?: number; tick?: boolean; color?: string;
}) {
  const n = useNow(now);
  const s = secondsLeft(deadline, n);
  const last = useRef(s);
  useEffect(() => {
    if (tick && s !== last.current && s > 0) sfx.tick(s <= 10);
    last.current = s;
  }, [s, tick]);
  if (!deadline) return null;
  const mm = Math.floor(s / 60), ss = s % 60;
  return <span className="digit" style={{ fontSize: size, color: s <= 5 ? '#FF2E4D' : color }}>{mm}:{String(ss).padStart(2, '0')}</span>;
}
