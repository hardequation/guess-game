export function baseUrl() {
  return `${location.origin}${location.pathname}`;
}
export const joinUrl = (room: string) => `${baseUrl()}#/play?r=${room}`;
export const hostUrl = (room: string, key: string) => `${baseUrl()}#/host?r=${room}&k=${key}`;
