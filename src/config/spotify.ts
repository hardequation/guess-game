// [ИЗМ-22] Spotify Web Playback SDK. Client ID берётся из Spotify Developer Dashboard
// (приложение в Development Mode, аккаунт ведущего добавлен в список пользователей).
// Можно задать здесь или при сборке через переменную VITE_SPOTIFY_CLIENT_ID.
// Redirect URI по умолчанию — адрес самой игры (например https://<user>.github.io/guess-game/);
// его нужно добавить в Redirect URIs приложения в Dashboard.
export const SPOTIFY = {
  clientId: (import.meta.env?.VITE_SPOTIFY_CLIENT_ID as string | undefined) || '',
  redirectUri: (import.meta.env?.VITE_SPOTIFY_REDIRECT_URI as string | undefined) || '',
  scopes: ['streaming', 'user-read-email', 'user-read-private', 'user-modify-playback-state', 'user-read-playback-state'],
  deviceName: 'Timeless memories',
  sdkUrl: 'https://sdk.scdn.co/spotify-player.js',
};
