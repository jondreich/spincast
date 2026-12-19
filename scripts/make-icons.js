#!/usr/bin/env node
// Generates placeholder launcher icons with no image dependencies.
// webOS expects icon.png at 80x80 and largeIcon.png at 130x130.
// Replace app/icon.png and app/largeIcon.png with real artwork whenever you like.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

// Draw a pink ring with a centre dot on a dark rounded square ("spin").
function render(size) {
  const bg = [0x10, 0x14, 0x18], fg = [0xff, 0x3d, 0x6e];
  const rows = [];
  const c = size / 2, rOuter = size * 0.36, rInner = size * 0.24, rDot = size * 0.07;
  const corner = size * 0.18;
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4); // filter byte + RGBA
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      // rounded-square mask
      const qx = Math.max(Math.abs(px - c) - (c - corner), 0);
      const qy = Math.max(Math.abs(py - c) - (c - corner), 0);
      const inSquare = Math.hypot(qx, qy) <= corner;
      const d = Math.hypot(px - c, py - c);
      const inRing = d <= rOuter && d >= rInner;
      const inDot = d <= rDot;
      const col = inRing || inDot ? fg : bg;
      const o = 1 + x * 4;
      row[o] = col[0]; row[o + 1] = col[1]; row[o + 2] = col[2];
      row[o + 3] = inSquare ? 255 : 0;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const appDir = path.join(__dirname, '..', 'app');
for (const [name, size] of [['icon.png', 80], ['largeIcon.png', 130]]) {
  fs.writeFileSync(path.join(appDir, name), render(size));
  console.log(`wrote app/${name} (${size}x${size})`);
}
