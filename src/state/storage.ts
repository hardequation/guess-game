// localStorage с защитой от исключений (приватный режим, запреты браузера).
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore */ }
}

export function remove(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export const KEYS = {
  game: 'tm.game',
  room: 'tm.room',
  hostKey: 'tm.hostKey',
  config: 'tm.config',
  presets: 'tm.presets',
  history: 'tm.history',
  client: (room: string) => `tm.client.${room}`,
  clientId: 'tm.clientId',
  commentUsed: 'tm.commentUsed',
};

export function randomCode(len = 4): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(len);
  crypto.getRandomValues(a);
  return [...a].map((x) => A[x % A.length]).join('');
}
