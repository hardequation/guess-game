// Общий AudioContext и громкости (музыка / эффекты / голос / песня).
let ac: AudioContext | null = null;
export const vol = { music: 0.5, sfx: 0.7, voice: 1, song: 0.8, muted: false };

export function audio(): AudioContext | null {
  try {
    ac ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  } catch {
    return null;
  }
}

export function setVolumes(v: Partial<typeof vol>) {
  Object.assign(vol, v);
}

/** Браузеры разрешают звук только после жеста пользователя */
export function unlockAudio() {
  const once = () => { audio(); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
  window.addEventListener('pointerdown', once);
  window.addEventListener('keydown', once);
}
