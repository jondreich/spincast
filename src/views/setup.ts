// Server address + player name form. Owns its own key handling, because focus
// here is real DOM focus on inputs, which opens the webOS on-screen keyboard.
import { FocusGrid } from '../focus';
import { KEYS } from '../keys';

export interface SetupValues {
  server: string;
  playerName: string;
}

export interface SetupView {
  show(values: SetupValues): void;
  hide(): void;
  setError(message: string): void;
  setBusy(busy: boolean): void;
  /** Status text under the server field, for the network search. */
  setDiscovery(text: string): void;
  /** Fills in a found server unless the user has typed one; returns true if used. */
  offerServer(host: string): boolean;
  /** Returns true if the key was handled. */
  handleKey(e: KeyboardEvent): boolean;
}

export function createSetupView(handlers: { onSubmit(values: SetupValues): void; onBack(): void }): SetupView {
  const section = byId('setup');
  const server = byId<HTMLInputElement>('setup-server');
  const name = byId<HTMLInputElement>('setup-name');
  const connect = byId<HTMLButtonElement>('setup-connect');
  const error = byId('setup-error');
  const discovery = byId('setup-discovery');
  const items = [server, name, connect];
  const grid = new FocusGrid(items);
  let busy = false;

  const submit = () => {
    if (busy) return;
    handlers.onSubmit({ server: server.value, playerName: name.value });
  };
  connect.addEventListener('click', submit);
  items.forEach((el, i) => el.addEventListener('focus', () => grid.focus(i)));

  const moveFrom = (input: HTMLInputElement, dir: 'up' | 'down') => {
    input.blur();
    grid.move(dir);
  };

  return {
    show(values) {
      server.value = values.server;
      name.value = values.playerName;
      error.textContent = '';
      discovery.textContent = '';
      section.hidden = false;
      grid.focus(values.server ? 2 : 0);
    },
    hide() {
      (document.activeElement as HTMLElement | null)?.blur();
      section.hidden = true;
    },
    setError(message) {
      error.textContent = message;
    },
    setDiscovery(text) {
      discovery.textContent = text;
    },
    offerServer(host) {
      if (section.hidden || server.value.trim()) return false;
      server.value = host;
      if (document.activeElement === server) server.blur();
      grid.focus(2);
      return true;
    },
    setBusy(b) {
      busy = b;
      connect.textContent = b ? 'Connecting…' : 'Connect';
    },
    handleKey(e) {
      const active = document.activeElement;
      if (active === server || active === name) {
        const input = active as HTMLInputElement;
        switch (e.keyCode) {
          case KEYS.ENTER:
          case KEYS.DOWN:
            moveFrom(input, 'down');
            return true;
          case KEYS.UP:
            moveFrom(input, 'up');
            return true;
          case KEYS.BACK:
          case KEYS.ESCAPE:
            input.blur();
            return true;
          default:
            return false; // typing
        }
      }
      switch (e.keyCode) {
        case KEYS.UP:
          grid.move('up');
          return true;
        case KEYS.DOWN:
          grid.move('down');
          return true;
        case KEYS.ENTER:
          if (grid.current === connect) submit();
          else grid.current.focus();
          return true;
        case KEYS.BACK:
        case KEYS.ESCAPE:
          handlers.onBack();
          return true;
        default:
          return false;
      }
    },
  };
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}
