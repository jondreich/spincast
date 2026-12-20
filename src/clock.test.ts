import { describe, expect, it } from 'vitest';
import { formatClock } from './clock';

describe('formatClock', () => {
  it('formats 12-hour time without a leading zero', () => {
    expect(formatClock(9, 5, false)).toBe('9:05');
    expect(formatClock(13, 30, false)).toBe('1:30');
  });
  it('shows midnight and noon as 12 in 12-hour time', () => {
    expect(formatClock(0, 0, false)).toBe('12:00');
    expect(formatClock(12, 1, false)).toBe('12:01');
  });
  it('formats 24-hour time with a leading zero', () => {
    expect(formatClock(9, 5, true)).toBe('09:05');
    expect(formatClock(0, 0, true)).toBe('00:00');
    expect(formatClock(23, 59, true)).toBe('23:59');
  });
});
