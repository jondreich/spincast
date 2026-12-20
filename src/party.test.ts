import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaApiError } from './ma-api';
import { DEFAULT_PARTY_TEXT, partyInfo, watchParty, type PartyApi } from './party';

describe('partyInfo', () => {
  it('shows the join link when this player is the party player', () => {
    expect(partyInfo('tv-1', 'tv-1', 'http://h/?join=x', 'Join us!')).toEqual({ url: 'http://h/?join=x', text: 'Join us!' });
  });

  it('falls back to its own caption when the party has none', () => {
    expect(partyInfo('tv-1', 'tv-1', 'http://h/?join=x', '')).toEqual({ url: 'http://h/?join=x', text: DEFAULT_PARTY_TEXT });
  });

  it('shows nothing for another player, or with guest access off', () => {
    expect(partyInfo('kitchen', 'tv-1', 'http://h/?join=x', null)).toBeNull();
    expect(partyInfo('tv-1', 'tv-1', null, null)).toBeNull();
    expect(partyInfo(null, 'tv-1', 'http://h/?join=x', null)).toBeNull();
  });
});

describe('watchParty', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const fakeApi = (answers: Record<string, () => unknown>) => {
    const api: PartyApi & { calls: string[]; closed: boolean } = {
      calls: [],
      closed: false,
      call: async <T,>(command: string) => {
        api.calls.push(command);
        const answer = answers[command];
        if (!answer) throw new MaApiError(1, `Invalid command: ${command}`);
        return answer() as T;
      },
      close: () => {
        api.closed = true;
      },
    };
    return api;
  };

  it('reports the party, then only changes', async () => {
    let partyPlayer = 'tv-1';
    const api = fakeApi({
      'party/player': () => partyPlayer,
      'party/url': () => 'http://h/?join=x',
      'party/config': () => ({ qr_text: 'Scan me' }),
    });
    const onChange = vi.fn();
    const watcher = watchParty({
      apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => 'tv-1', onChange, onSignInLost: vi.fn(),
      open: async () => api,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(onChange).toHaveBeenLastCalledWith({ url: 'http://h/?join=x', text: 'Scan me' });

    await vi.advanceTimersByTimeAsync(20_000);
    expect(onChange).toHaveBeenCalledTimes(1);

    partyPlayer = 'kitchen';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onChange).toHaveBeenLastCalledWith(null);
    watcher.stop();
    expect(api.closed).toBe(true);
  });

  it('treats a server without the party plugin as no party', async () => {
    const onChange = vi.fn();
    watchParty({
      apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => 'tv-1', onChange, onSignInLost: vi.fn(),
      open: async () => fakeApi({}),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(onChange).not.toHaveBeenCalled(); // starts as "no party", nothing changed
  });

  it('stops and reports a revoked or expired sign-in', async () => {
    const onSignInLost = vi.fn();
    const open = vi.fn(async () => {
      throw new MaApiError(23, 'The access token is invalid or has expired.');
    });
    watchParty({ apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => 'tv-1', onChange: vi.fn(), onSignInLost, open });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onSignInLost).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
  });

  it('reconnects after the connection drops', async () => {
    const first = fakeApi({ 'party/player': () => 'tv-1', 'party/url': () => 'http://h/?join=x', 'party/config': () => ({}) });
    const second = fakeApi({ 'party/player': () => 'tv-1', 'party/url': () => 'http://h/?join=y', 'party/config': () => ({}) });
    const open = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const onChange = vi.fn();
    watchParty({ apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => 'tv-1', onChange, onSignInLost: vi.fn(), open });
    await vi.advanceTimersByTimeAsync(0);
    first.closed = true;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(open).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({ url: 'http://h/?join=y', text: DEFAULT_PARTY_TEXT });
  });

  it('hides the code while the server is unreachable', async () => {
    let reachable = true;
    const api = fakeApi({ 'party/player': () => 'tv-1', 'party/url': () => 'http://h/?join=x', 'party/config': () => ({}) });
    const onChange = vi.fn();
    watchParty({
      apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => 'tv-1', onChange, onSignInLost: vi.fn(),
      open: async () => {
        if (!reachable) throw new Error("Can't reach");
        api.closed = false;
        return api;
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    reachable = false;
    api.closed = true;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('waits for the player to have an id', async () => {
    let id: string | null = null;
    const api = fakeApi({ 'party/player': () => 'tv-1', 'party/url': () => 'http://h/?join=x', 'party/config': () => ({}) });
    const onChange = vi.fn();
    watchParty({ apiUrl: 'ws://h:8095/ws', token: 't', clientId: () => id, onChange, onSignInLost: vi.fn(), open: async () => api });
    await vi.advanceTimersByTimeAsync(0);
    expect(api.calls).toEqual([]);
    id = 'tv-1';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onChange).toHaveBeenLastCalledWith({ url: 'http://h/?join=x', text: DEFAULT_PARTY_TEXT });
  });
});
