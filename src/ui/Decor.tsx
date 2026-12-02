import { BRAND } from '../config/brand';

const PAL = ['#FF3EA5', '#23E5DB', '#FFD23F', '#9B5CFF', '#FF8A3D'];

export function Beams() {
  return (<><div className="beam l" aria-hidden /><div className="beam r" aria-hidden /></>);
}

export function DanceFloor({ height = 84 }: { height?: number }) {
  return (
    <div className="floor" style={{ height }} aria-hidden>
      {Array.from({ length: 24 }, (_, i) => (
        <div key={i} style={{ background: PAL[(i * 3) % 5], animationDelay: `${((i * 0.37) % 1.6).toFixed(2)}s` }} />
      ))}
    </div>
  );
}

export function DiscoBall({ size = 84 }: { size?: number }) {
  return <div className="disco" style={{ width: size, height: size }} aria-hidden />;
}

export function Logo({ size = 40 }: { size?: number }) {
  return <div className="logo" style={{ fontSize: size }}>{BRAND.title}</div>;
}

export function Confetti({ n = 120 }: { n?: number }) {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{
          position: 'absolute', left: `${(i * 37) % 100}%`, top: -40 - ((i * 53) % 300), width: 10 + (i % 3) * 4, height: 16,
          background: PAL[i % 5], borderRadius: 2, animation: `fall ${3 + (i % 5)}s linear ${(i % 17) * 0.25}s infinite`,
        }} />
      ))}
    </div>
  );
}
