import type { AppState } from '../app-state';

export function renderPairing(pairing: AppState['pairing']): void {
  const overlay = document.getElementById('pairing');
  const code = document.getElementById('pairing-code');
  const message = document.getElementById('pairing-message');
  if (!overlay || !code || !message) return;
  overlay.hidden = !pairing;
  code.textContent = pairing?.code ?? '';
  code.hidden = !pairing?.code;
  message.textContent = pairing?.message ?? '';
}
