// Picks an accent colour from album art: the most common vivid hue, lifted so
// it stays readable on the dark UI. Pure, so it's unit-tested.

export interface Rgb { r: number; g: number; b: number }

const HUE_BINS = 24;
const MIN_SATURATION = 0.25;
const MIN_SHARE = 0.03; // of opaque pixels; less than this and the art counts as grey
const TARGET = { saturation: 0.7, lightness: 0.62 };

interface Hsl { h: number; s: number; l: number }

function toHsl(r: number, g: number, b: number): Hsl {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

function toRgb({ h, s, l }: Hsl): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}

export function hueOf(c: Rgb): number {
  return toHsl(c.r, c.g, c.b).h;
}

/** `data` is RGBA, as from CanvasRenderingContext2D.getImageData. */
export function pickAccent(data: Uint8ClampedArray): Rgb | null {
  const weight = new Array<number>(HUE_BINS).fill(0);
  const hueX = new Array<number>(HUE_BINS).fill(0);
  const hueY = new Array<number>(HUE_BINS).fill(0);
  let opaque = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    opaque++;
    const { h, s, l } = toHsl(data[i], data[i + 1], data[i + 2]);
    if (s < MIN_SATURATION || l < 0.08 || l > 0.92) continue;
    // Vivid mid-tones count most.
    const w = s * (1 - Math.abs(l - 0.5));
    const bin = Math.floor(h / (360 / HUE_BINS)) % HUE_BINS;
    weight[bin] += w;
    hueX[bin] += Math.cos((h * Math.PI) / 180) * w;
    hueY[bin] += Math.sin((h * Math.PI) / 180) * w;
  }
  if (opaque === 0) return null;

  // Score each bin with its neighbours so a hue split across a bin edge still wins.
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < HUE_BINS; i++) {
    const score = weight[i] + 0.5 * (weight[(i + 1) % HUE_BINS] + weight[(i + HUE_BINS - 1) % HUE_BINS]);
    if (score > bestScore) { best = i; bestScore = score; }
  }
  if (best < 0 || weight[best] / opaque < MIN_SHARE * 0.5) return null;

  let h = (Math.atan2(hueY[best], hueX[best]) * 180) / Math.PI;
  if (h < 0) h += 360;
  return toRgb({ h, s: TARGET.saturation, l: TARGET.lightness });
}
