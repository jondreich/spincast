// Simple spatial navigation over a fixed list of elements.
export type Direction = 'left' | 'right' | 'up' | 'down';

const VECTORS: Record<Direction, [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

export class FocusGrid {
  private index = 0;

  constructor(
    private readonly items: HTMLElement[],
    private readonly focusedClass = 'focused',
  ) {
    items.forEach((el, i) => el.addEventListener('mouseover', () => this.focus(i)));
  }

  get current(): HTMLElement {
    return this.items[this.index];
  }

  focus(i: number): void {
    if (i < 0 || i >= this.items.length) return;
    this.current.classList.remove(this.focusedClass);
    this.index = i;
    this.current.classList.add(this.focusedClass);
  }

  /** Focus the nearest item in the given direction, if any. */
  move(dir: Direction): void {
    const [dx, dy] = VECTORS[dir];
    const from = center(this.current);
    let best = -1;
    let bestScore = Infinity;

    this.items.forEach((el, i) => {
      if (i === this.index) return;
      const to = center(el);
      const x = to.x - from.x;
      const y = to.y - from.y;
      const along = x * dx + y * dy; // distance in the pressed direction
      if (along <= 0) return;
      const across = Math.abs(x * dy) + Math.abs(y * dx); // sideways drift
      const score = along + across * 2;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });

    if (best !== -1) this.focus(best);
  }
}

function center(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
