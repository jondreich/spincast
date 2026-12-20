// The only module that talks to sendspin-js. Everything else sees AppState.
import { SendspinPlayer } from '@sendspin/sendspin-js';
import { initialAppState, mapSnapshot, type AppState, type PlayerSnapshot } from './app-state';
import { serverLabel } from './settings';

export const UNREACHABLE_AFTER_MS = 60_000;
const UNLOCK_TIMEOUT_MS = 1000;
const TICK_MS = 1000;
const PAIRING_MESSAGE_MS = 2000;

export interface SpincastPlayerOptions {
  serverUrl: string;
  playerName: string;
  softwareVersion: string;
  onChange: (state: AppState) => void;
}

export class SpincastPlayer {
  private readonly player: SendspinPlayer;
  private readonly onChange: (state: AppState) => void;
  private state: AppState;
  private snapshot: PlayerSnapshot | null = null;
  private connecting = false;
  private everConnected = false;
  private disconnectedSince: number | null = null;
  private readonly tick: ReturnType<typeof setInterval>;

  constructor(opts: SpincastPlayerOptions) {
    this.onChange = opts.onChange;
    this.state = initialAppState(serverLabel(opts.serverUrl), 100);

    this.player = new SendspinPlayer({
      url: opts.serverUrl,
      clientName: opts.playerName,
      productName: 'Spincast',
      manufacturer: 'Spincast',
      softwareVersion: opts.softwareVersion,
      correctionMode: 'sync',
      pairingCodeOutChannels: ['display'],
      pairingCodeFormats: ['digits'],
      onPairingCode: (code) => this.handlePairingCode(code),
      onPairing: (event) => this.handlePairingEvent(event),
      onStateChange: (s) => {
        // May fire during construction, before this.player is assigned.
        this.snapshot = { ...s, trackProgress: this.player?.trackProgress ?? null };
        this.refresh();
      },
      reconnect: { onReconnected: () => this.refresh() },
    });

    this.state.volume = this.player.volume;
    this.state.muted = this.player.muted;
    if (this.player.supportedFormats.length === 0) {
      this.state.fatalError = "This TV can't decode any audio format Sendspin uses (Opus, FLAC or PCM).";
    }
    this.tick = setInterval(() => this.refresh(), TICK_MS);
  }

  /** The Sendspin client id, which Music Assistant also uses as this player's id. */
  get clientId(): string {
    return this.player.clientId;
  }

  get current(): AppState {
    return this.state;
  }

  /**
   * Starts audio output. Call it first thing in a key or click handler. Resolves
   * false if the TV blocks audio (the promise inside never settles then).
   */
  async unlock(): Promise<boolean> {
    const unlocked = await Promise.race([
      this.player.unlock().then(() => true, () => false),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), UNLOCK_TIMEOUT_MS)),
    ]);
    this.state.audioLocked = !unlocked;
    this.emit();
    return unlocked;
  }

  /**
   * Resolves true once connected, or false on failure or after `timeoutMs`.
   * Either way the library keeps retrying in the background until destroy().
   */
  async connect(timeoutMs = Infinity): Promise<boolean> {
    this.connecting = true;
    this.disconnectedSince ??= performance.now();
    this.refresh();
    const attempt = this.player.connect().then(() => true, () => false);
    const timeout = Number.isFinite(timeoutMs)
      ? new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs))
      : null;
    try {
      return await (timeout ? Promise.race([attempt, timeout]) : attempt);
    } finally {
      this.connecting = false;
      this.refresh();
    }
  }

  /** Sends a controller command. Returns false if the server doesn't allow it right now. */
  send(command: string, params?: Record<string, unknown>): boolean {
    if (!this.state.commands.includes(command)) return false;
    try {
      // AppState carries commands as strings; the server's list is the source of truth.
      (this.player.sendCommand as (c: string, p: unknown) => void).call(this.player, command, params);
      return true;
    } catch (err) {
      console.warn('Spincast: command failed', command, err);
      return false;
    }
  }

  setVolume(volume: number): number {
    const v = Math.max(0, Math.min(100, Math.round(volume)));
    this.player.setVolume(v);
    this.refresh();
    return v;
  }

  toggleMute(): boolean {
    const muted = !this.player.muted;
    this.player.setMuted(muted);
    this.refresh();
    return muted;
  }

  /** Disconnects and releases audio. The object can't be reused afterwards. */
  destroy(): void {
    clearInterval(this.tick);
    this.player.destroy('user_request');
  }

  private refresh(): void {
    const now = performance.now();
    if (this.snapshot) {
      if (this.player) {
        this.snapshot.trackProgress = this.player.trackProgress;
        this.snapshot.volume = this.player.volume;
        this.snapshot.muted = this.player.muted;
      }
      Object.assign(this.state, mapSnapshot(this.snapshot, now));
    } else if (this.player) {
      this.state.volume = this.player.volume;
      this.state.muted = this.player.muted;
    }

    if (this.player?.isConnected) {
      this.disconnectedSince = null;
      this.everConnected = true;
      this.state.connection = 'connected';
    } else if (this.disconnectedSince === null) {
      this.state.connection = 'idle';
    } else {
      const waiting = now - this.disconnectedSince;
      this.state.connection = waiting >= UNREACHABLE_AFTER_MS
        ? 'unreachable'
        : this.connecting && !this.everConnected ? 'connecting' : 'reconnecting';
    }
    this.emit();
  }

  private handlePairingCode(code: string | null): void {
    if (code === null) {
      this.state.pairing = undefined;
    } else if (this.state.pairing?.code === code) {
      this.state.pairing = { code, message: 'Wrong code, try again' };
    } else {
      this.state.pairing = { code };
    }
    this.emit();
  }

  private handlePairingEvent(event: 'pending' | 'started' | 'finalized' | 'aborted'): void {
    if (event === 'finalized') {
      this.state.pairing = undefined;
    } else if (event === 'aborted') {
      this.state.pairing = { message: 'Pairing cancelled' };
      setTimeout(() => {
        if (this.state.pairing?.message === 'Pairing cancelled' && !this.state.pairing.code) {
          this.state.pairing = undefined;
          this.emit();
        }
      }, PAIRING_MESSAGE_MS);
    }
    this.emit();
  }

  private emit(): void {
    // Called from library callbacks that can fire inside the constructor.
    if (!this.state) return;
    this.onChange({ ...this.state });
  }
}
