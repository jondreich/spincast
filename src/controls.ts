// Remote keys on the now-playing screen -> actions. Pure, so it's unit-tested.
import type { AppState } from './app-state';
import { KEYS } from './keys';

export const BACK_EXIT_WINDOW_MS = 2000;
export const SEEK_STEP_MS = 10_000;
export const VOLUME_STEP = 5;

export type ControlsState = Pick<AppState, 'playing' | 'commands' | 'shuffle' | 'repeat'>;

export type Action =
  | { type: 'none' }
  | { type: 'command'; command: string; params?: Record<string, unknown>; notice?: string }
  | { type: 'volume'; delta: number }
  | { type: 'toggle-mute' }
  | { type: 'open-settings' }
  | { type: 'show-hints' }
  | { type: 'confirm-exit' }
  | { type: 'exit' }
  | { type: 'notice'; text: string };

type CommandExtras = { params?: Record<string, unknown>; notice?: string };

const NEXT_REPEAT = {
  off: { command: 'repeat_all', notice: 'Repeat all' },
  all: { command: 'repeat_one', notice: 'Repeat one' },
  one: { command: 'repeat_off', notice: 'Repeat off' },
} as const;

export function nowPlayingAction(
  keyCode: number,
  state: ControlsState,
  lastBackAt: number | null,
  now: number,
): Action {
  const command = (name: string, extra: CommandExtras = {}): Action =>
    state.commands.includes(name) ? { type: 'command', command: name, ...extra } : { type: 'notice', text: 'Not available' };

  switch (keyCode) {
    case KEYS.ENTER:
      return command(state.playing ? 'pause' : 'play');
    case KEYS.PLAY:
      return command('play');
    case KEYS.PAUSE:
      return command('pause');
    case KEYS.LEFT:
      return command('previous');
    case KEYS.RIGHT:
      return command('next');
    case KEYS.REWIND:
      return command('seek_relative', { params: { offset_ms: -SEEK_STEP_MS } });
    case KEYS.FAST_FORWARD:
      return command('seek_relative', { params: { offset_ms: SEEK_STEP_MS } });
    case KEYS.UP:
      return { type: 'volume', delta: VOLUME_STEP };
    case KEYS.DOWN:
      return { type: 'volume', delta: -VOLUME_STEP };
    case KEYS.RED:
      return state.shuffle
        ? command('unshuffle', { notice: 'Shuffle off' })
        : command('shuffle', { notice: 'Shuffle on' });
    case KEYS.GREEN: {
      const next = NEXT_REPEAT[state.repeat];
      return command(next.command, { notice: next.notice });
    }
    case KEYS.YELLOW:
      return { type: 'toggle-mute' };
    case KEYS.BLUE:
      return { type: 'open-settings' };
    case KEYS.INFO:
      return { type: 'show-hints' };
    case KEYS.BACK:
    case KEYS.ESCAPE:
      return lastBackAt !== null && now - lastBackAt <= BACK_EXIT_WINDOW_MS ? { type: 'exit' } : { type: 'confirm-exit' };
    default:
      return { type: 'none' };
  }
}
