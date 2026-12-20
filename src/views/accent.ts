import { pickAccent } from '../accent';

const SAMPLE = 40; // px; plenty for a dominant colour

let latest = '';

/** Sets the page's --accent colour from album art, or back to the default. */
export function accentFromArt(url: string | undefined): void {
  latest = url ?? '';
  const root = document.documentElement;
  if (!url) {
    root.style.removeProperty('--accent');
    return;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous'; // needs CORS on the art server, else the canvas is unreadable
  img.onload = () => {
    if (url !== latest) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SAMPLE;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
      const c = pickAccent(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
      if (c) root.style.setProperty('--accent', `rgb(${c.r}, ${c.g}, ${c.b})`);
      else root.style.removeProperty('--accent');
    } catch {
      root.style.removeProperty('--accent');
    }
  };
  img.onerror = () => {
    if (url === latest) root.style.removeProperty('--accent');
  };
  img.src = url;
}
