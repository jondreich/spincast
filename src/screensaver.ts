// Stands in for the TV's own screensaver: when webOS asks to start it while
// the now-playing screen is up, we decline and show ambient mode instead.
// Same luna calls as Kodi's webOS port (OSScreenSaverWebOS.cpp).
//
// webOS 10 only reads requests registered on /power2, which needs the
// tv.management permission group (granted by scripts/tv-install.sh on a rooted
// TV). Without it we fall back to /power, which older webOS versions honour.
import { lunaCall, lunaSubscribe, type Subscription } from './webos';

const CATEGORIES = ['luna://com.webos.service.tvpower/power2', 'luna://com.webos.service.tvpower/power'];

export interface ScreensaverOptions {
  appId: string;
  /** True when our ambient mode should replace the TV screensaver. */
  shouldBlock(): boolean;
  onBlocked(): void;
}

export function replaceTvScreensaver(opts: ScreensaverOptions): void {
  let sub: Subscription | null = null;
  let active = false;

  const register = (i: number) => {
    const base = CATEGORIES[i];
    if (!base) return;
    sub = lunaSubscribe(`${base}/registerScreenSaverRequest`, { subscribe: true, clientName: opts.appId }, (m) => {
      if (m.returnValue === false) {
        // Denied (no permission) or unknown on this webOS: try the next one.
        sub?.cancel();
        sub = null;
        if (active) register(i + 1);
        return;
      }
      if (m.timestamp === undefined) return; // the subscription's first reply
      const block = opts.shouldBlock();
      void lunaCall(`${base}/responseScreenSaverRequest`, { clientName: opts.appId, ack: !block, timestamp: m.timestamp });
      if (block) opts.onBlocked();
    });
  };
  const start = () => {
    if (active) return;
    active = true;
    register(0);
  };
  const stop = () => {
    active = false;
    sub?.cancel();
    sub = null;
  };

  // Only while we're on screen: in the background we must not hold off the
  // screensaver for whatever else is showing.
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (!document.hidden) start();
}
