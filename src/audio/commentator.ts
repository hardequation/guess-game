// Комментатор (ИЗМ-16, ИЗМ-17): пулы по ситуации и режиму, без повторов, mp3 → голос браузера → только текст.
import type { CommentLine, Situation } from '../engine/types';
import { vol } from './ctx';

const base = import.meta.env.BASE_URL || './';

let lines: CommentLine[] = [];
let manifest: Record<string, string> = {};
const used = new Map<string, Set<string>>();
let current: HTMLAudioElement | null = null;

export async function loadCommentary() {
  try {
    const r = await fetch(`${base}content/commentator.json`);
    lines = r.ok ? await r.json() : [];
  } catch { lines = []; }
  try {
    const r = await fetch(`${base}voice/manifest.json`);
    const m: { id: string; file: string }[] = r.ok ? await r.json() : [];
    manifest = Object.fromEntries(m.map((x) => [x.id, x.file]));
  } catch { manifest = {}; }
}

/** Пул реплик: классика — K; 18+ — X; 18+ с матом — X и M вместе. Новые комментаторы — данными. */
export function pool(key: Situation, mode: 'classic' | 'adult' | 'off', profanity: boolean): CommentLine[] {
  if (mode === 'off') return [];
  const modes = mode === 'classic' ? ['classic'] : profanity ? ['18+', '18+mat'] : ['18+'];
  return lines.filter((l) => l.key === key && modes.includes(l.mode));
}

export function pickLine(key: Situation, mode: 'classic' | 'adult' | 'off', profanity: boolean, hasTeam: boolean): CommentLine | null {
  let p = pool(key, mode, profanity);
  if (!hasTeam) p = p.filter((l) => !l.text.includes('{команда}'));
  if (!p.length) return null;
  const k = `${key}|${mode}|${profanity}`;
  const seen = used.get(k) ?? new Set<string>();
  let fresh = p.filter((l) => !seen.has(l.id));
  if (!fresh.length) { seen.clear(); fresh = p; }
  const line = fresh[Math.floor(Math.random() * fresh.length)];
  seen.add(line.id);
  used.set(k, seen);
  return line;
}

export type Speaking = { onEnd: () => void };

/** Сколько реплик сейчас звучит или ждёт очереди — фоновая музыка ждёт тишины. */
let busy = 0;
const busyFns = new Set<(b: boolean) => void>();
export const voiceBusy = () => busy > 0;
export function onVoiceBusy(fn: (b: boolean) => void) { busyFns.add(fn); return () => { busyFns.delete(fn); }; }
/** Реплика запланирована (+1) или закончилась (−1). */
export function markVoice(d: 1 | -1) {
  const was = busy > 0;
  busy = Math.max(0, busy + d);
  if (was !== busy > 0) for (const f of busyFns) f(busy > 0);
}

/** Проиграть реплику. Уже звучащая реплика доигрывает — новая ждёт её окончания не дольше 4 с. */
export function speak(line: CommentLine, onStart: () => void, onEnd: () => void) {
  if (vol.muted || vol.voice <= 0) { onStart(); setTimeout(onEnd, 2600); return; }
  const file = manifest[line.id] ?? (line.audio ? line.audio.replace(/^voice\//, '') : null);
  const begin = () => {
    if (file) {
      const a = new Audio(`${base}voice/${file}`);
      a.volume = Math.min(1, vol.voice);
      current = a;
      a.onended = () => { current = null; onEnd(); };
      a.onerror = () => { current = null; browserVoice(line.text, onEnd); };
      onStart();
      a.play().catch(() => { current = null; browserVoice(line.text, onEnd); });
    } else {
      onStart();
      browserVoice(line.text, onEnd);
    }
  };
  if (current && !current.ended) {
    const c = current;
    const wait = setTimeout(begin, 4000);
    c.addEventListener('ended', () => { clearTimeout(wait); begin(); }, { once: true });
  } else begin();
}

function browserVoice(text: string, onEnd: () => void) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) throw new Error('no speech');
    const u = new SpeechSynthesisUtterance(text.replace(/\{команда\}/g, ''));
    u.lang = 'ru-RU';
    u.volume = Math.min(1, vol.voice);
    const ru = synth.getVoices().find((v) => v.lang?.startsWith('ru'));
    if (ru) u.voice = ru;
    u.onend = onEnd;
    u.onerror = onEnd;
    synth.speak(u);
  } catch {
    setTimeout(onEnd, 2600);
  }
}

export function stopSpeaking() {
  current?.pause();
  current = null;
  try { window.speechSynthesis?.cancel(); } catch { /* */ }
}
