const SHOW_MS = 2000;

export interface VolumeOverlay {
  show(volume: number, muted: boolean): void;
}

/** Brief bar at the top of the screen when volume or mute changes. */
export function createVolumeOverlay(): VolumeOverlay {
  const box = document.getElementById('volume')!;
  const icon = document.getElementById('volume-icon')!;
  const fill = document.getElementById('volume-fill')!;
  const level = document.getElementById('volume-level')!;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    show(volume, muted) {
      icon.setAttribute('href', muted ? '#i-mute' : '#i-volume');
      box.classList.toggle('muted', muted);
      fill.style.width = `${volume}%`;
      level.textContent = muted ? '' : String(volume);
      box.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => (box.hidden = true), SHOW_MS);
    },
  };
}
