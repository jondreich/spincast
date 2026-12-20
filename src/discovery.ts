// Finds a Sendspin server on the TV's subnet by trying each address in turn.
import { DEFAULT_PATH, DEFAULT_PORT } from './settings';

const PROBE_TIMEOUT_MS = 1500;
const CONCURRENCY = 32;

function parseIp(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255) return null;
    n = n * 256 + Number(p);
  }
  return n;
}

const formatIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

/** Host addresses on the TV's subnet (at most the /24 around it), without its own. */
export function subnetHosts(ip: string, netmask: string): string[] {
  const self = parseIp(ip);
  let mask = parseIp(netmask);
  if (self === null || mask === null || mask === 0) return [];
  mask = (mask | 0xffffff00) >>> 0; // no wider than /24: a bigger scan takes too long
  const network = (self & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const hosts: string[] = [];
  for (let n = network + 1; n < broadcast; n++) if (n !== self) hosts.push(formatIp(n));
  return hosts;
}

/** Runs `probe` over `items`, `limit` at a time; resolves with the first accepted item, or null. */
export async function findFirst<T>(items: T[], probe: (item: T) => Promise<boolean>, limit: number): Promise<T | null> {
  let next = 0;
  let found: T | null = null;
  const worker = async () => {
    while (found === null && next < items.length) {
      const item = items[next++];
      if ((await probe(item)) && found === null) found = item;
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return found;
}

/** True if a Sendspin server accepts a WebSocket at `host`. */
export function probeSendspin(host: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(`ws://${host}:${DEFAULT_PORT}${DEFAULT_PATH}`);
    } catch {
      resolve(false);
      return;
    }
    const done = (ok: boolean) => {
      clearTimeout(timer);
      ws.onopen = ws.onerror = null;
      try { ws.close(); } catch { /* already closed */ }
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), timeoutMs);
    ws.onopen = () => done(true);
    ws.onerror = () => done(false);
  });
}

/** Scans the subnet for a Sendspin server; resolves with its host or null. */
export function discoverServer(ip: string, netmask: string): Promise<string | null> {
  return findFirst(subnetHosts(ip, netmask), (h) => probeSendspin(h), CONCURRENCY);
}
