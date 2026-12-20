import { DRIFT_EVERY_MS, driftPosition } from '../ambient';
import type { AppState } from '../app-state';
import type { PartyInfo } from '../party';
import { qrSvg } from './qr';

const FALLBACK_ART = 'largeIcon.png';
const SCREEN = { x: 96, y: 54, width: 1728, height: 972 };

export interface AmbientView {
  readonly active: boolean;
  show(): void;
  hide(): void;
  render(state: AppState): void;
  /** Shows the party join QR code on the card in place of the art. */
  setParty(info: PartyInfo | null): void;
}

export function createAmbientView(): AmbientView {
  const root = document.getElementById('ambient')!;
  const box = document.getElementById('amb-box')!;
  const art = document.getElementById('amb-art') as HTMLImageElement;
  const title = document.getElementById('amb-title')!;
  const artist = document.getElementById('amb-artist')!;
  const qr = document.getElementById('amb-qr')!;
  let drift: ReturnType<typeof setInterval> | undefined;
  let artUrl = '';

  art.addEventListener('error', () => {
    if (art.getAttribute('src') !== FALLBACK_ART) art.src = FALLBACK_ART;
  });

  const move = () => {
    const p = driftPosition(SCREEN, { width: box.offsetWidth, height: box.offsetHeight });
    box.style.transform = `translate(${p.x}px, ${p.y}px)`;
  };

  return {
    get active() {
      return !root.hidden;
    },
    show() {
      if (!root.hidden) return;
      root.hidden = false;
      // Place the card at once; only later moves glide.
      box.style.transition = 'none';
      move();
      void box.offsetWidth;
      box.style.transition = '';
      drift = setInterval(move, DRIFT_EVERY_MS);
    },
    hide() {
      root.hidden = true;
      clearInterval(drift);
    },
    render(state) {
      const t = state.track;
      const url = t?.artworkUrl || FALLBACK_ART;
      if (url !== artUrl) art.src = artUrl = url;
      title.textContent = t?.title ?? '';
      artist.textContent = t?.artist ?? '';
      box.classList.toggle('no-track', !t);
    },
    setParty(info) {
      box.classList.toggle('party-mode', Boolean(info));
      qr.hidden = !info;
      if (info) qr.innerHTML = qrSvg(info.url);
    },
  };
}
