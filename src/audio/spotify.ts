// [ИЗМ-22] Режим «В игре»: Spotify Web Playback SDK, вход OAuth PKCE прямо из браузера (без бэкенда).
// Название/исполнитель/обложка из состояния плеера НИГДЕ не выводятся.
import { SPOTIFY } from '../config/spotify';
import { load, remove, save } from '../state/storage';
import { vol } from './ctx';

export type SpotifyStatus = 'off' | 'disconnected' | 'connecting' | 'ready' | 'choose_device' | 'no_premium' | 'unsupported' | 'error';

type Tokens = { access: string; refresh: string; exp: number };
const TK = 'tm.spotify.tokens';
const VK = 'tm.spotify.verifier';

const CID_KEY = 'tm.spotifyClientId';
/** Client ID: из сборки (VITE_SPOTIFY_CLIENT_ID) или введённый в игре. */
function clientId(): string {
  if (SPOTIFY.clientId) return SPOTIFY.clientId;
  try { return localStorage.getItem(CID_KEY) ?? ''; } catch { return ''; }
}
let status: SpotifyStatus = clientId() ? 'disconnected' : 'off';
let statusDetail = '';
let player: any = null;
let deviceId: string | null = null;
let label = 'Timeless memories';
const listeners = new Set<(s: SpotifyStatus, d: string) => void>();
let lostHandler: (() => void) | null = null;
let playing = false;

// ---- Режим Spotify Connect ----
// Браузеры телевизоров (и телефонов) не умеют играть Spotify внутри страницы. Тогда игра
// управляет другим устройством Spotify — приложением на самом телевизоре, телефоне ведущего,
// колонке — через Web API: «включи трек X на устройстве Y». Страница Spotify не открывается,
// название трека игра по-прежнему не показывает.
export type SpotifyDevice = { id: string; name: string; type: string; active: boolean };
const DK = 'tm.spotify.device';
let mode: 'sdk' | 'connect' = 'sdk';
let remote: { id: string; name: string } | null = null;
let clock = { start: 0, pausedAt: 0, dur: 0 };
export const spotifyMode = () => mode;
export const spotifyDeviceName = () => remote?.name ?? '';

async function api(path: string, init: RequestInit = {}): Promise<Response | null> {
  const tok = await accessToken();
  if (!tok) return null;
  return fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
}

export async function spotifyDevices(): Promise<SpotifyDevice[]> {
  const r = await api('/me/player/devices').catch(() => null);
  if (!r?.ok) return [];
  const j = await r.json();
  return (j.devices ?? []).filter((d: any) => d.id && !d.is_restricted).map((d: any) => ({ id: d.id, name: d.name, type: d.type, active: d.is_active }));
}

export function spotifyUseDevice(d: { id: string; name: string }) {
  remote = { id: d.id, name: d.name };
  save(DK, remote);
  mode = 'connect';
  setStatus('ready');
}

/** Переходим на Connect: берём сохранённое устройство, если оно в сети, иначе просим выбрать. */
async function startConnect(reason: string) {
  mode = 'connect';
  const saved = load<{ id: string; name: string } | null>(DK, null);
  const list = await spotifyDevices();
  const hit = saved && (list.find((d) => d.id === saved.id) ?? list.find((d) => d.name === saved.name));
  if (hit) return spotifyUseDevice(hit);
  setStatus('choose_device', reason);
}

/** id устройства может смениться после перезапуска приложения — ищем по имени. */
async function remoteId(): Promise<string | null> {
  if (!remote) return null;
  const list = await spotifyDevices();
  const hit = list.find((d) => d.id === remote!.id) ?? list.find((d) => d.name === remote!.name);
  if (!hit) { setStatus('choose_device', `Устройство «${remote.name}» не в сети — откройте на нём Spotify`); return null; }
  remote = { id: hit.id, name: hit.name };
  save(DK, remote);
  return hit.id;
}

function setStatus(s: SpotifyStatus, d = '') {
  status = s; statusDetail = d;
  for (const l of listeners) l(s, d);
}

export function onSpotifyStatus(fn: (s: SpotifyStatus, d: string) => void) {
  listeners.add(fn);
  fn(status, statusDetail);
  return () => listeners.delete(fn);
}
export function onDeviceLost(fn: () => void) { lostHandler = fn; }
export const spotifyStatus = () => status;
export const spotifyConfigured = () => !!clientId();
/** Адрес, который нужно вписать в Redirect URIs приложения Spotify. */
export const spotifyRedirectUri = () => redirectUri();
/** Client ID, введённый прямо в игре (хранится в этом браузере). */
export function setSpotifyClientId(id: string) {
  try { localStorage.setItem(CID_KEY, id.trim()); } catch { /* приватный режим */ }
  setStatus(clientId() ? 'disconnected' : 'off');
}

const redirectUri = () => SPOTIFY.redirectUri || `${location.origin}${location.pathname}`;

function b64url(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function spotifyLogin() {
  if (!clientId()) return;
  const rnd = new Uint8Array(48);
  crypto.getRandomValues(rnd);
  const verifier = b64url(rnd);
  save(VK, verifier);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const p = new URLSearchParams({
    client_id: clientId(), response_type: 'code', redirect_uri: redirectUri(),
    code_challenge_method: 'S256', code_challenge: challenge, scope: SPOTIFY.scopes.join(' '),
  });
  location.assign(`https://accounts.spotify.com/authorize?${p}`);
}

export function spotifyLogout() {
  remove(TK);
  try { player?.disconnect(); } catch { /* */ }
  player = null; deviceId = null; remote = null; mode = 'sdk';
  remove(DK);
  setStatus(clientId() ? 'disconnected' : 'off');
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens | null> {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body),
  });
  if (!r.ok) return null;
  const j = await r.json();
  const old = load<Tokens | null>(TK, null);
  const t: Tokens = { access: j.access_token, refresh: j.refresh_token ?? old?.refresh ?? '', exp: Date.now() + (j.expires_in - 60) * 1000 };
  save(TK, t);
  return t;
}

/** Вызывается при загрузке страницы: обмен ?code= на токены после возврата из Spotify. */
export async function handleSpotifyRedirect() {
  const q = new URLSearchParams(location.search);
  const code = q.get('code');
  if (!code || !clientId()) return;
  const verifier = load(VK, '');
  history.replaceState(null, '', `${location.pathname}${location.hash || '#/tv'}`);
  if (!verifier) return;
  await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: clientId(), code_verifier: verifier });
  remove(VK);
}

async function accessToken(): Promise<string | null> {
  let t = load<Tokens | null>(TK, null);
  if (!t) return null;
  if (Date.now() > t.exp && t.refresh) t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: clientId() });
  return t?.access ?? null;
}

function loadSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).Spotify) return resolve();
    (window as any).onSpotifyWebPlaybackSDKReady = () => resolve();
    const s = document.createElement('script');
    s.src = SPOTIFY.sdkUrl;
    s.async = true;
    s.onerror = () => reject(new Error('SDK не загрузился'));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('SDK не загрузился')), 15000);
  });
}

function isMobile() {
  return /Android|iPhone|iPad|iPod|Mobile|SmartTV|Tizen|WebOS/i.test(navigator.userAgent);
}

/** Подключение сохраняется между партиями: если токен есть — подключаемся сами. */
export async function spotifyInit() {
  if (!clientId()) return setStatus('off');
  await handleSpotifyRedirect().catch(() => {});
  const tok = await accessToken().catch(() => null);
  if (!tok) return setStatus('disconnected');
  if (isMobile()) return startConnect('Этот браузер не играет Spotify сам — выберите устройство Spotify');
  setStatus('connecting');
  try {
    await loadSdk();
  } catch (e) {
    return startConnect(String((e as Error).message));
  }
  const Sp = (window as any).Spotify;
  player = new Sp.Player({
    name: SPOTIFY.deviceName,
    getOAuthToken: async (cb: (t: string) => void) => cb((await accessToken()) ?? ''),
    volume: vol.song,
  });
  player.addListener('ready', ({ device_id }: any) => { deviceId = device_id; setStatus('ready'); });
  player.addListener('not_ready', () => {
    deviceId = null;
    setStatus('error', 'Устройство Spotify пропало');
    if (playing) lostHandler?.();
  });
  player.addListener('initialization_error', ({ message }: any) => { player = null; startConnect(message); });
  player.addListener('authentication_error', ({ message }: any) => { remove(TK); setStatus('disconnected', message); });
  player.addListener('account_error', ({ message }: any) => setStatus('no_premium', message));
  // браузер без защиты контента (EME) не готов за 10 с — переходим на Connect
  setTimeout(() => { if (mode === 'sdk' && !deviceId && status === 'connecting') { try { player?.disconnect(); } catch { /* */ } player = null; startConnect('Браузер не играет Spotify сам'); } }, 10000);
  player.addListener('playback_error', ({ message }: any) => setStatus('error', message));
  player.addListener('player_state_changed', () => neutralMedia());
  const ok = await player.connect();
  if (!ok) { player = null; startConnect('Браузер не играет Spotify сам'); }
}

/** Нейтральные метаданные, чтобы название не всплыло в системных медиа-контролах */
export function setMediaLabel(text: string) {
  label = text;
  neutralMedia();
}
function neutralMedia() {
  try {
    if ('mediaSession' in navigator && (window as any).MediaMetadata) {
      navigator.mediaSession.metadata = new (window as any).MediaMetadata({ title: label, artist: 'Timeless memories', album: '' });
    }
  } catch { /* */ }
}

export async function spotifyPlay(trackId: string, positionMs = 0): Promise<boolean> {
  bgLeave();
  if (mode === 'connect') {
    const id = await remoteId();
    if (!id) return false;
    const r = await api(`/me/player/play?device_id=${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ uris: [`spotify:track:${trackId}`], position_ms: positionMs }) });
    if (!r || (!r.ok && r.status !== 204)) { setStatus('error', `Spotify вернул ошибку ${r?.status ?? ''}`); return false; }
    playing = true;
    clock = { start: Date.now() - positionMs, pausedAt: 0, dur: 0 };
    // длительность — один запрос; название трека из ответа не берём
    setTimeout(async () => { const st = await api('/me/player').catch(() => null); if (st?.ok && st.status !== 204) { const j = await st.json(); clock.dur = j?.item?.duration_ms ?? 0; } }, 1500);
    return true;
  }
  const tok = await accessToken();
  if (!tok || !deviceId) return false;
  try { await player?.activateElement?.(); } catch { /* */ }
  const r = await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uris: [`spotify:track:${trackId}`], position_ms: positionMs }),
  });
  if (!r.ok && r.status !== 204) { setStatus('error', `Spotify вернул ошибку ${r.status}`); return false; }
  playing = true;
  neutralMedia();
  setTimeout(neutralMedia, 800);
  return true;
}

/** Фоновая музыка: включить плейлист (вперемешку) на текущем устройстве. */
/** Где остановился фон: в следующий раз продолжаем ту же песню с того же места. */
let bgSpot: { context: string; uri: string; pos: number; dur: number; at: number } | null = null;
let bgContext: string | null = null;
let bgTimer: any = null;
const plTotal = new Map<string, number>();

async function bgSnapshot() {
  if (!bgContext) return;
  const r = await api('/me/player').catch(() => null);
  if (!r?.ok || r.status === 204) return;
  const j = await r.json().catch(() => null);
  if (!j?.item?.uri || j.context?.uri !== bgContext) return;
  bgSpot = { context: bgContext, uri: j.item.uri, pos: j.progress_ms ?? 0, dur: j.item.duration_ms ?? 0, at: Date.now() };
}

/** Фон уступил место песне или паузе: запоминаем, где он был. */
function bgLeave() {
  if (!bgContext) return;
  clearInterval(bgTimer);
  if (bgSpot && bgSpot.context === bgContext) {
    const pos = bgSpot.pos + (Date.now() - bgSpot.at);
    bgSpot = { ...bgSpot, pos: bgSpot.dur ? Math.min(pos, bgSpot.dur - 1500) : pos, at: Date.now() };
  }
  bgContext = null;
}

async function playlistTotal(id: string): Promise<number> {
  if (plTotal.has(id)) return plTotal.get(id)!;
  const r = await api(`/playlists/${id}`).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => null) : null;
  // в старом Web API — tracks.total, в новом — items.total
  const n = Number(j?.tracks?.total ?? j?.items?.total ?? 0) || 0;
  plTotal.set(id, n);
  return n;
}

export async function spotifyPlayContext(contextUri: string): Promise<boolean> {
  const id = mode === 'connect' ? await remoteId() : deviceId;
  if (!id) return false;
  const q = `device_id=${encodeURIComponent(id)}`;
  const play = (body: any) => api(`/me/player/play?${q}`, { method: 'PUT', body: JSON.stringify(body) }).catch(() => null);
  const ok = (r: Response | null) => !!r && (r.ok || r.status === 204);
  await api(`/me/player/shuffle?state=true&${q}`, { method: 'PUT' }).catch(() => null);
  let r: Response | null = null;
  // продолжить прошлую фоновую песню с того же места
  if (bgSpot && bgSpot.context === contextUri) {
    r = await play({ context_uri: contextUri, offset: { uri: bgSpot.uri }, position_ms: Math.max(0, Math.round(bgSpot.pos)) });
  }
  if (!ok(r)) {
    // первый раз — случайная песня плейлиста, иначе Spotify начинает с первой
    const pl = contextUri.match(/^spotify:playlist:(\w+)$/);
    const total = pl ? await playlistTotal(pl[1]) : 0;
    const n = total > 1 ? total : 20;
    r = await play({ context_uri: contextUri, offset: { position: Math.floor(Math.random() * n) } });
    if (!ok(r)) r = await play({ context_uri: contextUri });
  }
  if (!ok(r)) return false;
  // перемешивание ещё раз: часть устройств сбрасывает его при смене плейлиста
  api(`/me/player/shuffle?state=true&${q}`, { method: 'PUT' }).catch(() => null);
  playing = true;
  clock = { start: 0, pausedAt: 0, dur: 0 };
  neutralMedia();
  bgContext = contextUri;
  clearInterval(bgTimer);
  setTimeout(bgSnapshot, 1500);
  bgTimer = setInterval(bgSnapshot, 4000);
  return true;
}

let foundPlaylist: string | null = null;
/** Плейлист для фона: ссылка из настроек или первый найденный по запросу. */
export async function spotifyBgPlaylist(link: string, query: string): Promise<string | null> {
  const m = link.match(/playlist[/:]([A-Za-z0-9]{22})/);
  if (m) return `spotify:playlist:${m[1]}`;
  if (foundPlaylist) return foundPlaylist;
  const r = await api(`/search?type=playlist&limit=5&q=${encodeURIComponent(query)}`).catch(() => null);
  if (!r?.ok) return null;
  const j = await r.json();
  const pl = (j.playlists?.items ?? []).find((x: any) => x?.uri);
  foundPlaylist = pl?.uri ?? null;
  return foundPlaylist;
}

export async function spotifyPause() {
  bgLeave();
  playing = false;
  if (mode === 'connect') { if (!clock.pausedAt) clock.pausedAt = Date.now(); await api('/me/player/pause', { method: 'PUT' }).catch(() => null); return; }
  try { await player?.pause(); } catch { /* */ }
}
export async function spotifyResume() {
  playing = true;
  if (mode === 'connect') {
    if (clock.pausedAt) { clock.start += Date.now() - clock.pausedAt; clock.pausedAt = 0; }
    await api(`/me/player/play${remote ? `?device_id=${encodeURIComponent(remote.id)}` : ''}`, { method: 'PUT' }).catch(() => null);
    return;
  }
  try { await player?.resume(); } catch { /* */ }
  neutralMedia();
}
export async function spotifySkip(sec: number) {
  if (mode === 'connect') {
    const pos = Math.max(0, (clock.pausedAt || Date.now()) - clock.start + sec * 1000);
    clock.start -= sec * 1000;
    await api(`/me/player/seek?position_ms=${Math.round(pos)}`, { method: 'PUT' }).catch(() => null);
    return;
  }
  try {
    const st = await player?.getCurrentState();
    if (st) await player.seek(st.position + sec * 1000);
  } catch { /* */ }
}
export async function spotifyStop() { if (playing) await spotifyPause(); }
let volTimer: any = null;
export function spotifyVolume(v: number) {
  const x = Math.max(0, Math.min(1, v));
  if (mode === 'connect') {
    // громкость меняют ползунком — шлём одно значение, когда ползунок остановился
    clearTimeout(volTimer);
    volTimer = setTimeout(() => api(`/me/player/volume?volume_percent=${Math.round(x * 100)}`, { method: 'PUT' }).catch(() => null), 400);
    return;
  }
  try { player?.setVolume(x); } catch { /* */ }
}
export async function spotifyProgress(): Promise<{ pos: number; dur: number } | null> {
  if (mode === 'connect') {
    // считаем по часам, чтобы не дёргать Web API каждые полсекунды
    if (!clock.start || !clock.dur) return null;
    return { pos: (clock.pausedAt || Date.now()) - clock.start, dur: clock.dur };
  }
  try {
    const st = await player?.getCurrentState();
    return st ? { pos: st.position, dur: st.duration } : null;
  } catch { return null; }
}

/** Где сейчас песня (мс) — чтобы вернуться к этому месту после фоновой музыки. */
export async function spotifyPosition(): Promise<number | null> {
  if (mode === 'connect') return clock.start ? (clock.pausedAt || Date.now()) - clock.start : null;
  return (await spotifyProgress())?.pos ?? null;
}

const norm = (x: string) => x.toLowerCase().replace(/ё/g, 'е').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-zа-я0-9]+/g, ' ').trim();
const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const lat = (x: string) => norm(x).split('').map((c) => TR[c] ?? c).join('').replace(/[^a-z0-9]/g, '');
/** Похоже ли имя из Spotify на имя из таблицы (с учётом латиницы: «Кино» = «Kino»). */
function same(a: string, b: string) {
  const A = norm(a), B = norm(b);
  if (!A || !B) return false;
  if (A.includes(B) || B.includes(A)) return true;
  const la = lat(a), lb = lat(b);
  return la.length > 2 && lb.length > 2 && (la.includes(lb) || lb.includes(la) || la.replace(/kh/g, 'h') === lb.replace(/kh/g, 'h'));
}

/**
 * Найти трек Spotify по названию и исполнителю. Берём только результат, где совпал исполнитель
 * (и название), иначе null — лучше без песни, чем не та песня. Возвращает id трека.
 */
export async function spotifyFindTrack(title: string, artist: string): Promise<string | null | 'limit'> {
  const firstArtist = artist.split(/,|&| feat\.? | ft\.? | и /i)[0].trim();
  for (const q of [`track:${title} artist:${firstArtist}`, `${title} ${firstArtist}`]) {
    let r = await api(`/search?type=track&limit=10&q=${encodeURIComponent(q)}`).catch(() => null);
    if (r?.status === 429) {
      const wait = Math.min(30, Number(r.headers.get('Retry-After')) || 5);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      r = await api(`/search?type=track&limit=10&q=${encodeURIComponent(q)}`).catch(() => null);
      if (r?.status === 429) return 'limit';
    }
    if (!r?.ok) continue;
    const j = await r.json().catch(() => null);
    const items: any[] = (j?.tracks?.items ?? []).filter(Boolean);
    const hit = items.find((t) => same(t.name, title) && (t.artists ?? []).some((a: any) => same(a.name, firstArtist)));
    if (hit?.id) return hit.id;
  }
  return null;
}

export const STATUS_TEXT: Record<SpotifyStatus, string> = {
  off: 'Spotify не подключён',
  disconnected: 'Spotify не подключён',
  connecting: 'Подключаемся к Spotify…',
  ready: 'Spotify подключён',
  choose_device: 'Выберите, где играть музыку',
  no_premium: 'Нужен Spotify Premium',
  unsupported: 'Этот браузер не поддерживает Spotify',
  error: 'Ошибка Spotify',
};
