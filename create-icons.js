// Generates icons/icon16.png, icon48.png, icon128.png
// Run with: node create-icons.js
const zlib = require('zlib');
const fs = require('fs');

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n) {
  return Buffer.from([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = u32(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([u32(data.length), typeBuf, data, crcBuf]);
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const s = (p1x, p1y, p2x, p2y, p3x, p3y) =>
    (p1x - p3x) * (p2y - p3y) - (p2x - p3x) * (p1y - p3y);
  const d1 = s(px, py, ax, ay, bx, by);
  const d2 = s(px, py, bx, by, cx, cy);
  const d3 = s(px, py, cx, cy, ax, ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function makePNG(size) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])]);
  const ihdr = chunk('IHDR', ihdrData);

  // Draw: red background, rounded white play triangle
  const ax = Math.round(size * 0.28), ay = Math.round(size * 0.22);
  const bx = Math.round(size * 0.28), by = Math.round(size * 0.78);
  const cx = Math.round(size * 0.76), cy = Math.round(size * 0.50);

  const rowSize = 1 + size * 3;
  const raw = Buffer.alloc(size * rowSize);
  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const offset = y * rowSize + 1 + x * 3;
      if (inTriangle(x, y, ax, ay, bx, by, cx, cy)) {
        raw[offset] = 255; raw[offset + 1] = 255; raw[offset + 2] = 255;
      } else {
        raw[offset] = 255; raw[offset + 1] = 0; raw[offset + 2] = 0;
      }
    }
  }

  const idat = chunk('IDAT', zlib.deflateSync(raw));
  const iend = chunk('IEND', Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, idat, iend]);
}

fs.mkdirSync('icons', { recursive: true });
for (const size of [16, 48, 128]) {
  fs.writeFileSync(`icons/icon${size}.png`, makePNG(size));
  console.log(`Created icons/icon${size}.png (${size}x${size})`);
}
