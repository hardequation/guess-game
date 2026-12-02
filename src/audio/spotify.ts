// [ИЗМ-22] Режим «В игре»: Spotify Web Playback SDK, вход OAuth PKCE прямо из браузера (без бэкенда).
// Название/исполнитель/обложка из состояния плеера НИГДЕ не выводятся.
import { SPOTIFY } from '../config/spotify';
import { load, remove, save } from '../state/storage';
import { vol } from './ctx';

export type SpotifyStatus = 'off' | 'disconnected' | 'connecting' | 'ready' | 'no_premium' | 'unsupported' | 'error';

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
  player = null; deviceId = null;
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
  if (isMobile()) return setStatus('unsupported', 'Spotify в браузере работает только на компьютере');
  setStatus('connecting');
  try {
    await loadSdk();
  } catch (e) {
    return setStatus('error', String((e as Error).message));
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
  player.addListener('initialization_error', ({ message }: any) => setStatus('unsupported', message));
  player.addListener('authentication_error', ({ message }: any) => { remove(TK); setStatus('disconnected', message); });
  player.addListener('account_error', ({ message }: any) => setStatus('no_premium', message));
  player.addListener('playback_error', ({ message }: any) => setStatus('error', message));
  player.addListener('player_state_changed', () => neutralMedia());
  const ok = await player.connect();
  if (!ok) setStatus('unsupported', 'Браузер не поддерживает Spotify Web Playback');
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

export async function spotifyPause() { playing = false; try { await player?.pause(); } catch { /* */ } }
export async function spotifyResume() { playing = true; try { await player?.resume(); } catch { /* */ } neutralMedia(); }
export async function spotifySkip(sec: number) {
  try {
    const st = await player?.getCurrentState();
    if (st) await player.seek(st.position + sec * 1000);
  } catch { /* */ }
}
export async function spotifyStop() { if (playing) await spotifyPause(); }
export function spotifyVolume(v: number) { try { player?.setVolume(Math.max(0, Math.min(1, v))); } catch { /* */ } }
export async function spotifyProgress(): Promise<{ pos: number; dur: number } | null> {
  try {
    const st = await player?.getCurrentState();
    return st ? { pos: st.position, dur: st.duration } : null;
  } catch { return null; }
}

export const STATUS_TEXT: Record<SpotifyStatus, string> = {
  off: 'Spotify не подключён',
  disconnected: 'Spotify не подключён',
  connecting: 'Подключаемся к Spotify…',
  ready: 'Spotify подключён',
  no_premium: 'Нужен Spotify Premium',
  unsupported: 'Этот браузер не поддерживает Spotify',
  error: 'Ошибка Spotify',
};
