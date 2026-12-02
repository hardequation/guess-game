// Пиксельный ведущий (ИЗМ-20): общие части спрайта 64×64 — голова с параметрами лица, туловище, руки,
// фоны, предметы. Сценки только комбинируют эти функции. Перенесено из эталона 04_Пиксельный_ведущий/host.html.
let x: CanvasRenderingContext2D;

/** Привязать холст, на котором рисуют части */
export function bind(ctx: CanvasRenderingContext2D) { x = ctx; }

export const C = {
  sk: '#e2aa84', sk2: '#c78b68', sk3: '#d39c79', hair: '#1b1717', hair2: '#2d2626', fade: '#4a4141', brow: '#120e0e',
  wh: '#f5f1ea', pu: '#2a1a12', lip: '#a9604f', lip2: '#c97c69', sh: '#17161b', sh2: '#2b2a33', gold: '#c9a24a',
  desk: '#2a1846', neonP: '#ff3d7f', neonT: '#2fe0d0',
};

export const p = (X: number, Y: number, w = 1, h = 1, c = '#000') => { x.fillStyle = c; x.fillRect(X | 0, Y | 0, w, h); };

// ---------- фоны ----------
export function bgStudio(t: number) {
  p(0, 0, 64, 64, '#1a0f30');
  for (let i = 0; i < 64; i += 8) p(i, 0, 4, 44, '#1f1338');
  for (let i = 0; i < 9; i++) { const on = ((t * 3 + i * 1.7) | 0) % 3 === 0; p(4 + i * 7, 3 + (i % 2) * 3, 1, 1, on ? '#fff' : '#6a5a99'); }
  p(5, 8, 6, 6, '#9aa3c7'); p(6, 9, 2, 2, '#e6ecff'); p(9, 12, 1, 1, '#5a6290'); p(7, 13, 3, 1, '#5a6290');
  x.globalAlpha = 0.18; x.fillStyle = t % 1 < 0.5 ? C.neonP : C.neonT;
  x.beginPath(); x.moveTo(8, 14); x.lineTo(30, 54); x.lineTo(2, 54); x.fill(); x.globalAlpha = 1;
}
export function bgCarpet() {
  p(0, 0, 64, 64, '#6e1a1d');
  for (let gx = -6; gx < 64; gx += 12) for (let gy = -6; gy < 64; gy += 12) {
    const cx = gx + 6, cy = gy + 6;
    for (let d = 0; d < 6; d++) { p(cx - d, cy - 5 + d, 1, 1, '#d9b45a'); p(cx + d, cy - 5 + d, 1, 1, '#d9b45a'); p(cx - d, cy + 5 - d, 1, 1, '#d9b45a'); p(cx + d, cy + 5 - d, 1, 1, '#d9b45a'); }
    p(cx - 1, cy - 1, 3, 3, '#3a0f14'); p(cx, cy, 1, 1, '#8590b8');
  }
  for (let i = 0; i < 64; i += 2) p(i, 0, 1, 1, '#d9b45a');
}
export function bgPool() {
  for (let y = 0; y < 30; y++) p(0, y, 64, 1, y < 10 ? '#f6d7b0' : y < 20 ? '#f2c79c' : '#eab98d');
  p(36, 6, 26, 24, '#cbb08c');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p(39 + i * 6, 9 + j * 7, 3, 4, '#8b7458');
  p(2, 14, 14, 16, '#2e6b3a'); p(4, 12, 10, 4, '#3d8a4a');
  for (let y = 30; y < 64; y++) p(0, y, 64, 1, y % 3 ? '#2f86c9' : '#4aa6e0');
}

// ---------- тело ----------
export function torso() {
  p(26, 30, 12, 3, C.sk2); p(18, 32, 28, 2, C.sh); p(15, 34, 34, 20, C.sh); p(14, 36, 36, 18, C.sh);
  p(27, 32, 10, 1, C.sh2); p(28, 31, 8, 1, C.sk); p(26, 33, 1, 1, C.sh2); p(37, 33, 1, 1, C.sh2);
  p(39, 38, 5, 1, '#e8d24a'); p(40, 39, 1, 1, '#e8d24a');
}
export function sleeves() { p(10, 33, 6, 8, C.sh); p(48, 33, 6, 8, C.sh); p(10, 40, 6, 1, C.sh2); p(48, 40, 6, 1, C.sh2); }
export function armsDesk() { p(10, 41, 5, 12, C.sk); p(14, 41, 1, 12, C.sk2); p(13, 50, 8, 3, C.sk); p(49, 41, 5, 12, C.sk); p(49, 41, 1, 12, C.sk2); p(43, 50, 8, 3, C.sk); }
export function rightArmDesk() { p(48, 41, 6, 12, C.sk); p(43, 50, 8, 3, C.sk); }
export function desk() { p(0, 53, 64, 11, C.desk); p(0, 53, 64, 1, C.gold); p(0, 57, 64, 1, C.neonP); p(0, 59, 64, 1, C.neonT); }
function stubble(o: number) {
  for (let yy = 21; yy < 29; yy++) for (let xx = 25; xx < 39; xx++) {
    if ((xx + yy) % 2) continue;
    const side = xx < 28 || xx > 35, low = yy > 25;
    if (side || low) p(xx, yy + o, 1, 1, C.sk3);
  }
}

export type Face = {
  dy?: number; brow?: number; browR?: number; eyes?: 'half' | 'wide' | 'shut'; look?: number;
  mouth?: 'flat' | 'open' | 'smirk' | 'o' | 'tongue'; hat?: 'helmet' | 'tub'; glasses?: boolean | number; glY?: number;
};

/** Голова с параметрами выражения лица */
export function head(e: Face) {
  const o = e.dy || 0;
  p(25, 8 + o, 14, 2, C.sk); p(24, 10 + o, 16, 18, C.sk); p(25, 28 + o, 14, 1, C.sk); p(27, 29 + o, 10, 1, C.sk);
  p(22, 15 + o, 2, 6, C.sk); p(40, 15 + o, 2, 6, C.sk); p(23, 17 + o, 1, 2, C.sk2); p(40, 17 + o, 1, 2, C.sk2);
  p(24, 22 + o, 1, 6, C.sk2); p(39, 22 + o, 1, 6, C.sk2); stubble(o);
  if (e.hat !== 'helmet') {
    p(26, 6 + o, 12, 2, C.hair); p(25, 8 + o, 14, 2, C.hair); p(24, 10 + o, 16, 1, C.hair);
    for (let i = 0; i < 6; i++) p(26 + i * 2, 6 + o + (i % 2), 1, 1, C.hair2);
    p(24, 11 + o, 1, 4, C.fade); p(39, 11 + o, 1, 4, C.fade); p(23, 12 + o, 1, 3, '#7a6a66'); p(40, 12 + o, 1, 3, '#7a6a66');
  }
  const b = e.brow || 0, br = b + (e.browR || 0);
  p(26, 13 + o - b, 5, 2, C.brow); p(26, 13 + o - b, 1, 1, C.sk); p(33, 13 + o - br, 5, 2, C.brow); p(37, 13 + o - br, 1, 1, C.sk);
  const L = e.look || 0;
  if (e.eyes === 'shut') { p(27, 17 + o, 3, 1, C.sk2); p(34, 17 + o, 3, 1, C.sk2); }
  else {
    const top = e.eyes === 'wide' ? 15 : 16, h = e.eyes === 'wide' ? 3 : 2;
    p(27, top + o, 3, h, C.wh); p(34, top + o, 3, h, C.wh); p(28 + L, top + o + (h - 2), 1, 2, C.pu); p(35 + L, top + o + (h - 2), 1, 2, C.pu);
    if (e.eyes !== 'wide') { p(27, 16 + o, 3, 1, C.sk2); p(34, 16 + o, 3, 1, C.sk2); }
  }
  p(31, 17 + o, 1, 4, C.sk2); p(30, 21 + o, 4, 1, C.sk2); p(31, 20 + o, 2, 1, '#ecb995');
  const m = e.mouth || 'flat';
  if (m === 'flat') { p(29, 24 + o, 6, 1, C.lip); p(30, 25 + o, 4, 1, C.lip2); }
  if (m === 'smirk') { p(29, 24 + o, 5, 1, C.lip); p(34, 23 + o, 1, 1, C.lip); p(30, 25 + o, 3, 1, C.lip2); }
  if (m === 'open') { p(29, 24 + o, 6, 1, C.lip); p(30, 25 + o, 4, 1, '#3a1414'); p(30, 26 + o, 4, 1, C.lip2); }
  if (m === 'o') { p(30, 24 + o, 4, 1, C.lip); p(30, 25 + o, 1, 1, C.lip); p(33, 25 + o, 1, 1, C.lip); p(31, 25 + o, 2, 1, '#3a1414'); p(30, 26 + o, 4, 1, C.lip); }
  if (m === 'tongue') { p(29, 24 + o, 6, 1, C.lip); p(30, 25 + o, 4, 1, '#3a1414'); p(31, 26 + o, 2, 2, '#e07a8a'); }
  if (e.glasses) {
    const g = (e.glY || 0) + o;
    p(24, 15 + g, 16, 3, '#0b0b10'); p(31, 15 + g, 2, 1, '#0b0b10'); p(26, 15 + g, 2, 1, '#5a7cff'); p(34, 15 + g, 2, 1, '#5a7cff'); p(23, 16 + g, 1, 1, '#0b0b10'); p(40, 16 + g, 1, 1, '#0b0b10');
  }
  if (e.hat === 'tub') { p(26, 4 + o, 12, 4, '#141414'); p(25, 6 + o, 14, 2, '#141414'); for (let i = 0; i < 7; i++) p(26 + i * 2, 6 + o, 1, 1, '#eae6da'); p(27, 4 + o, 10, 1, '#262626'); }
}

// ---------- предметы ----------
export function helmet(dy: number) {
  const o = dy, G = '#a8873a', D = '#6b5420', H = '#d8b860';
  p(24, 4 + o, 16, 2, G); p(23, 6 + o, 18, 7, G); p(25, 5 + o, 6, 2, H); p(22, 12 + o, 20, 1, D);
  p(22, 13 + o, 5, 17, G); p(37, 13 + o, 5, 17, G); p(22, 13 + o, 1, 17, D); p(41, 13 + o, 1, 17, D);
  p(27, 13 + o, 10, 2, G); p(31, 15 + o, 2, 9, D); p(27, 18 + o, 4, 6, G); p(33, 18 + o, 4, 6, G);
  p(27, 24 + o, 10, 1, D); p(22, 29 + o, 5, 1, D); p(37, 29 + o, 5, 1, D);
  for (let i = 0; i < 5; i++) p(28 - (i % 2), o - 1 + i, 8 + (i % 2) * 2, 1, i % 2 ? '#ff4a4a' : '#d22a2a');
  p(30, 4 + o, 4, 1, D);
}
export function beer(X: number, Y: number) { p(X, Y, 6, 11, '#e3a42a'); p(X + 1, Y + 2, 1, 8, '#f2c45a'); p(X, Y, 6, 2, '#fff6e0'); p(X - 1, Y, 1, 11, '#cfe6f2'); p(X + 6, Y, 1, 11, '#cfe6f2'); p(X - 1, Y + 11, 8, 1, '#cfe6f2'); }
export function tea(X: number, Y: number) {
  p(X, Y, 6, 3, '#d9b98a'); p(X, Y + 3, 6, 4, '#7a3e16'); p(X - 1, Y, 1, 11, '#dfe8ee'); p(X + 6, Y, 1, 11, '#dfe8ee');
  p(X - 1, Y + 6, 8, 6, '#9a9aa4'); p(X, Y + 7, 1, 4, '#6e6e78'); p(X + 3, Y + 7, 1, 4, '#6e6e78'); p(X - 2, Y + 12, 10, 1, '#bcbcc6'); p(X + 7, Y + 6, 2, 5, '#9a9aa4'); p(X + 4, Y - 3, 1, 6, '#c9ced6');
}
export function cone(X: number, Y: number) {
  p(X + 1, Y + 6, 6, 2, '#c98b3e'); p(X + 2, Y + 8, 4, 2, '#c98b3e'); p(X + 3, Y + 10, 2, 2, '#c98b3e'); p(X + 2, Y + 7, 1, 1, '#9c6524'); p(X + 4, Y + 8, 1, 1, '#9c6524');
  p(X, Y + 2, 4, 4, '#e8b4b8'); p(X + 4, Y + 3, 4, 3, '#d9c08a'); p(X + 2, Y, 4, 3, '#f4efe6');
}
export function dumbbell(X: number, Y: number) { p(X, Y, 18, 2, '#666'); p(X, Y - 3, 3, 8, '#2a2a2a'); p(X + 15, Y - 3, 3, 8, '#2a2a2a'); p(X + 1, Y - 3, 1, 8, '#777'); p(X + 16, Y - 3, 1, 8, '#777'); }
export function confetti(t: number) {
  const cols = ['#ff3d7f', '#2fe0d0', '#ffd84a', '#8a7bff'];
  for (let i = 0; i < 40; i++) { const cx = (i * 37) % 64, cy = ((t * 20 + i * 13) % 70) - 6; p(cx, cy, 1 + (i % 2), 1, cols[i % 4]); }
}

export const blink = (t: number, a: number) => ((t + a) % 3.1) < 0.12;
export const talk = (t: number) => (((t * 7) | 0) % 2 ? 'open' : 'flat') as Face['mouth'];
