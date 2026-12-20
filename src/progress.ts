export interface ProgressSample {
  progressMs: number; // position at progressAt
  progressAt: number; // performance.now() when sampled
  durationMs: number; // 0 when unknown
  speed: number;      // 0 when paused
}

/** Playback position at `now` (performance.now() ms). */
export function positionAt(p: ProgressSample, now: number): number {
  const pos = p.progressMs + (now - p.progressAt) * p.speed;
  const max = p.durationMs > 0 ? p.durationMs : Infinity;
  return Math.min(Math.max(pos, 0), max);
}

/** 65400 -> "1:05", 3725000 -> "1:02:05". */
export function formatTime(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
