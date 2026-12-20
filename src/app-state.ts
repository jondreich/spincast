// App-owned state. Views and controls depend on this, never on sendspin-js.
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'unreachable';
export type RepeatMode = 'off' | 'one' | 'all';

export interface Track {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  durationMs: number;  // 0 when unknown
  progressMs: number;  // position at progressAt
  progressAt: number;  // performance.now() when sampled
  speed: number;       // 0 when paused
}

export interface AppState {
  connection: ConnectionStatus;
  serverLabel: string;
  audioLocked: boolean;
  playing: boolean;
  groupName?: string;
  track?: Track;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number; // 0-100, app volume
  muted: boolean;
  commands: string[];
  pairing?: { code?: string; message?: string };
  fatalError?: string;
}

/**
 * The parts of SendspinPlayer's onStateChange payload and getters that the app
 * reads. Declared structurally so tests don't need the library.
 */
export interface PlayerSnapshot {
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  serverState: {
    metadata?: { title?: string; artist?: string; album?: string; artwork_url?: string };
    controller?: { supported_commands: string[]; volume: number; muted: boolean; repeat: RepeatMode; shuffle: boolean };
  };
  groupState: { playback_state?: 'playing' | 'stopped'; group_name?: string };
  trackProgress: { positionMs: number; durationMs: number; playbackSpeed: number } | null;
}

export type SnapshotFields = Pick<AppState, 'playing' | 'groupName' | 'track' | 'shuffle' | 'repeat' | 'volume' | 'muted' | 'commands'>;

export function initialAppState(serverLabel: string, volume: number): AppState {
  return {
    connection: 'idle',
    serverLabel,
    audioLocked: false,
    playing: false,
    shuffle: false,
    repeat: 'off',
    volume,
    muted: false,
    commands: [],
  };
}

export function mapSnapshot(s: PlayerSnapshot, now: number): SnapshotFields {
  const meta = s.serverState.metadata;
  const ctrl = s.serverState.controller;
  const progress = s.trackProgress;

  const track: Track | undefined = meta && (meta.title || meta.artist)
    ? {
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        artworkUrl: meta.artwork_url,
        durationMs: progress?.durationMs ?? 0,
        progressMs: progress?.positionMs ?? 0,
        progressAt: now,
        speed: progress?.playbackSpeed ?? 0,
      }
    : undefined;

  return {
    playing: s.groupState.playback_state === 'playing',
    groupName: s.groupState.group_name,
    track,
    shuffle: ctrl?.shuffle ?? false,
    repeat: ctrl?.repeat ?? 'off',
    volume: s.volume,
    muted: s.muted,
    commands: ctrl?.supported_commands ?? [],
  };
}
