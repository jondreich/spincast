import type { AppState } from '../app-state';
import { formatTime, positionAt } from '../progress';
import type { PartyInfo } from '../party';
import { accentFromArt } from './accent';
import { qrSvg } from './qr';

const FALLBACK_ART = 'largeIcon.png';
const NOTICE_MS = 2000;
const HINTS_MS = 6000;

export interface NowPlayingView {
  show(): void;
  hide(): void;
  render(state: AppState, playerName: string): void;
  notice(text: string): void;
  showHints(): void;
  /** Shows the bar at position + offsetMs while scrubbing; null returns to live progress. */
  preview(offsetMs: number | null): void;
  /** Shows the party join QR code in place of the art, or the art again with null. */
  setParty(info: PartyInfo | null): void;
}

export function createNowPlayingView(handlers: { onButton(button: 'previous' | 'toggle' | 'next'): void }): NowPlayingView {
  const section = byId('now-playing');
  const bg = byId('np-bg');
  const art = byId<HTMLImageElement>('np-art');
  const thumb = byId<HTMLImageElement>('np-thumb');
  const party = byId('np-party');
  const qr = byId('np-qr');
  const partyText = byId('np-party-text');
  const message = byId('np-message');
  const trackBox = byId('np-track');
  const title = byId('np-title');
  const artist = byId('np-artist');
  const album = byId('np-album');
  const fill = byId('np-bar-fill');
  const elapsed = byId('np-elapsed');
  const duration = byId('np-duration');
  const play = byId('np-play');
  const shuffle = byId('np-shuffle');
  const repeat = byId('np-repeat');
  const status = byId('np-status');
  const noticeEl = byId('notice');
  const hints = byId('hints');
  let hintsTimer: ReturnType<typeof setTimeout> | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let artUrl: string | null = null;
  let previewOffset: number | null = null;
  let lastState: AppState | null = null;
  let lastName = '';
  const progress = section.querySelector('.progress')!;

  byId('np-prev').addEventListener('click', () => handlers.onButton('previous'));
  play.addEventListener('click', () => handlers.onButton('toggle'));
  byId('np-next').addEventListener('click', () => handlers.onButton('next'));
  for (const img of [art, thumb]) {
    img.addEventListener('error', () => {
      if (img.getAttribute('src') !== FALLBACK_ART) img.src = FALLBACK_ART;
    });
  }

  const setArt = (url: string | undefined) => {
    const next = url || FALLBACK_ART;
    if (next === artUrl) return;
    artUrl = next;
    art.src = next;
    thumb.src = next;
    bg.style.backgroundImage = url ? `url("${url.replace(/"/g, '%22')}")` : 'none';
    accentFromArt(url);
  };

  return {
    show() {
      section.hidden = false;
      bg.hidden = false;
    },
    hide() {
      section.hidden = true;
      bg.hidden = true;
    },
    render(state, playerName) {
      lastState = state;
      lastName = playerName;
      const t = state.track;
      setArt(t?.artworkUrl);

      let text = '';
      if (state.audioLocked) text = 'Press OK to enable audio';
      else if (!t) text = `Ready to play. Pick "${playerName}" in Music Assistant.`;
      message.textContent = text;
      message.hidden = !text;
      trackBox.hidden = !t;

      if (t) {
        title.textContent = t.title ?? '';
        artist.textContent = t.artist ?? '';
        album.textContent = t.album ?? '';
        const pos = positionAt(t, performance.now()) + (previewOffset ?? 0);
        fill.style.width = t.durationMs > 0 ? `${(pos / t.durationMs) * 100}%` : '0';
        elapsed.textContent = formatTime(pos);
        duration.textContent = t.durationMs > 0 ? formatTime(t.durationMs) : '';
      }

      play.classList.toggle('playing', state.playing);
      play.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
      shuffle.classList.toggle('on', state.shuffle);
      repeat.classList.toggle('on', state.repeat !== 'off');
      repeat.classList.toggle('one', state.repeat === 'one');
      repeat.setAttribute('aria-label', state.repeat === 'one' ? 'Repeat one' : 'Repeat');

      const parts: string[] = [];
      if (state.groupName) parts.push(state.groupName);
      if (state.connection === 'connecting') parts.push(`Connecting to ${state.serverLabel}…`);
      if (state.connection === 'reconnecting') parts.push('Reconnecting…');
      if (state.connection === 'unreachable') parts.push(`Can't reach ${state.serverLabel}. Press Blue for settings.`);
      if (state.muted) parts.push('Muted');
      status.textContent = parts.join(' · ');
    },
    preview(offsetMs) {
      previewOffset = offsetMs;
      progress.classList.toggle('scrubbing', offsetMs !== null);
      if (lastState) this.render(lastState, lastName);
    },
    setParty(info) {
      section.classList.toggle('party-mode', Boolean(info));
      party.hidden = !info;
      if (!info) return;
      qr.innerHTML = qrSvg(info.url);
      partyText.textContent = info.text;
    },
    showHints() {
      hints.hidden = false;
      clearTimeout(hintsTimer);
      hintsTimer = setTimeout(() => (hints.hidden = true), HINTS_MS);
    },
    notice(text) {
      noticeEl.textContent = text;
      noticeEl.hidden = false;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => (noticeEl.hidden = true), NOTICE_MS);
    },
  };
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}
