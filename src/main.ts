import appinfo from '../app/appinfo.json';
import { accountPlan } from './account';
import { AMBIENT_AFTER_MS } from './ambient';
import type { AppState } from './app-state';
import { startClock } from './clock';
import { nowPlayingAction, type Action } from './controls';
import { discoverServer } from './discovery';
import { KEYS } from './keys';
import { apiUrlFor, revokeToken, signIn } from './ma-api';
import { watchParty, type PartyInfo } from './party';
import { positionAt } from './progress';
import { replaceTvScreensaver } from './screensaver';
import { clampOffset, createScrubber } from './scrub';
import { SpincastPlayer } from './sendspin';
import {
  DEFAULT_PLAYER_NAME, loadSettings, normalizeServerAddress, saveSettings, serverLabel, type Account, type Settings,
} from './settings';
import { createAmbientView } from './views/ambient';
import { renderPairing } from './views/pairing';
import { createNowPlayingView } from './views/now-playing';
import { createSetupView, type SetupValues } from './views/setup';
import { createVolumeOverlay } from './views/volume';
import { networkInfo } from './webos';

type Screen = 'setup' | 'now-playing';

let settings: Settings | null = loadSettings();
let player: SpincastPlayer | null = null;
let state: AppState | null = null;
let screen: Screen = 'setup';
let lastBackAt: number | null = null;
let party: { stop(): void } | null = null;

const nowPlaying = createNowPlayingView({
  onButton: (button) => {
    if (!state) return;
    const command = button === 'toggle' ? (state.playing ? 'pause' : 'play') : button;
    perform(state.commands.includes(command) ? { type: 'command', command } : { type: 'notice', text: 'Not available' });
  },
});

const volumeOverlay = createVolumeOverlay();
const ambient = createAmbientView();

/** Clamps a scrub offset to the current track, or null if seeking isn't possible. */
function scrubTarget(offset: number): number | null {
  const t = state?.track;
  if (!t || !state?.commands.includes('seek_relative')) return null;
  return clampOffset(positionAt(t, performance.now()), offset, t.durationMs);
}

const scrubber = createScrubber({
  onTap: (dir) => {
    if (state) perform(nowPlayingAction(dir > 0 ? KEYS.RIGHT : KEYS.LEFT, state, lastBackAt, performance.now()));
  },
  onPreview: (offset) => {
    const target = scrubTarget(offset);
    if (target === null) {
      scrubber.cancel();
      nowPlaying.notice('Seeking not available');
      return;
    }
    nowPlaying.preview(target);
  },
  onCommit: (offset) => {
    const target = scrubTarget(offset);
    nowPlaying.preview(null);
    if (target) perform({ type: 'command', command: 'seek_relative', params: { offset_ms: target } });
  },
});
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/** Restarts the countdown to ambient mode; only runs on the now-playing screen. */
function resetIdle(): void {
  clearTimeout(idleTimer);
  if (screen !== 'now-playing') return;
  idleTimer = setTimeout(() => {
    if (screen !== 'now-playing' || state?.pairing || state?.fatalError) return resetIdle();
    ambient.show();
    render();
  }, AMBIENT_AFTER_MS);
}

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
  if (ambient.active) ambient.render(state);
}

function showParty(info: PartyInfo | null): void {
  nowPlaying.setParty(info);
  ambient.setParty(info);
}

/** Watches for a party on this TV while signed in to Music Assistant. */
function startParty(): void {
  party?.stop();
  party = null;
  showParty(null);
  const s = settings;
  if (!s?.account) return;
  party = watchParty({
    apiUrl: apiUrlFor(s.serverUrl),
    token: s.account.token,
    clientId: () => player?.clientId ?? null,
    onChange: showParty,
    onSignInLost: () => {
      party = null;
      if (settings?.account?.token !== s.account?.token) return;
      settings = { serverUrl: s.serverUrl, playerName: s.playerName };
      saveSettings(settings);
      nowPlaying.notice('Music Assistant sign-in expired. Sign in again in Settings.');
    },
  });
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
  const playerName = values.playerName.trim() || DEFAULT_PLAYER_NAME;
  const plan = accountPlan(values, normalized.url, settings);
  if (plan.type === 'error') {
    setup.setError(plan.message);
    return;
  }
  setup.setError('');
  setup.setBusy(true);

  let account: Account | undefined = plan.type === 'keep' ? plan.account : undefined;
  if (plan.type === 'sign-in') {
    try {
      const token = await signIn(apiUrlFor(normalized.url), plan.username, plan.password, `Spincast (${playerName})`);
      account = { username: plan.username, token };
    } catch (err) {
      setup.setBusy(false);
      setup.setError(`Sign-in failed: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
  }

  const next: Settings = { serverUrl: normalized.url, playerName };
  if (account) next.account = account;
  const ok = await startPlayer(next, SETUP_CONNECT_TIMEOUT_MS);
  setup.setBusy(false);
  if (!ok) {
    player?.destroy();
    player = null;
    state = null;
    if (plan.type === 'sign-in' && account) void revokeToken(apiUrlFor(next.serverUrl), account.token);
    setup.setError(`Couldn't reach ${serverLabel(next.serverUrl)}`);
    return;
  }
  // A token that is no longer used gets revoked, so it doesn't linger on the server.
  const old = settings?.account;
  if (old && settings && old.token !== account?.token) void revokeToken(apiUrlFor(settings.serverUrl), old.token);
  settings = next;
  saveSettings(next);
  startParty();
  showNowPlaying();
}

let searching = false;

/** Looks for a server on the local network and offers it on the setup screen. */
async function searchNetwork(): Promise<void> {
  if (searching) return;
  const net = await networkInfo();
  if (!net) return; // not on a TV, or no network
  searching = true;
  setup.setDiscovery('Searching your network for Music Assistant…');
  const host = await discoverServer(net.ip, net.netmask);
  searching = false;
  if (screen !== 'setup') return;
  if (!host) setup.setDiscovery('No server found. Type its address.');
  else if (setup.offerServer(host)) setup.setDiscovery(`Found a server at ${host}`);
  else setup.setDiscovery('');
}

function showSetup(): void {
  screen = 'setup';
  scrubber.cancel();
  nowPlaying.preview(null);
  ambient.hide();
  resetIdle();
  nowPlaying.hide();
  setup.show({
    server: settings?.serverUrl ?? '',
    playerName: settings?.playerName ?? DEFAULT_PLAYER_NAME,
    username: settings?.account?.username ?? '',
  });
  setup.setAccount(settings?.account
    ? `Signed in as ${settings.account.username}. Clear the username to sign out.`
    : '');
  if (!settings) void searchNetwork();
}

function showNowPlaying(): void {
  screen = 'now-playing';
  setup.hide();
  nowPlaying.show();
  nowPlaying.showHints();
  resetIdle();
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
    case 'show-hints':
      nowPlaying.showHints();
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

  resetIdle();
  if (ambient.active) {
    // The first key only wakes the screen.
    ambient.hide();
    e.preventDefault();
    return;
  }

  if (screen === 'setup') {
    if (setup.handleKey(e)) e.preventDefault();
    return;
  }
  if (!state) return;
  if (e.keyCode === KEYS.LEFT || e.keyCode === KEYS.RIGHT) {
    e.preventDefault();
    if (!e.repeat) scrubber.down(e.keyCode === KEYS.RIGHT ? 1 : -1);
    return;
  }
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
document.addEventListener('keyup', (e) => {
  if (e.keyCode === KEYS.LEFT || e.keyCode === KEYS.RIGHT) scrubber.up();
});
// A hold interrupted by leaving the app must not seek later.
window.addEventListener('blur', () => {
  scrubber.cancel();
  nowPlaying.preview(null);
});

// Moving the Magic Remote pointer also counts as activity.
document.addEventListener('mousemove', () => {
  if (ambient.active) ambient.hide();
  resetIdle();
});

window.addEventListener('error', (e) => showError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

startClock();
replaceTvScreensaver({
  appId: appinfo.id,
  shouldBlock: () => screen === 'now-playing' && !state?.fatalError,
  onBlocked: () => {
    if (ambient.active) return;
    ambient.show();
    render();
  },
});

if (settings) {
  showNowPlaying();
  void startPlayer(settings);
  startParty();
} else {
  showSetup();
}
