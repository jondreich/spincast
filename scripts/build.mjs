#!/usr/bin/env node
// Compiles src/*.ts into app/js/main.js, runnable on old webOS browsers.
//
//   node scripts/build.mjs           production: minified, no source maps
//   node scripts/build.mjs --dev     dev: inline source maps
//   node scripts/build.mjs --watch   dev build + rebuild on change + serve app/ on :8080
//
// Pipeline: SWC strips types, lowers syntax to the target and imports only the
// core-js polyfills the code actually uses, then esbuild bundles it into one IIFE.
// (TypeScript 7 can no longer emit ES5, and esbuild cannot lower to ES5 itself.)
// The output is then parsed as ES5 so newer syntax can't slip through.
import * as esbuild from 'esbuild';
import { transform } from '@swc/core';
import { parse } from 'acorn';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Oldest browser to support. webOS 3.x = Chromium 38, 4.x = 53, 5.x = 68, 6.x = 79.
// Raising this shrinks the bundle (fewer polyfills and helpers).
const TARGET_CHROME = '38';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'app', 'js', 'main.js');
const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');
const coreJsVersion = createRequire(import.meta.url)('core-js/package.json').version;

const swcPlugin = {
  name: 'swc',
  setup(build) {
    build.onLoad({ filter: /\.ts$/ }, async (args) => {
      const result = await transform(await readFile(args.path, 'utf8'), {
        filename: args.path,
        sourceMaps: dev ? 'inline' : false,
        jsc: { parser: { syntax: 'typescript' } },
        env: { targets: { chrome: TARGET_CHROME }, mode: 'usage', coreJs: coreJsVersion },
      });
      return { contents: result.code, loader: 'js' };
    });
  },
};

const checkEs5 = {
  name: 'check-es5',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length) return;
      const code = await readFile(outfile, 'utf8');
      try {
        parse(code, { ecmaVersion: 5, sourceType: 'script' });
        const kb = (Buffer.byteLength(code) / 1024).toFixed(1);
        console.log(`built app/js/main.js (${kb} KiB, chrome ${TARGET_CHROME})`);
      } catch (err) {
        console.error(`app/js/main.js is not valid ES5: ${err.message}`);
        console.error(code.split('\n')[err.loc.line - 1].slice(Math.max(0, err.loc.column - 60), err.loc.column + 60));
        if (!watch) process.exit(1);
      }
    });
  },
};

const options = {
  entryPoints: [path.join(root, 'src', 'main.ts')],
  outfile,
  bundle: true,
  format: 'iife',
  target: 'es5',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  logLevel: 'warning',
  plugins: [swcPlugin, checkEs5],
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: path.join(root, 'app'), port: Number(process.env.PORT) || 8080 });
  console.log(`watching src/, serving app/ at http://localhost:${port}`);
} else {
  await esbuild.build(options);
}
