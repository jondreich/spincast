import { KEYS } from './keys';
import { FocusGrid, type Direction } from './focus';

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

const output = $('output');
const clock = $('clock');
const keylog = $('keylog');
const tiles = Array.from(document.querySelectorAll<HTMLElement>('.focusable'));
const grid = new FocusGrid(tiles);

let clockTimer: number | undefined;

const show = (text: string): void => {
  output.textContent = text;
};

// window.close() exits a webOS web app and returns to the launcher.
const exitApp = (): void => window.close();

const actions: Record<string, () => void> = {
  hello: () => show('Hello from webOS!'),
  info: () =>
    show(
      [
        `User agent: ${navigator.userAgent}`,
        `Viewport: ${window.innerWidth}x${window.innerHeight}`,
      ].join('\n'),
    ),
  clock: () => {
    if (clockTimer !== undefined) {
      clearInterval(clockTimer);
      clockTimer = undefined;
      clock.hidden = true;
      return;
    }
    const tick = () => {
      clock.textContent = new Date().toLocaleTimeString();
    };
    tick();
    clockTimer = window.setInterval(tick, 1000);
    clock.hidden = false;
  },
  exit: exitApp,
};

function activate(el: HTMLElement): void {
  const name = el.dataset.action;
  if (name) actions[name]?.();
}

const ARROWS: Partial<Record<number, Direction>> = {
  [KEYS.LEFT]: 'left',
  [KEYS.RIGHT]: 'right',
  [KEYS.UP]: 'up',
  [KEYS.DOWN]: 'down',
};

document.addEventListener('keydown', (e) => {
  keylog.textContent = `last key: ${e.keyCode}`;

  const dir = ARROWS[e.keyCode];
  if (dir) {
    grid.move(dir);
  } else if (e.keyCode === KEYS.ENTER) {
    activate(grid.current);
  } else if (e.keyCode === KEYS.BACK || e.keyCode === KEYS.ESCAPE) {
    if (output.textContent) show('');
    else exitApp();
  } else {
    return;
  }
  e.preventDefault();
});

// Magic Remote pointer clicks arrive as normal mouse events.
tiles.forEach((el, i) =>
  el.addEventListener('click', () => {
    grid.focus(i);
    activate(el);
  }),
);

// The app is suspended, not killed, when the user switches away.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) grid.focus(tiles.indexOf(grid.current));
});

grid.focus(0);
