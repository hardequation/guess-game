// Режим «одно устройство»: сети нет вообще, весь ввод на основном экране.
import type { HostTransport } from './types';

export class LocalTransport implements HostTransport {
  readonly kind = 'local' as const;
  onMessage: HostTransport['onMessage'] = () => {};
  onConnect: HostTransport['onConnect'] = () => {};
  onDisconnect: HostTransport['onDisconnect'] = () => {};
  onStatus: HostTransport['onStatus'] = () => {};
  start() { this.onStatus('offline', 'local'); }
  stop() {}
  send() {}
  connections() { return []; }
}
