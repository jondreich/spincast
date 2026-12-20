import { describe, expect, it } from 'vitest';
import { apiUrlFor, MaApi, MaApiError, revokeToken, signIn, type SocketLike } from './ma-api';

/** A socket that answers each command with `respond`, after the server's info message. */
class FakeSocket implements SocketLike {
  static last: FakeSocket;
  sent: { message_id: string; command: string; args?: Record<string, unknown> }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string, private readonly respond: (command: string, args: Record<string, unknown>) => unknown) {
    FakeSocket.last = this;
    queueMicrotask(() => {
      this.onopen?.();
      this.push({ server_id: 'x', server_version: '2.11.0' });
    });
  }

  send(data: string): void {
    const msg = JSON.parse(data) as FakeSocket['sent'][number];
    this.sent.push(msg);
    const reply = this.respond(msg.command, msg.args ?? {});
    if (reply === undefined) return; // never answers
    queueMicrotask(() => this.push({ message_id: msg.message_id, ...(reply as object) }));
  }

  close(): void {
    this.closed = true;
    this.onclose?.();
  }

  push(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

const factory = (respond: (command: string, args: Record<string, unknown>) => unknown) =>
  (url: string) => new FakeSocket(url, respond);

describe('apiUrlFor', () => {
  it('uses the API port on the same host as the Sendspin server', () => {
    expect(apiUrlFor('ws://192.168.0.101:8927/sendspin')).toBe('ws://192.168.0.101:8095/ws');
    expect(apiUrlFor('wss://music.local:443/sendspin')).toBe('wss://music.local:8095/ws');
  });
});

describe('MaApi', () => {
  it('sends commands and resolves their results', async () => {
    const api = await MaApi.open('ws://h:8095/ws', {
      createSocket: factory((command) => (command === 'party/url' ? { result: 'http://h/?join=abc' } : { result: null })),
    });
    await expect(api.call('party/url')).resolves.toBe('http://h/?join=abc');
    expect(FakeSocket.last.sent[0]).toMatchObject({ command: 'party/url', args: {} });
  });

  it('authenticates with the token before anything else', async () => {
    const api = await MaApi.open('ws://h:8095/ws', {
      token: 'tok',
      createSocket: factory(() => ({ result: { authenticated: true } })),
    });
    expect(FakeSocket.last.sent[0]).toMatchObject({ command: 'auth', args: { token: 'tok' } });
    api.close();
    expect(FakeSocket.last.closed).toBe(true);
  });

  it('rejects with the server error code', async () => {
    const open = MaApi.open('ws://h:8095/ws', {
      token: 'bad',
      createSocket: factory(() => ({ error_code: 23, details: 'The access token is invalid or has expired.' })),
    });
    await expect(open).rejects.toMatchObject({ code: 23, message: 'The access token is invalid or has expired.' });
    await expect(open).rejects.toBeInstanceOf(MaApiError);
  });

  it('joins partial list results', async () => {
    const api = await MaApi.open('ws://h:8095/ws', { createSocket: factory(() => undefined) });
    const result = api.call('players/all');
    const id = FakeSocket.last.sent[0].message_id;
    FakeSocket.last.push({ message_id: id, result: [1, 2], partial: true });
    FakeSocket.last.push({ message_id: id, result: [3], partial: false });
    await expect(result).resolves.toEqual([1, 2, 3]);
  });

  it('fails pending calls when the connection drops', async () => {
    const api = await MaApi.open('ws://h:8095/ws', { createSocket: factory(() => undefined) });
    const result = api.call('party/url');
    FakeSocket.last.close();
    await expect(result).rejects.toThrow('closed');
    expect(api.closed).toBe(true);
  });

  it('times out a call the server never answers', async () => {
    const api = await MaApi.open('ws://h:8095/ws', { createSocket: factory(() => undefined), timeoutMs: 10 });
    await expect(api.call('party/url')).rejects.toThrow('timed out');
  });
});

describe('signIn', () => {
  it('logs in, then trades the session for a long-lived token', async () => {
    const token = await signIn('ws://h:8095/ws', 'jo', 'pw', 'Spincast TV', factory((command, args) => {
      if (command === 'auth/login') {
        return args.username === 'jo' && args.password === 'pw'
          ? { result: { success: true, access_token: 'short', user: { username: 'jo' } } }
          : { result: { success: false, error: 'Login failed.' } };
      }
      if (command === 'auth') return { result: { authenticated: true } };
      if (command === 'auth/token/create') return { result: `long-for-${String(args.name)}` };
      if (command === 'auth/logout') return { result: null };
      return { error_code: 1, details: 'unexpected' };
    }));
    expect(token).toBe('long-for-Spincast TV');
    expect(FakeSocket.last.sent.map((m) => m.command)).toEqual(['auth/login', 'auth', 'auth/token/create', 'auth/logout']);
    expect(FakeSocket.last.closed).toBe(true);
  });

  it('reports a failed login with the server message', async () => {
    await expect(signIn('ws://h:8095/ws', 'jo', 'nope', 'TV', factory(() => (
      { result: { success: false, error: 'Login failed. Please check your credentials and try again.' } }
    )))).rejects.toThrow('Login failed. Please check your credentials and try again.');
  });
});

describe('revokeToken', () => {
  it('signs in with the token and logs it out', async () => {
    await revokeToken('ws://h:8095/ws', 'old', factory(() => ({ result: null })));
    expect(FakeSocket.last.sent.map((m) => [m.command, m.args])).toEqual([['auth', { token: 'old' }], ['auth/logout', {}]]);
    expect(FakeSocket.last.closed).toBe(true);
  });

  it('ignores a token that is already invalid', async () => {
    await expect(revokeToken('ws://h:8095/ws', 'gone', factory(() => ({ error_code: 23, details: 'invalid' })))).resolves.toBeUndefined();
  });
});
