import { describe, expect, it } from 'vitest';
import { BACK_EXIT_WINDOW_MS, nowPlayingAction, type ControlsState } from './controls';
import { KEYS } from './keys';

const ALL = ['play', 'pause', 'next', 'previous', 'shuffle', 'unshuffle', 'repeat_off', 'repeat_one', 'repeat_all', 'seek_relative'];
const state = (over: Partial<ControlsState> = {}): ControlsState => ({
  playing: false, commands: ALL, shuffle: false, repeat: 'off', ...over,
});
const act = (key: number, s = state(), lastBackAt: number | null = null, now = 10_000) =>
  nowPlayingAction(key, s, lastBackAt, now);

describe('nowPlayingAction', () => {
  it('OK toggles play and pause', () => {
    expect(act(KEYS.ENTER)).toEqual({ type: 'command', command: 'play' });
    expect(act(KEYS.ENTER, state({ playing: true }))).toEqual({ type: 'command', command: 'pause' });
  });
  it('Play and Pause keys send their own command', () => {
    expect(act(KEYS.PLAY, state({ playing: true }))).toEqual({ type: 'command', command: 'play' });
    expect(act(KEYS.PAUSE)).toEqual({ type: 'command', command: 'pause' });
  });
  it('Left and Right change track', () => {
    expect(act(KEYS.LEFT)).toEqual({ type: 'command', command: 'previous' });
    expect(act(KEYS.RIGHT)).toEqual({ type: 'command', command: 'next' });
  });
  it('Rewind and Fast-forward seek 10 s', () => {
    expect(act(KEYS.REWIND)).toEqual({ type: 'command', command: 'seek_relative', params: { offset_ms: -10_000 } });
    expect(act(KEYS.FAST_FORWARD)).toEqual({ type: 'command', command: 'seek_relative', params: { offset_ms: 10_000 } });
  });
  it('Up and Down change app volume', () => {
    expect(act(KEYS.UP)).toEqual({ type: 'volume', delta: 5 });
    expect(act(KEYS.DOWN)).toEqual({ type: 'volume', delta: -5 });
  });
  it('Red toggles shuffle', () => {
    expect(act(KEYS.RED)).toEqual({ type: 'command', command: 'shuffle', notice: 'Shuffle on' });
    expect(act(KEYS.RED, state({ shuffle: true }))).toEqual({ type: 'command', command: 'unshuffle', notice: 'Shuffle off' });
  });
  it('Green cycles repeat off -> all -> one -> off', () => {
    expect(act(KEYS.GREEN)).toEqual({ type: 'command', command: 'repeat_all', notice: 'Repeat all' });
    expect(act(KEYS.GREEN, state({ repeat: 'all' }))).toEqual({ type: 'command', command: 'repeat_one', notice: 'Repeat one' });
    expect(act(KEYS.GREEN, state({ repeat: 'one' }))).toEqual({ type: 'command', command: 'repeat_off', notice: 'Repeat off' });
  });
  it('Yellow toggles mute and Blue opens settings', () => {
    expect(act(KEYS.YELLOW)).toEqual({ type: 'toggle-mute' });
    expect(act(KEYS.BLUE)).toEqual({ type: 'open-settings' });
  });
  it('unavailable commands become a notice', () => {
    expect(act(KEYS.RIGHT, state({ commands: ['play'] }))).toEqual({ type: 'notice', text: 'Not available' });
  });
  it('Back asks for confirmation, then exits within the window', () => {
    expect(act(KEYS.BACK)).toEqual({ type: 'confirm-exit' });
    expect(act(KEYS.BACK, state(), 9_000, 9_000 + BACK_EXIT_WINDOW_MS)).toEqual({ type: 'exit' });
    expect(act(KEYS.BACK, state(), 9_000, 9_001 + BACK_EXIT_WINDOW_MS)).toEqual({ type: 'confirm-exit' });
    expect(act(KEYS.ESCAPE)).toEqual({ type: 'confirm-exit' });
  });
  it('Info shows the key hints', () => {
    expect(act(KEYS.INFO)).toEqual({ type: 'show-hints' });
  });
  it('ignores other keys', () => {
    expect(act(65)).toEqual({ type: 'none' });
  });
});
