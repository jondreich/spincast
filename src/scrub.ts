// Hold Left/Right to scrub: a short press changes track, a hold previews a
// seek that speeds up the longer it's held and commits on release.

export const HOLD_MS = 450;
const TICK_MS = 100;
const SLOW_MS = 2000;      // first part of a hold...
const SLOW_RATE = 20;      // ...moves 20 s of track per second held
const FAST_RATE = 60;      // after that, 60 s per second

export type Direction = 1 | -1;

/** Track offset in ms after scrubbing for `heldMs` in `direction`. */
export function scrubOffset(heldMs: number, direction: Direction): number {
  const ms = Math.min(heldMs, SLOW_MS) * SLOW_RATE + Math.max(0, heldMs - SLOW_MS) * FAST_RATE;
  return direction * Math.round(ms / 1000) * 1000 || 0;
}

/** Limits `offset` so position + offset stays within the track (durationMs 0 = unknown). */
export function clampOffset(positionMs: number, offset: number, durationMs: number): number {
  const min = -positionMs;
  const max = durationMs > 0 ? Math.max(0, durationMs - 1000 - positionMs) : Infinity;
  return Math.min(max, Math.max(min, offset));
}

export interface ScrubHandlers {
  onTap(direction: Direction): void;
  onPreview(offset: number): void;
  onCommit(offset: number): void;
}

export interface Scrubber {
  down(direction: Direction): void;
  up(): void;
  cancel(): void;
}

export function createScrubber(h: ScrubHandlers): Scrubber {
  let direction: Direction | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let held = -1; // ms scrubbed so far; -1 while still deciding tap vs hold
  let offset = 0;

  const reset = () => {
    clearTimeout(holdTimer);
    clearInterval(tick);
    direction = null;
    held = -1;
    offset = 0;
  };

  return {
    down(dir) {
      if (direction !== null) return;
      direction = dir;
      holdTimer = setTimeout(() => {
        held = 0;
        h.onPreview((offset = scrubOffset(0, dir)));
        tick = setInterval(() => {
          held += TICK_MS;
          h.onPreview((offset = scrubOffset(held, dir)));
        }, TICK_MS);
      }, HOLD_MS);
    },
    up() {
      if (direction === null) return;
      const dir = direction;
      const scrubbing = held >= 0;
      const total = offset;
      reset();
      if (scrubbing) h.onCommit(total);
      else h.onTap(dir);
    },
    cancel: reset,
  };
}
