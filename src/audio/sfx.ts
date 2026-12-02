// 8-битные эффекты, синтезируются кодом (Web Audio API). Никаких чужих мелодий.
import { audio, vol } from './ctx';

type Note = { f: number; d: number; t?: OscillatorType; v?: number; slide?: number };

function play(notes: Note[], gap = 0) {
  const ac = audio();
  if (!ac || vol.muted || vol.sfx <= 0) return;
  let t = ac.currentTime + 0.01;
  for (const n of notes) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = n.t ?? 'square';
    o.frequency.setValueAtTime(n.f, t);
    if (n.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, n.slide), t + n.d);
    const v = (n.v ?? 0.18) * vol.sfx;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + n.d);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + n.d + 0.02);
    t += n.d + gap;
  }
}

function noise(d: number, v = 0.15) {
  const ac = audio();
  if (!ac || vol.muted || vol.sfx <= 0) return;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * d), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  const g = ac.createGain();
  g.gain.value = v * vol.sfx;
  src.buffer = buf;
  src.connect(g).connect(ac.destination);
  src.start();
}

export const sfx = {
  card: () => play([{ f: 660, d: 0.05 }, { f: 990, d: 0.08 }]),
  star: () => play([523, 659, 784, 1047, 1319].map((f) => ({ f, d: 0.07, t: 'triangle' as const })), 0.01),
  modifier: () => play([{ f: 220, d: 0.12, t: 'sawtooth', slide: 880 }, { f: 880, d: 0.18, t: 'square', slide: 1760 }]),
  correct: () => play([{ f: 784, d: 0.09 }, { f: 1047, d: 0.09 }, { f: 1319, d: 0.16 }]),
  exact: () => play([523, 659, 784, 1047, 784, 1047, 1568].map((f) => ({ f, d: 0.07 }))),
  wrong: () => play([{ f: 330, d: 0.16, t: 'sawtooth' }, { f: 220, d: 0.3, t: 'sawtooth', slide: 110 }]),
  siren: () => play([0, 1, 2, 3].flatMap(() => [{ f: 700, d: 0.14, t: 'sawtooth' as const, slide: 1200 }, { f: 1200, d: 0.14, t: 'sawtooth' as const, slide: 700 }])),
  tick: (fast = false) => play([{ f: fast ? 1500 : 1100, d: 0.03, t: 'square', v: 0.1 }]),
  coin: () => play([{ f: 988, d: 0.05 }, { f: 1319, d: 0.1 }]),
  drumroll: () => { for (let i = 0; i < 14; i++) setTimeout(() => noise(0.05, 0.12), i * 70); setTimeout(() => noise(0.4, 0.25), 1000); },
  join: () => play([{ f: 523, d: 0.06, t: 'triangle' }, { f: 784, d: 0.1, t: 'triangle' }]),
  click: () => play([{ f: 1200, d: 0.02, v: 0.06 }]),
  confetti: () => play([1047, 1319, 1568, 2093].map((f) => ({ f, d: 0.08, t: 'triangle' as const }))),
};
