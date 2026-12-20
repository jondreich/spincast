import { describe, expect, it } from 'vitest';
import { hueOf, pickAccent } from './accent';

/** RGBA pixel data: `count` pixels of each colour. */
function pixels(...runs: [number, number, number, number][]): Uint8ClampedArray {
  const out: number[] = [];
  for (const [r, g, b, count] of runs) for (let i = 0; i < count; i++) out.push(r, g, b, 255);
  return new Uint8ClampedArray(out);
}

describe('pickAccent', () => {
  it('returns null for greyscale art', () => {
    expect(pickAccent(pixels([20, 20, 20, 50], [200, 200, 200, 50]))).toBeNull();
  });
  it('picks the dominant vivid hue', () => {
    const c = pickAccent(pixels([30, 80, 220, 60], [220, 40, 40, 10], [128, 128, 128, 200]))!;
    expect(hueOf(c)).toBeGreaterThan(200);
    expect(hueOf(c)).toBeLessThan(240);
  });
  it('brightens dark colours so they read on the dark background', () => {
    const c = pickAccent(pixels([60, 10, 10, 100]))!;
    expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(200);
    expect(hueOf(c) < 15 || hueOf(c) > 345).toBe(true);
  });
  it('ignores transparent pixels', () => {
    const data = pixels([0, 200, 0, 100]);
    for (let i = 3; i < data.length; i += 4) data[i] = 0;
    expect(pickAccent(data)).toBeNull();
  });
});
