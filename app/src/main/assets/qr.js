"use strict";
// QR codes (byte mode, error correction M, versions 1 to 10), enough for links and addresses.
const QR_ECC = [10,16,26,18,24,16,18,22,22,26], QR_BLOCKS = [1,1,1,2,2,4,4,4,5,5];
function qrMatrix(text){
  const bytes = [...new TextEncoder().encode(text)];
  let v = 0, total = 0, data = 0;
  for (let n = 1; n <= 10 && !v; n++) {
    let raw = (16 * n + 128) * n + 64;
    if (n >= 2) { const a = Math.floor(n / 7) + 2; raw -= (25 * a - 10) * a - 55; if (n >= 7) raw -= 36; }
    const room = (raw >> 3) - QR_ECC[n - 1] * QR_BLOCKS[n - 1];
    if (4 + (n > 9 ? 16 : 8) + bytes.length * 8 <= room * 8) { v = n; total = raw >> 3; data = room; }
  }
  if (!v) return null;
  const bits = [], put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push(val >>> i & 1); };
  put(4, 4); put(bytes.length, v > 9 ? 16 : 8); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, data * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let pad = 236; words.length < data; pad ^= 236 ^ 17) words.push(pad);
  // Reed-Solomon over GF(256)
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  const ecc = QR_ECC[v - 1], blocks = QR_BLOCKS[v - 1], gen = Array(ecc).fill(0);
  gen[ecc - 1] = 1;
  for (let i = 0, root = 1; i < ecc; i++, root = mul(root, 2)) for (let j = 0; j < ecc; j++) gen[j] = mul(gen[j], root) ^ (gen[j + 1] || 0);
  const short = Math.floor(data / blocks), longer = data % blocks, parts = [], checks = [];
  for (let i = 0, at = 0; i < blocks; i++) {
    const part = words.slice(at, at += short + (i >= blocks - longer ? 1 : 0)), rem = Array(ecc).fill(0);
    for (const b of part) { const f = b ^ rem.shift(); rem.push(0); gen.forEach((g, j) => rem[j] ^= mul(g, f)); }
    parts.push(part); checks.push(rem);
  }
  const out = [];
  for (let i = 0; i <= short; i++) for (const p of parts) if (i < p.length) out.push(p[i]);
  for (let i = 0; i < ecc; i++) for (const c of checks) out.push(c[i]);

  const size = v * 4 + 17, grid = Array.from({length:size}, () => Array(size).fill(false)), fixed = grid.map(r => r.slice());
  const set = (x, y, dark) => { grid[y][x] = !!dark; fixed[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
    if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
  }
  if (v > 1) {
    const n = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, spots = [6];
    for (let p = size - 7; spots.length < n; p -= step) spots.splice(1, 0, p);
    spots.forEach((cx, i) => spots.forEach((cy, j) => {
      if (i === 0 && j === 0 || i === 0 && j === n - 1 || i === n - 1 && j === 0) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const format = mask => {
    let rem = mask; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412, bit = i => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (v >= 7) {
    let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const info = (v << 12) | rem;
    for (let i = 0; i < 18; i++) { const bit = (info >>> i) & 1, a = size - 11 + i % 3, b = Math.floor(i / 3); set(a, b, bit); set(b, a, bit); }
  }
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let n = 0; n < size; n++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - n : n;
      if (!fixed[y][x] && i < total * 8) { grid[y][x] = !!((out[i >>> 3] >>> (7 - (i & 7))) & 1); i++; }
    }
  }
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = m => grid.forEach((row, y) => row.forEach((d, x) => { if (!fixed[y][x] && MASKS[m](x, y) === 0) row[x] = !d; }));
  // the mask with the fewest long runs, solid blocks and imbalance reads best
  const penalty = () => {
    let p = 0, dark = 0;
    for (let a = 0; a < size; a++) for (const get of [b => grid[a][b], b => grid[b][a]])
      for (let b = 1, run = 1; b < size; b++) { run = get(b) === get(b - 1) ? run + 1 : 1; if (run === 5) p += 3; else if (run > 5) p++; }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (grid[y][x]) dark++;
      if (x && y && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y - 1][x - 1]) p += 3;
    }
    return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
  };
  let best = 0, least = Infinity;
  for (let m = 0; m < 8; m++) { flip(m); format(m); const p = penalty(); if (p < least) { least = p; best = m; } flip(m); }
  flip(best); format(best);
  return grid;
}
// A square picture with the quiet white border that scanners need.
function qrPicture(text){
  const grid = qrMatrix(text);
  if (!grid) return null;
  const cell = Math.max(6, Math.floor(600 / (grid.length + 8))), side = cell * (grid.length + 8);
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = side;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, side, side); g.fillStyle = "#000000";
  grid.forEach((row, y) => row.forEach((dark, x) => { if (dark) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell); }));
  return c;
}
