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

```sh
pnpm device:add   # once: interactive. Name the device (e.g. "tv"), enter its IP
                     # Dev Mode: port 9922, user "prisoner", then fetch the key
                     #   ares-novacom --device tv --getkey   (passphrase shown in the Dev Mode app)
                     # Rooted: port 22, user "root"
pnpm build        # typecheck + minified compile -> dist/org.spincast.app_0.0.1_all.ipk + manifest
pnpm build:dev    # same, but unminified with inline source maps (for ares-inspect)
TV_DEVICE=tv pnpm run deploy    # ares-install + ares-launch
TV_DEVICE=tv pnpm inspect   # Chrome DevTools attached to the running app
```

If `ares-shell`/`ares-novacom` fails against the Dev Mode SSH server, add these lines to `~/.ssh/config` for the TV's host:

```
HostKeyAlgorithms +ssh-rsa
PubkeyAcceptedKeyTypes +ssh-rsa
```

On a rooted TV you can also skip the CLI: copy the `.ipk` over and install it from Homebrew Channel, or use the webOS Dev Manager desktop app.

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
