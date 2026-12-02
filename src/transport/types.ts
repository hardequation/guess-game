// Транспорт заменяем: логика игры о нём ничего не знает (ТЗ §2).
export type Msg = { t: string; [k: string]: any };

export interface HostTransport {
  readonly kind: 'peer' | 'local';
  start(): void;
  stop(): void;
  send(connId: string, msg: Msg): void;
  connections(): string[];
  onMessage: (connId: string, msg: Msg) => void;
  onConnect: (connId: string) => void;
  onDisconnect: (connId: string) => void;
  onStatus: (status: 'starting' | 'online' | 'offline' | 'error', detail?: string) => void;
}

export interface ClientTransport {
  start(): void;
  stop(): void;
  send(msg: Msg): void;
  onMessage: (msg: Msg) => void;
  onStatus: (status: 'connecting' | 'online' | 'offline' | 'error', detail?: string) => void;
}

export const peerIdFor = (room: string) => `timeless-memories-${room.toUpperCase()}`;
