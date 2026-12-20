// Wall clock shown on the now-playing and ambient screens.

export function formatClock(hours: number, minutes: number, use24h: boolean): string {
  const mm = String(minutes).padStart(2, '0');
  if (use24h) return `${String(hours).padStart(2, '0')}:${mm}`;
  return `${hours % 12 || 12}:${mm}`;
}

function prefers24h(): boolean {
  const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
  return cycle === 'h23' || cycle === 'h24';
}

/** Keeps every `.clock` element showing the current time. */
export function startClock(): void {
  const use24h = prefers24h();
  let shown = '';
  const update = () => {
    const now = new Date();
    const text = formatClock(now.getHours(), now.getMinutes(), use24h);
    if (text === shown) return;
    shown = text;
    document.querySelectorAll('.clock').forEach((el) => (el.textContent = text));
  };
  update();
  setInterval(update, 1000);
}
