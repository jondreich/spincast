// Server address and player name, saved on the TV.
export interface Settings {
  serverUrl: string;
  playerName: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_PLAYER_NAME = 'Spincast TV';
export const DEFAULT_PORT = 8927;
export const DEFAULT_PATH = '/sendspin';
const STORAGE_KEY = 'spincast.settings';

export type NormalizeResult = { ok: true; url: string } | { ok: false; error: string };

/** Turns what the user typed into a Sendspin WebSocket URL. */
export function normalizeServerAddress(input: string): NormalizeResult {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Enter the Music Assistant server address' };

  if (/^wss?:\/\//i.test(raw)) {
    return isValidUrl(raw) ? { ok: true, url: raw } : invalid(raw);
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    return { ok: false, error: 'Use a ws:// address, or just the host name or IP' };
  }

  let url: URL;
  try {
    url = new URL(`ws://${raw}`);
  } catch {
    return invalid(raw);
  }
  if (!url.hostname) return invalid(raw);
  const port = url.port || String(DEFAULT_PORT);
  const path = url.pathname === '/' ? DEFAULT_PATH : url.pathname;
  return { ok: true, url: `ws://${url.hostname}:${port}${path}` };
}

/** "host:port" for messages. */
export function serverLabel(serverUrl: string): string {
  try {
    return new URL(serverUrl).host;
  } catch {
    return serverUrl;
  }
}

export function loadSettings(store: KeyValueStore = localStorage): Settings | null {
  const raw = store.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    if (typeof parsed.serverUrl !== 'string' || !parsed.serverUrl) return null;
    const playerName = typeof parsed.playerName === 'string' && parsed.playerName.trim()
      ? parsed.playerName
      : DEFAULT_PLAYER_NAME;
    return { serverUrl: parsed.serverUrl, playerName };
  } catch {
    return null;
  }
}

export function saveSettings(settings: Settings, store: KeyValueStore = localStorage): void {
  store.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function isValidUrl(raw: string): boolean {
  try {
    return Boolean(new URL(raw).hostname);
  } catch {
    return false;
  }
}

function invalid(raw: string): NormalizeResult {
  return { ok: false, error: `"${raw}" isn't a valid address` };
}
