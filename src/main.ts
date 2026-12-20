import appinfo from '../app/appinfo.json';
import type { AppState } from './app-state';
import { startClock } from './clock';
import { nowPlayingAction, type Action } from './controls';
import { SpincastPlayer } from './sendspin';
import {
  DEFAULT_PLAYER_NAME, loadSettings, normalizeServerAddress, saveSettings, serverLabel, type Settings,
} from './settings';
import { renderPairing } from './views/pairing';
import { createNowPlayingView } from './views/now-playing';
import { createSetupView, type SetupValues } from './views/setup';
import { createVolumeOverlay } from './views/volume';

type Screen = 'setup' | 'now-playing';

let settings: Settings | null = loadSettings();
let player: SpincastPlayer | null = null;
let state: AppState | null = null;
let screen: Screen = 'setup';
let lastBackAt: number | null = null;

const nowPlaying = createNowPlayingView({
  onButton: (button) => {
    if (!state) return;
    const command = button === 'toggle' ? (state.playing ? 'pause' : 'play') : button;
    perform(state.commands.includes(command) ? { type: 'command', command } : { type: 'notice', text: 'Not available' });
  },
});

const volumeOverlay = createVolumeOverlay();

const setup = createSetupView({
  onSubmit: (values) => void submitSetup(values),
  onBack: () => (player ? showNowPlaying() : exitApp()),
});

function render(): void {
  if (!state) return;
  renderPairing(state.pairing);
  const fatal = document.getElementById('fatal');
  const fatalText = document.getElementById('fatal-text');
  if (fatal && fatalText) {
    fatal.hidden = !state.fatalError;
    fatalText.textContent = state.fatalError ?? '';
  }
  if (screen === 'now-playing') nowPlaying.render(state, settings?.playerName ?? DEFAULT_PLAYER_NAME);
}

const SETUP_CONNECT_TIMEOUT_MS = 10_000;

/** Creates a player for `s`. Call from a key/click handler when possible, so audio can start. */
function startPlayer(s: Settings, timeoutMs = Infinity): Promise<boolean> {
  player?.destroy();
  player = new SpincastPlayer({
    serverUrl: s.serverUrl,
    playerName: s.playerName,
    softwareVersion: appinfo.version,
    onChange: (next) => {
      state = next;
      render();
    },
  });
  void player.unlock();
  return player.connect(timeoutMs);
}

async function submitSetup(values: SetupValues): Promise<void> {
  const normalized = normalizeServerAddress(values.server);
  if (!normalized.ok) {
    setup.setError(normalized.error);
    return;
  }
  const next: Settings = { serverUrl: normalized.url, playerName: values.playerName.trim() || DEFAULT_PLAYER_NAME };
  setup.setError('');
  setup.setBusy(true);
  const ok = await startPlayer(next, SETUP_CONNECT_TIMEOUT_MS);
  setup.setBusy(false);
  if (!ok) {
    player?.destroy();
    player = null;
    state = null;
    setup.setError(`Couldn't reach ${serverLabel(next.serverUrl)}`);
    return;
  }
  settings = next;
  saveSettings(next);
  showNowPlaying();
}

function showSetup(): void {
  screen = 'setup';
  nowPlaying.hide();
  setup.show({
    server: settings?.serverUrl ?? '',
    playerName: settings?.playerName ?? DEFAULT_PLAYER_NAME,
  });
}

function showNowPlaying(): void {
  screen = 'now-playing';
  setup.hide();
  nowPlaying.show();
  render();
}

function perform(action: Action): void {
  if (action.type !== 'confirm-exit') lastBackAt = null;
  switch (action.type) {
    case 'command':
      if (player?.send(action.command, action.params)) {
        if (action.notice) nowPlaying.notice(action.notice);
      } else {
        nowPlaying.notice('Not available');
      }
      break;
    case 'volume':
      if (player && state) {
        if (state.muted) player.toggleMute();
        volumeOverlay.show(player.setVolume(state.volume + action.delta), false);
      }
      break;
    case 'toggle-mute':
      if (player && state) volumeOverlay.show(state.volume, player.toggleMute());
      break;
    case 'open-settings':
      showSetup();
      break;
    case 'confirm-exit':
      lastBackAt = performance.now();
      nowPlaying.notice('Press Back again to exit');
      break;
    case 'exit':
      exitApp();
      break;
    case 'notice':
      nowPlaying.notice(action.text);
      break;
    case 'none':
      break;
  }
}

function exitApp(): void {
  player?.destroy();
  player = null;
  window.close();
}

document.addEventListener('keydown', (e) => {
  // Starting audio must be the first thing a key press does.
  if (player && state?.audioLocked) void player.unlock();

  if (screen === 'setup') {
    if (setup.handleKey(e)) e.preventDefault();
    return;
  }
  if (!state) return;
  const action = nowPlayingAction(e.keyCode, state, lastBackAt, performance.now());
  if (action.type === 'none') return;
  e.preventDefault();
  perform(action);
});

// Uncaught errors: show a banner, keep the details in the console (pnpm inspect).
const banner = document.getElementById('banner');
const showError = (err: unknown) => {
  console.error(err);
  if (!banner) return;
  banner.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
  banner.hidden = false;
  setTimeout(() => (banner.hidden = true), 8000);
};
window.addEventListener('error', (e) => showError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

startClock();

if (settings) {
  showNowPlaying();
  void startPlayer(settings);
} else {
  showSetup();
}
