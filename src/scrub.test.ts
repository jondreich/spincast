import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clampOffset, createScrubber, HOLD_MS, scrubOffset } from './scrub';

describe('scrubOffset', () => {
  it('moves 20 s per second for the first 2 s, then 60 s per second', () => {
    expect(scrubOffset(0, 1)).toBe(0);
    expect(scrubOffset(1000, 1)).toBe(20_000);
    expect(scrubOffset(2000, -1)).toBe(-40_000);
    expect(scrubOffset(3000, 1)).toBe(100_000);
  });
  it('rounds to whole seconds', () => {
    expect(scrubOffset(1234, 1) % 1000).toBe(0);
  });
});

describe('clampOffset', () => {
  it('stops at the start of the track', () => {
    expect(clampOffset(30_000, -60_000, 200_000)).toBe(-30_000);
  });
  it('stops a second before the end when the duration is known', () => {
    expect(clampOffset(30_000, 500_000, 200_000)).toBe(169_000);
  });
  it('does not limit forward seeks when the duration is unknown', () => {
    expect(clampOffset(30_000, 500_000, 0)).toBe(500_000);
  });
});

describe('createScrubber', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const calls: string[] = [];
    const s = createScrubber({
      onTap: (dir) => calls.push(`tap ${dir}`),
      onPreview: (offset) => calls.push(`preview ${offset}`),
      onCommit: (offset) => calls.push(`commit ${offset}`),
    });
    return { s, calls };
  };

  it('a short press is a tap', () => {
    const { s, calls } = setup();
    s.down(1);
    vi.advanceTimersByTime(HOLD_MS - 10);
    s.up();
    expect(calls).toEqual(['tap 1']);
  });

  it('a hold previews and commits the offset on release', () => {
    const { s, calls } = setup();
    s.down(-1);
    vi.advanceTimersByTime(HOLD_MS + 1000);
    s.up();
    expect(calls[0]).toBe('preview 0');
    expect(calls.at(-2)).toBe('preview -20000');
    expect(calls.at(-1)).toBe('commit -20000');
  });

  it('ignores a second key while one is held, and up() with nothing held', () => {
    const { s, calls } = setup();
    s.up();
    s.down(1);
    s.down(-1);
    s.up();
    expect(calls).toEqual(['tap 1']);
  });

  it('cancel() drops a hold without committing', () => {
    const { s, calls } = setup();
    s.down(1);
    vi.advanceTimersByTime(HOLD_MS + 500);
    s.cancel();
    s.up();
    expect(calls.some((c) => c.startsWith('commit') || c.startsWith('tap'))).toBe(false);
  });
});
