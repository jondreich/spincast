import { describe, expect, it } from 'vitest';
import { driftPosition } from './ambient';

const area = { x: 96, y: 54, width: 1728, height: 972 };

describe('driftPosition', () => {
  it('keeps the box inside the area at the extremes of the random range', () => {
    expect(driftPosition(area, { width: 1000, height: 400 }, () => 0)).toEqual({ x: 96, y: 54 });
    expect(driftPosition(area, { width: 1000, height: 400 }, () => 0.999999)).toEqual({ x: 824, y: 626 });
  });
  it('pins the box to the area start when it is larger than the area', () => {
    expect(driftPosition(area, { width: 2000, height: 1200 }, () => 0.5)).toEqual({ x: 96, y: 54 });
  });
  it('returns whole pixels', () => {
    const p = driftPosition(area, { width: 1001, height: 401 }, () => 0.333);
    expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
  });
});
