// Calls to webOS system (luna) services. PalmServiceBridge only exists on the TV;
// on a desktop browser every call resolves null.

interface Bridge {
  onservicecallback: ((message: string) => void) | null;
  call(uri: string, params: string): void;
  cancel(): void;
}

declare global {
  interface Window { PalmServiceBridge?: new () => Bridge }
}

export type LunaMessage = Record<string, unknown> & { returnValue?: boolean };

export interface Subscription { cancel(): void }

/** Subscribes to a luna service; returns null when not on webOS. */
export function lunaSubscribe(uri: string, params: object, onMessage: (m: LunaMessage) => void): Subscription | null {
  const Bridge = window.PalmServiceBridge;
  if (!Bridge) return null;
  const bridge = new Bridge();
  bridge.onservicecallback = (raw) => {
    try {
      onMessage(JSON.parse(raw) as LunaMessage);
    } catch (err) {
      console.warn('Spincast: bad luna reply', uri, err);
    }
  };
  bridge.call(uri, JSON.stringify(params));
  return {
    cancel() {
      bridge.onservicecallback = null;
      bridge.cancel();
    },
  };
}

/** One luna call; resolves null when not on webOS, on timeout or on failure. */
export function lunaCall(uri: string, params: object = {}, timeoutMs = 5000): Promise<LunaMessage | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish(null), timeoutMs);
    const sub = lunaSubscribe(uri, params, (m) => finish(m.returnValue === false ? null : m));
    function finish(m: LunaMessage | null) {
      clearTimeout(timer);
      sub?.cancel();
      resolve(m);
    }
    if (!sub) finish(null);
  });
}

interface Interface { state?: string; ipAddress?: string; netmask?: string }

/** The TV's address and netmask, preferring a wired connection. */
export async function networkInfo(): Promise<{ ip: string; netmask: string } | null> {
  const status = await lunaCall('luna://com.webos.service.connectionmanager/getStatus');
  if (!status) return null;
  for (const key of ['wired', 'wifi']) {
    const i = status[key] as Interface | undefined;
    if (i?.state === 'connected' && i.ipAddress && i.netmask) return { ip: i.ipAddress, netmask: i.netmask };
  }
  return null;
}
