#!/usr/bin/env node
// Installs the newest IPK from dist/ on the TV and launches it.
//   npm run deploy               install + launch
//   npm run launch               launch only
//   npm run inspect              open Web Inspector for the running app
// Target device: TV_DEVICE env var, else the CLI's default device.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const appinfo = JSON.parse(fs.readFileSync(path.join(root, 'app', 'appinfo.json'), 'utf8'));
const device = process.env.TV_DEVICE ? ['-d', process.env.TV_DEVICE] : [];
const run = (cmd, args) => {
  console.log('$', cmd, args.join(' '));
  execFileSync(path.join(root, 'node_modules', '.bin', cmd), args, { stdio: 'inherit' });
};

const mode = process.argv[2];

if (mode === '--inspect') {
  run('ares-inspect', [...device, '--app', appinfo.id, '--open']);
  process.exit(0);
}

if (mode !== '--launch-only') {
  const ipk = path.join(root, 'dist', `${appinfo.id}_${appinfo.version}_all.ipk`);
  if (!fs.existsSync(ipk)) {
    console.error(`Missing ${path.relative(root, ipk)}. Run "npm run package" first.`);
    process.exit(1);
  }
  run('ares-install', [...device, ipk]);
}
run('ares-launch', [...device, appinfo.id]);
