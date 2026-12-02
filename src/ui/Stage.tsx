import { useEffect, useState, type ReactNode } from 'react';

/** Экран 16:9 1920×1080, масштабируется под окно — всё читается с дивана в 3–4 м. */
export function Stage({ children }: { children: ReactNode }) {
  const [k, setK] = useState(1);
  useEffect(() => {
    const fit = () => setK(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return (
    <div className="stage-wrap">
      <div className="stage" style={{ transform: `scale(${k})` }}>{children}</div>
    </div>
  );
}
