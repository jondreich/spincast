#!/usr/bin/env node
// Writes dist/<id>.manifest.json for the Homebrew Channel, from the built IPK.
// Set SOURCE_URL and ICON_URL (or edit the defaults) before publishing.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const appinfoPath = path.join(root, 'app', 'appinfo.json');
const appinfo = JSON.parse(fs.readFileSync(appinfoPath, 'utf8'));
const ipk = path.join(root, 'dist', `${appinfo.id}_${appinfo.version}_all.ipk`);
if (!fs.existsSync(ipk)) {
  console.error(`Missing ${path.relative(root, ipk)}. Run "npm run package" first.`);
  process.exit(1);
}

const sourceUrl = process.env.SOURCE_URL || 'https://github.com/YOUR_USER/spincast';
const iconUrl = process.env.ICON_URL || `${sourceUrl.replace('github.com', 'raw.githubusercontent.com')}/main/app/largeIcon.png`;
const out = path.join(root, 'dist', `${appinfo.id}.manifest.json`);

execFileSync(path.join(root, 'node_modules', '.bin', 'webosbrew-gen-manifest'), [
  '-a', appinfoPath,
  '-p', ipk,
  '-o', out,
  '-i', iconUrl,
  '-l', sourceUrl,
], { stdio: 'inherit' });
console.log(`wrote ${path.relative(root, out)}`);
