// Ambient mode: after a while with no key presses the now-playing screen gives
// way to a dim, drifting card (art, title, clock) so nothing burns into an OLED.

export const AMBIENT_AFTER_MS = 3 * 60_000;
export const DRIFT_EVERY_MS = 45_000;

export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }

/** A random top-left position that keeps a `box` fully inside `area`. */
export function driftPosition(area: Rect, box: Size, random: () => number = Math.random): { x: number; y: number } {
  const spanX = Math.max(0, area.width - box.width);
  const spanY = Math.max(0, area.height - box.height);
  return { x: area.x + Math.floor(random() * (spanX + 1)), y: area.y + Math.floor(random() * (spanY + 1)) };
}
