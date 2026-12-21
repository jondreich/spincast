# Spincast

A [Sendspin](https://www.sendspin-audio.com) player for LG webOS TVs. Spincast turns the TV into a speaker that [Music Assistant](https://www.music-assistant.io) can play to, in sync with its other players. It's homebrew, written in TypeScript, and packaged as an `.ipk`.

## Features

- **Now playing:** album art, title, artist, album, progress and a clock. The accent colour is taken from the art.
- **Remote control:** play and pause, previous and next, hold Left or Right to scrub through the track, and volume with an on-screen overlay. A key hint bar shows on open and when Info is pressed.
- **Ambient mode:** after 3 minutes without input, the screen goes dark and a small card with the clock, art and title drifts around to avoid burn-in. Any key wakes it.
- **Holds off the TV screensaver:** while the now-playing screen is up, LG's screensaver is declined and ambient mode is shown instead. See [Screensaver](#screensaver).
- **Party QR code:** when Music Assistant's [Party plugin](https://www.music-assistant.io/plugins/party/) has guest access on and this TV is the party player, the guest join link replaces the album art as a QR code. The art moves to a thumbnail beside the title, and the ambient card shows the code too. This needs the optional Music Assistant sign-in in Settings.
- **First-launch setup:** the app searches the local network for a Music Assistant server and fills in its address.
- **Sendspin pairing:** if the server asks for a pairing code, it's shown on screen.

## Remote keys

| Key | Now playing |
| --- | --- |
| OK | Play / pause |
| Left / Right | Previous / next track; hold to scrub |
| Rewind / Fast-forward | Seek 10 s |
| Up / Down | Volume |
| Red | Shuffle on / off |
| Green | Repeat: all, one, off |
| Yellow | Mute |
| Blue | Settings |
| Info | Show the key hints |
| Back | Press twice to exit |

On the Settings screen, the arrows move between fields, OK edits a field or presses Connect, and Back returns to the player.

## Setup on the TV

The first launch opens Settings:

1. **Server:** the Music Assistant host or IP. The app tries the local network first. A bare host becomes `ws://<host>:8927/sendspin`.
2. **Player name:** how the TV appears in Music Assistant.
3. **Music Assistant sign-in (optional):** a Music Assistant username and password, needed only for the party QR code. The app trades them for a long-lived API token and saves only that token on the TV, never the password. Clear the username to sign out. Signing in again or signing out revokes the old token on the server. Home Assistant sign-in isn't supported, because it needs a browser redirect; create a Music Assistant user with a password instead.

Then pick the player in Music Assistant and play something. The party QR code shows up within 20 seconds of guest access being turned on.

## Requirements

- webOS 22 (webOS 6) or later. The app needs Chrome 94+ for WebCodecs, which [sendspin-js](https://github.com/Sendspin/sendspin-js) uses to decode audio.
- Music Assistant with the Sendspin provider. The app talks to Sendspin on port 8927 and, for the party QR code only, to the Music Assistant API on port 8095.

## Layout

```
src/                 TypeScript sources (*.test.ts next to the code they test)
  main.ts            app entry: screens, key handling, wiring
  sendspin.ts        the only module that talks to sendspin-js
  app-state.ts       player state as the views see it
  controls.ts        remote keys -> actions on the now-playing screen
  scrub.ts           hold-to-scrub timing
  ambient.ts         ambient mode timing and drift
  screensaver.ts     declines the TV screensaver via tvpower
  ma-api.ts          Music Assistant API client: sign-in, tokens, commands
  party.ts           watches the Party plugin for this TV's join link
  account.ts         what the sign-in fields mean
  discovery.ts       local network search for a server
  settings.ts        saved server, player name and API token
  webos.ts           luna service calls
  views/             DOM code for each screen and overlay
app/                 everything that ships in the IPK
  appinfo.json       app metadata (id, version, icons, flags)
  index.html         markup and the SVG icon sprite
  css/main.css       1920x1080 layout with an overscan-safe margin
  js/main.js         build output (gitignored)
patches/             pnpm patch for sendspin-js (see below)
scripts/             build, deploy and install helpers (not shipped)
dist/                build output: .ipk + Homebrew Channel manifest
```

## Build

[scripts/build.mjs](scripts/build.mjs) bundles `src/main.ts` with esbuild into one IIFE at `app/js/main.js`, targeting Chrome 94. `tsc` only type-checks, and tests run with Vitest.

### sendspin-js patch

[patches/@sendspin__sendspin-js.patch](patches/@sendspin__sendspin-js.patch) makes sendspin-js use its Chromecast scheduling on webOS too. By default it schedules up to 20 s of audio ahead as thousands of small buffers. On an LG TV that saturates the audio thread, and playback stutters and cuts out. The Cast settings (1.5 s ahead) play cleanly. pnpm applies the patch on install; it's registered in [pnpm-workspace.yaml](pnpm-workspace.yaml). Drop it once sendspin-js handles webOS itself.

## Prerequisites

- [mise](https://mise.jdx.dev). `mise install` sets up the Node and pnpm versions pinned in [mise.toml](mise.toml), and puts `node_modules/.bin` on your PATH so `ares-*` commands work directly.
- `pnpm install`, which installs the `ares-*` CLI, the compiler toolchain and the manifest generator locally. pnpm settings, such as which packages may run install scripts, are in [pnpm-workspace.yaml](pnpm-workspace.yaml). pnpm 12 won't install packages published in the last 24 hours, so a brand-new release may take a day to resolve.
- A TV in one of these states:
  - **Developer Mode**: install the "Developer Mode" app from the LG Content Store and sign in with an LG developer account. The dev session expires. Extend it from the Developer Mode app, or dev-installed apps stop launching.
  - **Rooted with Homebrew Channel**: no expiry. See https://www.webosbrew.org/rooting. To use the `ares` CLI, turn on the SSH server in Homebrew Channel's settings.

## Develop

```sh
pnpm dev          # watch src/ and serve http://localhost:8080. Arrows + Enter, Esc = Back
pnpm test         # Vitest
pnpm typecheck    # tsc --noEmit
pnpm icons        # regenerate placeholder icons
```

In a desktop browser, luna calls (network search, screensaver) do nothing; the player itself works.

## Run on the TV

### Rooted TV with Homebrew Channel
1. In Homebrew Channel's settings, turn the SSH server on, then reboot the TV.
2. Add your key. Until a key is installed, the root password is `alpine`:
   `ssh root@<TV_IP> 'mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys' < ~/.ssh/id_ed25519.pub`
   Reboot the TV. Check that `ssh root@<TV_IP> 'echo ok'` works without a password, then turn telnet off in Homebrew Channel.
3. Register the TV. `privatekey` is a file name inside `~/.ssh`, not a path:
   `ares-setup-device -a tv -i "host=<TV_IP>" -i "port=22" -i "username=root" -i "privatekey=id_ed25519" -i "default=true"`

For a rooted TV, `pnpm run deploy` uses your own `ssh` instead of `ares-install`. The ares CLI can't run commands through Homebrew Channel's SSH server. The script uploads the IPK, installs it through `luna-send` over `ssh -tt`, because `luna-send` stays silent without a terminal, then launches the app. After installing, [scripts/tv-install.sh](scripts/tv-install.sh) also grants the app the `tv.management` permission; see [Screensaver](#screensaver).

### Developer Mode TV
Install the Developer Mode app from the LG Content Store and sign in. Turn on Dev Mode Status, then Key Server, and note the IP and passphrase. Then:

```sh
ares-setup-device -a tv -i "host=<TV_IP>" -i "port=9922" -i "username=prisoner" -i "default=true"
ares-novacom --getkey -d tv    # passphrase from the Developer Mode app
```

If that fails against the Dev Mode SSH server, add `HostKeyAlgorithms +ssh-rsa` and `PubkeyAcceptedKeyTypes +ssh-rsa` for the TV's host in `~/.ssh/config`. Dev Mode apps are removed when the session expires; extend it in the Developer Mode app.

### Build, install, debug

```sh
pnpm build && pnpm run deploy        # install + launch (TV_DEVICE=<name> to pick a non-default device)
pnpm launch                          # launch only
pnpm build:dev && pnpm run deploy    # unminified, with source maps
pnpm inspect                         # Web Inspector for the running app
```

`pnpm inspect` on a rooted TV tunnels the inspector on port 9998 over SSH to `http://localhost:9998`. That works even if Glasshouse firewalls the port. On a Developer Mode TV it runs `ares-inspect`.

If deploy reports `EHOSTUNREACH` or says it can't reach the TV, the TV is probably off or still waking up. Wait a few seconds and retry.

## Screensaver

webOS 10 starts its screensaver over apps unless they decline it through `luna://com.webos.service.tvpower/power2/registerScreenSaverRequest`. That call needs the `tv.management` permission group, which homebrew apps don't get. On a rooted TV, `pnpm run deploy` adds it to the app's file in `/var/luna-service2-dev/client-permissions.d/` after every install, since each install resets it, and runs `ls-control scan-services`.

Without the permission, for example on a Developer Mode TV or after installing from the Homebrew Channel store, the app falls back to the older `/power` category. webOS 10 ignores that, so LG's screensaver will still appear there; older webOS versions may honour it.

## Publishing to the Homebrew Channel repo

Before publishing, note that store installs don't run the deploy script, so they won't get the screensaver permission (see above). Making that work would need a small background service elevated by Homebrew Channel to hold the `/power2` registration for the app.

1. Change the app `id` in `app/appinfo.json` to one you own (reverse-domain, lowercase; don't use `com.lge.*`, `com.webos.*`, or `com.palm.*`), and bump `version` for every release.
2. Build the release with `SOURCE_URL=https://github.com/<you>/spincast pnpm build`.
3. Attach `dist/*.ipk` and `dist/*.manifest.json` to a GitHub release. The manifest names the IPK by a relative filename, so both files have to sit side by side.
4. Fork https://github.com/webosbrew/apps-repo and add `packages/<your-app-id>.yml`:

   ```yaml
   title: Spincast
   iconUri: https://raw.githubusercontent.com/<you>/spincast/main/app/largeIcon.png
   manifestUrl: https://github.com/<you>/spincast/releases/latest/download/<your-app-id>.manifest.json
   category: multimedia
   pool: main          # main = open source, non-free otherwise
   description: |
     What the app does.
   ```

## Notes

- `disableBackHistoryAPI: true` makes the Back key arrive as keyCode 461 so the app can handle it.
- `requiredACG: []` declares no access-control groups. The app does call luna services (network status for the server search, tvpower for the screensaver); homebrew installs don't enforce the declaration, but revisit it before publishing.
- `inspectable: true` allows remote DevTools.
- Magic Remote pointer events arrive as normal mouse events. Moving the pointer also wakes ambient mode.
