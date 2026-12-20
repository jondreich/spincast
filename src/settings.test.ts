import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYER_NAME, loadSettings, normalizeServerAddress, saveSettings, serverLabel,
  type KeyValueStore,
} from './settings';

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('normalizeServerAddress', () => {
  it('turns a bare IP into the default Sendspin URL', () => {
    expect(normalizeServerAddress('192.168.0.101')).toEqual({ ok: true, url: 'ws://192.168.0.101:8927/sendspin' });
  });
  it('turns a hostname into the default Sendspin URL', () => {
    expect(normalizeServerAddress('homeassistant.local')).toEqual({ ok: true, url: 'ws://homeassistant.local:8927/sendspin' });
  });
  it('keeps an explicit port', () => {
    expect(normalizeServerAddress('192.168.0.101:9000')).toEqual({ ok: true, url: 'ws://192.168.0.101:9000/sendspin' });
  });
  it('keeps an explicit path', () => {
    expect(normalizeServerAddress('host:8095/sendspin')).toEqual({ ok: true, url: 'ws://host:8095/sendspin' });
  });
  it('keeps a full ws:// or wss:// URL as is', () => {
    expect(normalizeServerAddress(' ws://host:1234/x ')).toEqual({ ok: true, url: 'ws://host:1234/x' });
    expect(normalizeServerAddress('wss://host/sendspin')).toEqual({ ok: true, url: 'wss://host/sendspin' });
  });
  it('rejects empty input', () => {
    expect(normalizeServerAddress('   ')).toEqual({ ok: false, error: 'Enter the Music Assistant server address' });
  });
  it('rejects other URL schemes', () => {
    expect(normalizeServerAddress('http://host:8095')).toEqual({ ok: false, error: 'Use a ws:// address, or just the host name or IP' });
  });
  it('rejects unparseable input', () => {
    expect(normalizeServerAddress('not a host')).toEqual({ ok: false, error: '"not a host" isn\'t a valid address' });
  });
});

describe('serverLabel', () => {
  it('shows host and port', () => {
    expect(serverLabel('ws://192.168.0.101:8927/sendspin')).toBe('192.168.0.101:8927');
  });
});

describe('settings persistence', () => {
  it('returns null when nothing is saved', () => {
    expect(loadSettings(memoryStore())).toBeNull();
  });
  it('round-trips saved settings', () => {
    const store = memoryStore();
    saveSettings({ serverUrl: 'ws://h:8927/sendspin', playerName: 'Lounge' }, store);
    expect(loadSettings(store)).toEqual({ serverUrl: 'ws://h:8927/sendspin', playerName: 'Lounge' });
  });
  it('keeps the Music Assistant sign-in', () => {
    const store = memoryStore();
    const saved = { serverUrl: 'ws://h:8927/sendspin', playerName: 'TV', account: { username: 'jo', token: 'tok' } };
    saveSettings(saved, store);
    expect(loadSettings(store)).toEqual(saved);
  });
  it('fills in a missing player name and ignores junk', () => {
    const store = memoryStore();
    store.setItem('spincast.settings', JSON.stringify({ serverUrl: 'ws://h:8927/sendspin' }));
    expect(loadSettings(store)).toEqual({ serverUrl: 'ws://h:8927/sendspin', playerName: DEFAULT_PLAYER_NAME });
    store.setItem('spincast.settings', JSON.stringify({ serverUrl: 'ws://h:8927/sendspin', account: { token: 5 } }));
    expect(loadSettings(store)).toEqual({ serverUrl: 'ws://h:8927/sendspin', playerName: DEFAULT_PLAYER_NAME });
    store.setItem('spincast.settings', '{not json');
    expect(loadSettings(store)).toBeNull();
  });
});
