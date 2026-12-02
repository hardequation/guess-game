// Фоновая 8-битная зацикленная музыка (меню, лобби, настройки, финал). Своя мелодия, синтез кодом.
import { audio, vol } from './ctx';

const BPM = 112;
const STEP = 60 / BPM / 2;
// своя простая последовательность (номер полутона от A3) — без заимствований
const LEAD = [0, 7, 12, 7, 3, 7, 10, 7, 0, 7, 12, 14, 15, 14, 12, 10, 5, 12, 17, 12, 8, 12, 15, 12, 7, 14, 19, 14, 10, 14, 17, 19];
const BASS = [0, 0, 0, 0, 0, 0, 0, 0, -4, -4, -4, -4, -4, -4, -4, -4, 5, 5, 5, 5, 5, 5, 5, 5, 7, 7, 7, 7, 7, 7, 7, 7];

let timer: any = null;
let step = 0;
let nextTime = 0;
let gain: GainNode | null = null;

const hz = (n: number) => 220 * Math.pow(2, n / 12);

function schedule() {
  const ac = audio();
  if (!ac || !gain) return;
  gain.gain.value = vol.muted ? 0 : vol.music * 0.12;
  while (nextTime < ac.currentTime + 0.25) {
    const i = step % LEAD.length;
    tone(ac, hz(LEAD[i]), nextTime, STEP * 0.8, 'square', 0.5);
    if (i % 2 === 0) tone(ac, hz(BASS[i] - 12), nextTime, STEP * 1.6, 'triangle', 0.9);
    nextTime += STEP;
    step++;
  }
}

function tone(ac: AudioContext, f: number, t: number, d: number, type: OscillatorType, v: number) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(gain!);
  o.start(t);
  o.stop(t + d + 0.02);
}

export function startMusic() {
  const ac = audio();
  if (!ac || timer) return;
  gain = ac.createGain();
  gain.connect(ac.destination);
  nextTime = ac.currentTime + 0.05;
  timer = setInterval(schedule, 100);
}

export function stopMusic() {
  clearInterval(timer);
  timer = null;
  if (gain) { try { gain.disconnect(); } catch { /* */ } }
  gain = null;
}

export function isMusicOn() {
  return !!timer;
}
