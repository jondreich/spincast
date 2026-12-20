// A small client for the Music Assistant WebSocket API (not Sendspin). The player
// itself never needs it; it is only used for extras such as the party QR code.

export const API_PORT = 8095;
const CALL_TIMEOUT_MS = 10_000;

/** What MaApi needs from a WebSocket, so tests can pass a fake. */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;

/** An error the server sent back, with its numeric code (20 = sign-in needed, 23 = bad token). */
export class MaApiError extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
    this.name = 'MaApiError';
  }
}

export const AUTH_REQUIRED = 20;
export const INVALID_TOKEN = 23;

/** The API address on the same host as the Sendspin server. */
export function apiUrlFor(sendspinUrl: string): string {
  const url = new URL(sendspinUrl);
  return `${url.protocol}//${url.hostname}:${API_PORT}/ws`;
}

interface Pending {
  resolve(value: unknown): void;
  reject(err: Error): void;
  timer: ReturnType<typeof setTimeout>;
  partial: unknown[] | null;
}

interface ResultMessage {
  message_id?: string;
  result?: unknown;
  partial?: boolean;
  error_code?: number;
  details?: string;
}

export interface OpenOptions {
  token?: string;
  createSocket?: SocketFactory;
  timeoutMs?: number;
}

export class MaApi {
  private readonly pending = new Map<string, Pending>();
  private nextId = 1;
  private isClosed = false;

  private constructor(private readonly socket: SocketLike, private readonly timeoutMs: number) {
    socket.onmessage = (e) => this.handle(e.data);
    socket.onclose = () => this.shutDown();
    socket.onerror = () => this.socket.close();
  }

  /** Connects, and signs in when a token is given. Rejects if either fails. */
  static async open(url: string, opts: OpenOptions = {}): Promise<MaApi> {
    const socket = (opts.createSocket ?? ((u) => new WebSocket(u) as unknown as SocketLike))(url);
    const timeoutMs = opts.timeoutMs ?? CALL_TIMEOUT_MS;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => fail(new Error('Connection timed out')), timeoutMs);
      const fail = (err: Error) => {
        clearTimeout(timer);
        socket.onopen = socket.onclose = socket.onerror = null;
        socket.close();
        reject(err);
      };
      socket.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      socket.onerror = () => fail(new Error(`Can't reach ${url}`));
      socket.onclose = () => fail(new Error(`Can't reach ${url}`));
    });
    const api = new MaApi(socket, timeoutMs);
    if (opts.token) {
      try {
        await api.call('auth', { token: opts.token });
      } catch (err) {
        api.close();
        throw err;
      }
    }
    return api;
  }

  get closed(): boolean {
    return this.isClosed;
  }

  call<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
    if (this.isClosed) return Promise.reject(new Error('Connection closed'));
    const id = String(this.nextId++);
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${command} timed out`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer, partial: null });
      this.socket.send(JSON.stringify({ message_id: id, command, args }));
    });
  }

  close(): void {
    if (!this.isClosed) this.socket.close();
    this.shutDown();
  }

  private handle(data: unknown): void {
    let msg: ResultMessage;
    try {
      msg = JSON.parse(String(data)) as ResultMessage;
    } catch {
      return;
    }
    // Events and the server info message carry no message_id of ours.
    const entry = msg.message_id === undefined ? undefined : this.pending.get(msg.message_id);
    if (!entry || msg.message_id === undefined) return;
    if (msg.error_code !== undefined) {
      this.settle(msg.message_id, entry);
      entry.reject(new MaApiError(msg.error_code, msg.details ?? `Error ${msg.error_code}`));
      return;
    }
    if (msg.partial && Array.isArray(msg.result)) {
      entry.partial = [...(entry.partial ?? []), ...(msg.result as unknown[])];
      return;
    }
    this.settle(msg.message_id, entry);
    entry.resolve(entry.partial && Array.isArray(msg.result) ? [...entry.partial, ...(msg.result as unknown[])] : msg.result);
  }

  private settle(id: string, entry: Pending): void {
    clearTimeout(entry.timer);
    this.pending.delete(id);
  }

  private shutDown(): void {
    this.isClosed = true;
    for (const [id, entry] of this.pending) {
      this.settle(id, entry);
      entry.reject(new Error('Connection closed'));
    }
  }
}

interface LoginResult {
  success: boolean;
  access_token?: string;
  error?: string;
}

/**
 * Signs in with a Music Assistant username and password and returns a long-lived
 * token (valid for a year). The password is not kept anywhere.
 */
export async function signIn(
  apiUrl: string, username: string, password: string, deviceName: string, createSocket?: SocketFactory,
): Promise<string> {
  const api = await MaApi.open(apiUrl, { createSocket });
  try {
    const login = await api.call<LoginResult>('auth/login', { username, password, device_name: deviceName });
    if (!login.success || !login.access_token) throw new Error(login.error ?? 'Sign-in failed');
    await api.call('auth', { token: login.access_token });
    const token = await api.call<string>('auth/token/create', { name: deviceName });
    // Revoke the short-lived session the login made; the long-lived token replaces it.
    await api.call('auth/logout').catch(() => undefined);
    return token;
  } finally {
    api.close();
  }
}

/** Revokes a token, for signing out. Best effort: never rejects. */
export async function revokeToken(apiUrl: string, token: string, createSocket?: SocketFactory): Promise<void> {
  try {
    const api = await MaApi.open(apiUrl, { token, createSocket });
    await api.call('auth/logout').catch(() => undefined);
    api.close();
  } catch {
    // Unreachable, or already revoked or expired.
  }
}
