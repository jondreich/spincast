// Stands in for the TV's own screensaver: when webOS asks to start it while
// the now-playing screen is up, we decline and show ambient mode instead.
// Same luna calls as Kodi's webOS port (OSScreenSaverWebOS.cpp).
import { lunaCall, lunaSubscribe, type Subscription } from './webos';

const POWER = 'luna://com.webos.service.tvpower/power';

export interface ScreensaverOptions {
  appId: string;
  /** True when our ambient mode should replace the TV screensaver. */
  shouldBlock(): boolean;
  onBlocked(): void;
}

export function replaceTvScreensaver(opts: ScreensaverOptions): void {
  let sub: Subscription | null = null;

  const start = () => {
    if (sub) return;
    sub = lunaSubscribe(`${POWER}/registerScreenSaverRequest`, { subscribe: true, clientName: opts.appId }, (m) => {
      if (m.timestamp === undefined) return; // the subscription's first reply
      const block = opts.shouldBlock();
      void lunaCall(`${POWER}/responseScreenSaverRequest`, { clientName: opts.appId, ack: !block, timestamp: m.timestamp });
      if (block) opts.onBlocked();
    });
  };
  const stop = () => {
    sub?.cancel();
    sub = null;
  };

  // Only while we're on screen: in the background we must not hold off the
  // screensaver for whatever else is showing.
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (!document.hidden) start();
}
