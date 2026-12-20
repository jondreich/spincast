import { describe, expect, it } from 'vitest';
import { initialAppState, mapSnapshot, type PlayerSnapshot } from './app-state';

const snapshot = (over: Partial<PlayerSnapshot> = {}): PlayerSnapshot => ({
  isPlaying: true,
  volume: 40,
  muted: false,
  serverState: {
    metadata: { title: 'Song', artist: 'Artist', album: 'Album', artwork_url: 'http://art/1.jpg' },
    controller: { supported_commands: ['play', 'pause', 'next'], volume: 70, muted: false, repeat: 'all', shuffle: true },
  },
  groupState: { playback_state: 'playing', group_name: 'Living room' },
  trackProgress: { positionMs: 5_000, durationMs: 200_000, playbackSpeed: 1 },
  ...over,
});

describe('mapSnapshot', () => {
  it('maps track, playback, controller and local volume', () => {
    expect(mapSnapshot(snapshot(), 123)).toEqual({
      playing: true,
      groupName: 'Living room',
      track: {
        title: 'Song', artist: 'Artist', album: 'Album', artworkUrl: 'http://art/1.jpg',
        durationMs: 200_000, progressMs: 5_000, progressAt: 123, speed: 1,
      },
      shuffle: true,
      repeat: 'all',
      volume: 40,
      muted: false,
      commands: ['play', 'pause', 'next'],
    });
  });

  it('has no track when metadata has no title or artist', () => {
    const s = snapshot({ serverState: { metadata: {} } });
    expect(mapSnapshot(s, 0).track).toBeUndefined();
  });

  it('treats a stopped group as not playing', () => {
    const s = snapshot({ groupState: { playback_state: 'stopped' } });
    expect(mapSnapshot(s, 0).playing).toBe(false);
  });

  it('defaults controller fields when the controller role is absent', () => {
    const s = snapshot({ serverState: {} });
    const m = mapSnapshot(s, 0);
    expect(m.commands).toEqual([]);
    expect(m.shuffle).toBe(false);
    expect(m.repeat).toBe('off');
  });

  it('uses zero progress when the library has none', () => {
    const s = snapshot({ trackProgress: null });
    expect(mapSnapshot(s, 7).track).toMatchObject({ durationMs: 0, progressMs: 0, progressAt: 7, speed: 0 });
  });
});

describe('initialAppState', () => {
  it('starts idle with the server label and a locked audio flag off', () => {
    const s = initialAppState('h:8927', 50);
    expect(s).toMatchObject({ connection: 'idle', serverLabel: 'h:8927', audioLocked: false, playing: false, volume: 50, commands: [] });
  });
});
