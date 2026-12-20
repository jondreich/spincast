import { describe, expect, it } from 'vitest';
import { formatTime, positionAt } from './progress';

describe('positionAt', () => {
  const p = { progressMs: 10_000, progressAt: 1_000, durationMs: 60_000, speed: 1 };
  it('advances with elapsed time at playback speed', () => {
    expect(positionAt(p, 3_500)).toBe(12_500);
  });
  it('stays put when paused (speed 0)', () => {
    expect(positionAt({ ...p, speed: 0 }, 9_000)).toBe(10_000);
  });
  it('clamps to the duration', () => {
    expect(positionAt(p, 1_000_000)).toBe(60_000);
  });
  it('does not clamp when the duration is unknown (0)', () => {
    expect(positionAt({ ...p, durationMs: 0 }, 101_000)).toBe(110_000);
  });
});

describe('formatTime', () => {
  it('formats minutes and seconds', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65_400)).toBe('1:05');
  });
  it('formats hours', () => {
    expect(formatTime(3_725_000)).toBe('1:02:05');
  });
  it('treats negative and non-finite values as zero', () => {
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
  });
});
