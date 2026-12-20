#!/usr/bin/env node
// Bundles src/main.ts into app/js/main.js with esbuild.
//
//   node scripts/build.mjs           production: minified, no source maps
//   node scripts/build.mjs --dev     dev: inline source maps
//   node scripts/build.mjs --watch   dev build + rebuild on change + serve app/ on :8080
//
// Target: Chrome 94, the first version with WebCodecs AudioDecoder, which
// sendspin-js needs. That means webOS 22 (webOS 6.x) or later in practice.
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGET = 'chrome94';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');

const options = {
  entryPoints: [path.join(root, 'src', 'main.ts')],
  outfile: path.join(root, 'app', 'js', 'main.js'),
  bundle: true,
  format: 'iife',
  target: TARGET,
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: path.join(root, 'app'), port: Number(process.env.PORT) || 8080 });
  console.log(`watching src/, serving app/ at http://localhost:${port}`);
} else {
  await esbuild.build(options);
}
