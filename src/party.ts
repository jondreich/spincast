// Watches Music Assistant's Party plugin. While guest access is on and this TV is
// the party player, the join link is reported so the screen can show it as a QR code.
import { AUTH_REQUIRED, INVALID_TOKEN, MaApi, MaApiError } from './ma-api';

export const PARTY_POLL_MS = 20_000;
export const DEFAULT_PARTY_TEXT = 'Scan to join the party';

export interface PartyInfo {
  url: string;
  text: string;
}

/** The part of MaApi the watcher uses. */
export interface PartyApi {
  readonly closed: boolean;
  call<T = unknown>(command: string, args?: Record<string, unknown>): Promise<T>;
  close(): void;
}

export function partyInfo(
  partyPlayer: string | null, clientId: string, url: string | null, qrText: string | null | undefined,
): PartyInfo | null {
  if (!url || !partyPlayer || partyPlayer !== clientId) return null;
  return { url, text: qrText?.trim() || DEFAULT_PARTY_TEXT };
}

export interface PartyWatcherOptions {
  apiUrl: string;
  token: string;
  /** This player's Sendspin client id, which Music Assistant uses as its player id. */
  clientId: () => string | null;
  onChange: (info: PartyInfo | null) => void;
  /** The token was revoked or expired; the watcher has stopped. */
  onSignInLost: () => void;
  open?: (url: string, token: string) => Promise<PartyApi>;
  pollMs?: number;
}

export function watchParty(opts: PartyWatcherOptions): { stop(): void } {
  const open = opts.open ?? ((url, token) => MaApi.open(url, { token }));
  let api: PartyApi | null = null;
  let current: PartyInfo | null = null;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const report = (info: PartyInfo | null) => {
    if (info?.url === current?.url && info?.text === current?.text) return;
    current = info;
    opts.onChange(info);
  };

  const check = async (): Promise<PartyInfo | null> => {
    const clientId = opts.clientId();
    if (!clientId) return null;
    if (!api || api.closed) api = await open(opts.apiUrl, opts.token);
    let partyPlayer: string | null;
    try {
      partyPlayer = await api.call<string | null>('party/player');
    } catch (err) {
      // Not signed-in trouble: most likely the Party plugin isn't installed.
      if (err instanceof MaApiError && !isSignInError(err)) return null;
      throw err;
    }
    if (partyPlayer !== clientId) return null;
    const url = await api.call<string | null>('party/url');
    if (!url) return null;
    const config = await api.call<{ qr_text?: string | null }>('party/config').catch(() => null);
    return partyInfo(partyPlayer, clientId, url, config?.qr_text);
  };

  const poll = async () => {
    try {
      const info = await check();
      if (!stopped) report(info);
    } catch (err) {
      if (stopped) return;
      if (err instanceof MaApiError && isSignInError(err)) {
        stop();
        report(null);
        opts.onSignInLost();
        return;
      }
      // Unreachable or timed out: hide the code, a guest couldn't join anyway.
      api?.close();
      api = null;
      report(null);
    }
    if (!stopped) timer = setTimeout(() => void poll(), opts.pollMs ?? PARTY_POLL_MS);
  };

  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    api?.close();
    api = null;
  };

  void poll();
  return { stop };
}

function isSignInError(err: MaApiError): boolean {
  return err.code === AUTH_REQUIRED || err.code === INVALID_TOKEN;
}
