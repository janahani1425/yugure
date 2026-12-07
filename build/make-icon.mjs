// Draws the Yugure app icon as 64×64 pixel art (sunset, mountain, sakura flower),
// scales it up crisply for every size macOS wants, and builds icon.icns with iconutil.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const N = 64, px = new Uint8Array(N * N * 4);
const lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const set = (x, y, c, a = 255) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = a; };
const get = (x, y) => { const i = (y * N + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
const inRound = (x, y) => { const r = 13, cx = Math.min(Math.max(x, r), N - 1 - r), cy = Math.min(Math.max(y, r), N - 1 - r); return Math.hypot(x - cx, y - cy) <= r + 0.3; };

const SKY = [[0, [62, 78, 128]], [0.35, [120, 100, 156]], [0.62, [228, 146, 136]], [0.8, [255, 190, 136]], [1, [255, 214, 150]]];
const grad = t => { for (let i = 1; i < SKY.length; i++) if (t <= SKY[i][0]) { const [a, ca] = SKY[i - 1], [b, cb] = SKY[i]; return mix(ca, cb, (t - a) / (b - a)); } return SKY[SKY.length - 1][1]; };
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const q = (c, x, y) => c.map(v => Math.max(0, Math.min(255, Math.round((v + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 14) / 14) * 14)));

for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  if (!inRound(x, y)) continue;
  let c = grad(y / 44);
  const d = Math.hypot((x - 46) * 1.2, y - 41); c = mix(c, [255, 222, 168], Math.min(1, Math.exp(-d * d / 160) * 0.8));
  set(x, y, q(c, x, y));
}
// sun
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 46, y - 41); if (d < 6 && inRound(x, y)) set(x, y, d < 4.6 ? [255, 248, 228] : [255, 232, 190]); }
// mountain with snow
for (let y = 18; y < 46; y++) for (let x = 0; x < N; x++) {
  const peakX = 26, half = (y - 18) * 1.15;
  if (Math.abs(x - peakX) <= half && inRound(x, y)) { const lit = x > peakX; let c = lit ? [176, 116, 150] : [86, 74, 126]; if (y < 27 + ((x * 7) % 3)) c = lit ? [255, 214, 216] : [176, 170, 210]; set(x, y, c); }
}
// valley, field and lake
for (let y = 44; y < N; y++) for (let x = 0; x < N; x++) {
  if (!inRound(x, y)) continue;
  let c = y < 47 ? [242, 166, 128] : mix([234, 160, 100], [150, 86, 80], (y - 47) / 17);
  if (Math.hypot((x - 36) / 10, (y - 53) / 2.6) < 1) c = y < 53 ? [206, 196, 232] : [246, 190, 202];
  set(x, y, q(c, x, y));
  if (y > 48 && (x * 13 + y * 7) % 11 === 0) set(x, y, [255, 214, 150]);
}
// sakura flower (5 petals with notches) in the top-left
const FX = 17, FY = 17;
for (let y = 0; y < 36; y++) for (let x = 0; x < 36; x++) {
  const dx = x + 0.5 - FX, dy = y + 0.5 - FY, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI / 2;
  const petal = Math.abs(Math.cos(a * 2.5)), edge = 4 + 9.5 * Math.pow(petal, 0.6);
  if (r < edge && !(petal > 0.975 && r > edge - 2.6) && inRound(x, y)) {
    const shade = (dx + dy) / 20; let c = mix([252, 196, 214], [214, 120, 162], Math.max(0, Math.min(1, 0.35 + shade)));
    if (r > edge - 1.2) c = [176, 82, 128];
    set(x, y, c);
  }
}
for (let y = 0; y < 36; y++) for (let x = 0; x < 36; x++) { const r = Math.hypot(x + 0.5 - FX, y + 0.5 - FY); if (r < 2.6) set(x, y, r < 1.4 ? [255, 236, 170] : [230, 110, 140]); }
for (const [a, l] of [[0.3, 5], [1.55, 5.5], [2.8, 5], [4.1, 5.5], [5.3, 5]]) set(Math.round(FX + Math.cos(a - Math.PI / 2) * l), Math.round(FY + Math.sin(a - Math.PI / 2) * l), [255, 220, 120]);
// soft dark rim
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inRound(x, y) && (!inRound(x - 1, y) || !inRound(x + 1, y) || !inRound(x, y - 1) || !inRound(x, y + 1))) set(x, y, mix(get(x, y), [40, 30, 60], 0.45));

// ---- PNG writer ----
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = buf => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
function png(size) {
  const s = size / N, raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; for (let x = 0; x < size; x++) { const i = (Math.floor(y / s) * N + Math.floor(x / s)) * 4, o = y * (size * 4 + 1) + 1 + x * 4; raw[o] = px[i]; raw[o + 1] = px[i + 1]; raw[o + 2] = px[i + 2]; raw[o + 3] = px[i + 3]; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const set_ = join(here, 'icon.iconset');
rmSync(set_, { recursive: true, force: true }); mkdirSync(set_, { recursive: true });
for (const s of [16, 32, 128, 256, 512]) { writeFileSync(join(set_, `icon_${s}x${s}.png`), png(s)); writeFileSync(join(set_, `icon_${s}x${s}@2x.png`), png(s * 2)); }
writeFileSync(join(here, 'icon.png'), png(512));
execFileSync('iconutil', ['-c', 'icns', set_, '-o', join(here, 'icon.icns')]);
rmSync(set_, { recursive: true, force: true });
console.log('icon.icns ready');
