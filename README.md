# Spincast

A minimal LG webOS TV homebrew web app written in TypeScript and packaged as an `.ipk`.

## Layout

```
src/                 TypeScript sources
  main.ts            app entry: actions, key handling, pointer support
  focus.ts           spatial focus navigation for remote arrow keys
  keys.ts            remote key codes (Back = 461, colour keys 403-406, ...)
app/                 everything that ships in the IPK
  appinfo.json       app metadata (id, version, icons, flags)
  index.html
  css/main.css       1920x1080 layout with an overscan-safe margin
  js/main.js         build output (gitignored)
  icon.png           80x80 launcher icon
  largeIcon.png      130x130 icon
scripts/             build and dev helpers (not shipped)
dist/                build output: .ipk + Homebrew Channel manifest
```

## How the TypeScript build works

Older TVs ship old browsers (webOS 3.x runs Chromium 38), so the output has to be ES5. TypeScript 7 can no longer emit ES5, and esbuild can't lower code that far. [scripts/build.mjs](scripts/build.mjs) does this instead:

1. `tsc` type-checks only (`noEmit`).
2. SWC strips the types, lowers the syntax for `chrome 38`, and imports just the core-js polyfills the code uses.
3. esbuild bundles everything into a single IIFE at `app/js/main.js`.
4. acorn parses the bundle as ES5, and the build fails if anything newer got through.

To drop old TVs, raise `TARGET_CHROME` in `scripts/build.mjs` (webOS 4 = 53, 5 = 68, 6 = 79). The bundle gets smaller.

## Prerequisites

- [mise](https://mise.jdx.dev). `mise install` sets up the Node and pnpm versions pinned in [mise.toml](mise.toml), and puts `node_modules/.bin` on your PATH so `ares-*` commands work directly.
- `pnpm install`, which installs the `ares-*` CLI, the compiler toolchain and the manifest generator locally. pnpm settings, such as which packages may run install scripts, are in [pnpm-workspace.yaml](pnpm-workspace.yaml). pnpm 12 won't install packages published in the last 24 hours, so a brand-new release may take a day to resolve.
- A TV in one of these states:
  - **Developer Mode**: install the "Developer Mode" app from the LG Content Store and sign in with an LG developer account. The dev session expires. Extend it from the Developer Mode app, or dev-installed apps stop launching.
  - **Rooted with Homebrew Channel**: no expiry. See https://www.webosbrew.org/rooting. To use the `ares` CLI, turn on the SSH server in Homebrew Channel's settings.

## Develop

```sh
pnpm dev          # watch src/ and serve http://localhost:8080. Arrows + Enter, Esc = Back
pnpm typecheck    # tsc --noEmit
pnpm icons        # regenerate placeholder icons
```

## Run on the TV

### Rooted TV with Homebrew Channel
1. In Homebrew Channel's settings, turn the SSH server on, then reboot the TV.
2. Add your key. Until a key is installed, the root password is `alpine`:
   `ssh root@<TV_IP> 'mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys' < ~/.ssh/id_ed25519.pub`
   Reboot the TV. Check that `ssh root@<TV_IP> 'echo ok'` works without a password, then turn telnet off in Homebrew Channel.
3. Register the TV. `privatekey` is a file name inside `~/.ssh`, not a path:
   `ares-setup-device -a tv -i "host=<TV_IP>" -i "port=22" -i "username=root" -i "privatekey=id_ed25519" -i "default=true"`

For a rooted TV, `pnpm run deploy` uses your own `ssh` instead of `ares-install`. The ares CLI can't run commands through Homebrew Channel's SSH server. The script uploads the IPK, installs it through `luna-send` over `ssh -tt`, because `luna-send` stays silent without a terminal, then launches the app.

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

## Publishing to the Homebrew Channel repo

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

- `disableBackHistoryAPI: true` makes the Back key arrive as keyCode 461 so the app can handle it. Here, Back clears the output and then exits via `window.close()`.
- `requiredACG: []` declares that the app calls no Luna Bus APIs. Newer CLI versions warn when the field is missing.
- `inspectable: true` allows remote DevTools.
- Magic Remote pointer events arrive as normal mouse events, so tiles also focus on hover.
