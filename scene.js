// Yugure — the living scene. Everything is drawn in code on a low-res buffer
// (1 scene pixel = 3 screen points) and scaled up with pixelated rendering.
//
// Layers are pre-rendered once per "time of day" (dawn, day, sunset, night) and
// cross-faded, so each frame is mostly a few drawImage calls.
'use strict';
(function () {
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
function grad(st, t) { t = clamp(t, 0, 1); for (let i = 1; i < st.length; i++) if (t <= st[i][0]) { const [a, ca] = st[i - 1], [b, cb] = st[i]; return mix(ca, cb, (t - a) / (b - a)); } return st[st.length - 1][1]; }
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.5), bay = (x, y) => BAY[(y & 3) * 4 + (x & 3)];
const qz = (c, x, y, s = 8) => { const b = bay(x, y) * s; return [clamp(Math.round((c[0] + b) / s) * s, 0, 255), clamp(Math.round((c[1] + b) / s) * s, 0, 255), clamp(Math.round((c[2] + b) / s) * s, 0, 255)]; };
function hash(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vn(x, y, p, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  let x0 = xi, x1 = xi + 1; if (p) { x0 = ((x0 % p) + p) % p; x1 = ((x1 % p) + p) % p; }
  return lerp(lerp(hash(x0, yi, s), hash(x1, yi, s), u), lerp(hash(x0, yi + 1, s), hash(x1, yi + 1, s), u), v);
}
function fbm(x, y, p, s, o = 5) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += a * vn(x * f, y * f, p ? p * f : 0, s + i * 17); n += a; a *= 0.5; f *= 2; } return t / n; }
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const put = (d, i, c, a = 255) => { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a; };
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function disc(g, x, y, r, col) { g.fillStyle = col; const ri = Math.ceil(r); for (let dy = -ri; dy <= ri; dy++) { const w = Math.sqrt(Math.max(0, r * r - dy * dy)); if (w < 0.4) continue; g.fillRect(Math.round(x - w), Math.round(y) + dy, Math.max(1, Math.round(2 * w)), 1); } }

// ---------------- sakura bloom from the clock ----------------
// 0.32 = buds only, 1.17 = full bloom. Opens 05–09, full all day, closes 18–22.
const BUDS_ONLY = 0.32, FULL = 1.17;
function bloomForHour(h) {
  if (h < 5 || h >= 22) return BUDS_ONLY;
  if (h < 9) return lerp(BUDS_ONLY, FULL, smooth((h - 5) / 4));
  if (h < 18) return FULL;
  return lerp(FULL, BUDS_ONLY, smooth((h - 18) / 4));
}

// ---------------- times of day ----------------
// Each key has its own sky, sun or moon, and a colour transform for the land, clouds and foreground.
const KEYS = {
  sunset: {
    sky: [[0, [62, 78, 128]], [0.3, [94, 96, 148]], [0.55, [172, 118, 152]], [0.75, [234, 146, 132]], [0.9, [255, 184, 134]], [1, [255, 212, 150]]],
    sun: { x: 0.8, y: 0.64, r: 8.5, core: [255, 248, 228], ring: [255, 232, 190], glow: [255, 214, 156], gs: 1, rays: 1 },
    land: c => c, cloud: c => c, fg: { c: [255, 255, 255], a: 0 },
  },
  dawn: {
    sky: [[0, [66, 80, 138]], [0.35, [128, 124, 180]], [0.7, [236, 170, 186]], [0.9, [255, 204, 178]], [1, [255, 226, 192]]],
    sun: { x: 0.8, y: 0.668, r: 8, core: [255, 250, 238], ring: [255, 228, 204], glow: [255, 208, 198], gs: 0.75, rays: 0.6 },
    land: c => { const l = lum(c); return mix(mix(c, [l, l * 0.86, l * 0.94], 0.3), [255, 204, 218], 0.07); },
    cloud: c => { const l = lum(c); return mix(c, [l * 1.04 + 18, l * 0.9 + 10, l + 30], 0.4); },
    fg: { c: [255, 200, 218], a: 0.08 },
  },
  day: {
    sky: [[0, [64, 120, 204]], [0.5, [108, 168, 232]], [0.85, [172, 212, 244]], [1, [212, 232, 246]]],
    sun: { x: 0.78, y: 0.16, r: 6.5, core: [255, 255, 248], ring: [255, 250, 224], glow: [255, 250, 228], gs: 0.45, rays: 0 },
    land: (c, y, H) => { const l = lum(c), field = y > 0.72 * H; let o = mix(c, [l, l, l], field ? 0.22 : 0.45); return [o[0] * 0.93 + 4, o[1] * 1.0 + 10, o[2] * (field ? 0.92 : 1.08) + (field ? 6 : 20)]; },
    cloud: c => { const l = lum(c); return mix(c, [l * 0.8 + 78, l * 0.8 + 84, l * 0.8 + 96], 0.9); },
    fg: { c: [214, 232, 250], a: 0.1 },
  },
  night: {
    sky: [[0, [12, 16, 42]], [0.5, [26, 30, 70]], [0.85, [50, 44, 94]], [1, [74, 58, 108]]],
    sun: { x: 0.78, y: 0.2, r: 7, core: [236, 238, 252], ring: [190, 196, 236], glow: [160, 172, 236], gs: 0.4, rays: 0 },
    moon: true, stars: true,
    land: c => { const l = lum(c); return [l * 0.28 + 8, l * 0.34 + 12, l * 0.56 + 30]; },
    cloud: c => { const l = lum(c); return [l * 0.34 + 12, l * 0.38 + 16, l * 0.58 + 38]; },
    fg: { c: [24, 28, 68], a: 0.68 },
  },
};
const SCHED = [[0, 'night'], [4.6, 'night'], [5.9, 'dawn'], [7.4, 'day'], [16.2, 'day'], [17.4, 'sunset'], [18.5, 'sunset'], [19.6, 'night'], [24, 'night']];
function todBlend(h) {
  h = ((h % 24) + 24) % 24;
  for (let i = 1; i < SCHED.length; i++) if (h <= SCHED[i][0]) {
    const [a, ka] = SCHED[i - 1], [b, kb] = SCHED[i];
    return ka === kb ? { A: ka, B: kb, f: 0 } : { A: ka, B: kb, f: smooth((h - a) / (b - a)) };
  }
  return { A: 'night', B: 'night', f: 0 };
}
const weightOf = (bl, key) => (bl.A === key ? 1 - bl.f : 0) + (bl.B === key ? bl.f : 0);

// ---------------- music: ribbons of petals riding the wind ----------------
// Each wind path maps a place s (0..1) along the ribbon to a point on screen (fractions of W, H).
const TAU = Math.PI * 2;
const WINDS = [
  (s, t) => [lerp(0.1, 1.08, s), 0.3 + Math.sin(s * 6 - t * 1.4) * 0.06 - s * 0.06],                                  // a breeze from the tree across the sky
  (s, t) => { const a = s * 4 * Math.PI + t * 0.9, r = 0.03 + 0.15 * s; return [0.56 + Math.cos(a) * r * 0.62, 0.4 + Math.sin(a) * r]; }, // a soft swirl
  (s, t, i) => [lerp(-0.05, 1.05, s), 0.27 + Math.sin(s * 5 + t * 1.2 + (i % 2 ? Math.PI : 0)) * 0.07],                  // two braided ribbons
  (s, t) => { const a = s * TAU + t * 0.4; return [0.5 + Math.sin(a) * 0.3, 0.33 + Math.sin(2 * a) * 0.08]; },          // a slow loop over the mountain
  (s, t) => [lerp(0.08, 0.95, s), 0.18 + s * 0.42 + Math.sin(s * 9 + t * 2) * 0.03],                                   // a long glide down to the lake
];

function build(canvas, W, H) {
  const k = H / 300, HOR = 0.665, BASEY = Math.round(HOR * H);
  const R = rng(42);
  function glowAt(x, y, sx, sy, rays) {
    const dx = (x - sx) / W * 1.5, dy = (y - sy) / H, d2 = dx * dx + dy * dy;
    let ray = 0; if (rays) { const ang = Math.atan2(dy, dx); ray = Math.pow(0.5 + 0.5 * Math.sin(ang * 13 + Math.sin(ang * 4) * 2), 8) * Math.exp(-Math.sqrt(d2) * 3.5) * 0.35 * rays; }
    return Math.exp(-d2 * 9) * 0.7 + Math.exp(-d2 * 90) * 0.6 + ray;
  }
  const SUNX = KEYS.sunset.sun.x * W;

  // ---------- clouds (tileable base texture, coloured per time of day) ----------
  const CW = W * 2, CH = Math.round(H * 0.64), CP = 10;
  const D = (x, y) => fbm(x / CW * CP, y / CH * 4.2, CP, 3, 6);
  const cloudsBase = mk(CW, CH); {
    const c = cloudsBase.getContext('2d'), im = c.createImageData(CW, CH), d = im.data, ldx = 0.35 * 5 * k, ldy = 0.94 * 5 * k;
    for (let y = 0; y < CH; y++) {
      const ny = y / H, kk = clamp(ny / 0.6, 0, 1), th = 0.5 + Math.max(0, ny - 0.42) * 1.5;
      const T = [mix([92, 76, 126], [150, 84, 106], kk), mix([162, 102, 142], [222, 118, 110], kk), mix([216, 136, 148], [250, 158, 120], kk), mix([246, 184, 172], [255, 210, 154], kk)];
      for (let x = 0; x < CW; x++) {
        const dn = D(x, y), m = dn - th; if (m < 0) continue;
        const l = dn - D(x + ldx, y + ldy), t = 1.1 + l * 40 - Math.max(0, m - 0.08) * 4;
        put(d, (y * CW + x) * 4, T[clamp(Math.floor(t + bay(x, y) * 0.9), 0, 3)]);
      }
    }
    c.putImageData(im, 0, 0);
  }

  // ---------- land: mountain, valley, field, lake ----------
  const PX = 0.37 * W, PY = 0.35 * H, LF = 0, RF = 0.74 * W;
  const mr = [], f1 = [], f2 = [], mid = [], ft = [], snow = [];
  for (let x = 0; x < W; x++) {
    const t = x < PX ? (PX - x) / (PX - LF) : (x - PX) / (RF - PX);
    mr[x] = PY + (BASEY - PY) * Math.pow(clamp(t, 0, 1.2), 0.78) + (fbm(x * 0.04 / k, 0.5, 0, 11, 4) - 0.5) * 18 * k * t + (fbm(x * 0.2 / k, 0.5, 0, 12, 3) - 0.5) * 5 * k * t;
    f1[x] = BASEY - 4 * k - fbm(x * 0.015 / k, 3.3, 0, 5, 4) * 24 * k; f2[x] = BASEY - k - fbm(x * 0.03 / k, 8.1, 0, 6, 4) * 13 * k;
    mid[x] = 0.715 * H - fbm(x * 0.025 / k, 1.7, 0, 9, 4) * 12 * k + (x / W > 0.42 ? (x / W - 0.42) * 140 * k : 0);
    ft[x] = Math.round(0.726 * H + Math.sin(x * 0.018 / k) * 2 * k); snow[x] = PY + 0.085 * H + (fbm(x * 0.08 / k, 7, 0, 13, 4) - 0.5) * 18 * k;
  }
  const FIELD = [[0, [240, 168, 106]], [0.35, [222, 142, 90]], [0.7, [176, 102, 80]], [1, [118, 70, 78]]];
  const LX = 0.5 * W, LY = 0.79 * H, LRX = 0.19 * W, LRY = 0.048 * H;
  const lakeMask = mk(W, H), lakeBuf = mk(W, H), lmIm = lakeMask.getContext('2d').createImageData(W, H), lmd = lmIm.data;
  let LX0 = W, LX1 = 0, LY0 = H, LY1 = 0;
  const inLake = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && lmd[(y * W + x) * 4 + 3] === 255; };
  const landBase = mk(W, H); {
    const c = landBase.getContext('2d'), im = c.createImageData(W, H), d = im.data;
    for (let y = Math.floor(PY - 4); y < H; y++) for (let x = 0; x < W; x++) {
      let col = null, s = 8;
      if (y >= ft[x]) {
        const ex = (x - LX) / LRX, ey = (y - LY) / LRY, e = ex * ex + ey * ey, en = e + (fbm(x * 0.12 / k, y * 0.4 / k, 0, 55, 3) - 0.5) * 0.35;
        if (en < 1) {
          if (en > 0.84) col = ey < 0 ? [150, 96, 108] : [232, 176, 132];
          else { col = [170, 150, 190]; lmd[(y * W + x) * 4 + 3] = 255; LX0 = Math.min(LX0, x); LX1 = Math.max(LX1, x); LY0 = Math.min(LY0, y); LY1 = Math.max(LY1, y); }
        } else {
          const fy = (y - ft[x]) / (H - ft[x]), n = fbm(x * 0.09 / k, y * 0.3 / k, 0, 41, 4);
          col = grad(FIELD, fy); col = mix(col, n > 0.5 ? [255, 214, 152] : [110, 66, 70], Math.abs(n - 0.5) * 1.5); s = 10;
        }
      } else if (x < 0.62 * W && y >= mid[x]) { const h = (y - mid[x]) / (12 * k); col = y - mid[x] < 1.2 ? [200, 124, 112] : mix([150, 88, 92], [122, 72, 84], clamp(h, 0, 1)); }
      else if (y >= BASEY) {
        const vy = (y - BASEY) / (ft[x] - BASEY + 0.01), sv = fbm(x * 0.03 / k, y * 0.5 / k, 0, 31, 4); col = mix([240, 158, 124], [212, 126, 100], vy);
        if (sv > 0.57) col = mix(col, [255, 208, 170], 0.8); else if (sv < 0.4) col = mix(col, [162, 98, 106], 0.5);
        if (Math.abs(x - SUNX) < 28 * k * (1 - vy * 0.5) && sv > 0.46) col = [255, 234, 188];
      } else if (y >= mr[x]) {
        const tt = clamp((y - PY) / (BASEY - PY), 0, 1), sp = (fbm(y * 0.04 / k, 3, 0, 14, 4) - 0.5) * 44 * k * tt, lit = (x - PX) > sp;
        const u = lit ? x - (y - PY) * 0.75 : x + (y - PY) * 0.75, rr = fbm(u * 0.11 / k, y * 0.018 / k, 0, 21, 4), rg = 1 - Math.abs(rr * 2 - 1), crease = rg > 0.8;
        const isSnow = y < snow[x] || (rg > 0.86 && y < snow[x] + 14 * k);
        col = isSnow ? (lit ? [255, 212, 214] : [168, 164, 206]) : (lit ? [164, 100, 136] : [78, 68, 116]);
        if (crease) col = lit ? mix(col, [96, 70, 118], 0.6) : mix(col, [150, 120, 170], 0.5); else if (lit && rg < 0.25) col = mix(col, [236, 170, 170], 0.35);
        if (lit && y - mr[x] < 1.5) col = [255, 230, 222];
        col = mix(col, [214, 146, 152], Math.pow(tt, 1.6) * 0.3);
      } else if (x > 0.48 * W && y >= f2[x]) col = y - f2[x] < 1.2 ? [214, 148, 150] : [170, 108, 130];
      else if (y >= f1[x]) col = y - f1[x] < 1.2 ? [236, 170, 166] : [206, 142, 156];
      if (col) put(d, (y * W + x) * 4, qz(col, x, y, s));
    }
    c.putImageData(im, 0, 0); lakeMask.getContext('2d').putImageData(lmIm, 0, 0);
    c.fillStyle = css([84, 54, 74]);
    for (let i = 0; i < 9; i++) {
      const x = Math.round(0.1 * W + R() * 0.26 * W), h = Math.round((5 + R() * 8) * k), by = Math.round(mid[x]) + 2;
      for (let j = 0; j < h; j++) { const w = Math.max(1, Math.round((j / h) * h * 0.4)); c.fillRect(x - (w >> 1), by - h + j, w, 1); }
    }
    for (let i = 0; i < Math.round(260 * k * k); i++) {
      const x = Math.round(R() * W), y = Math.round(ft[x] + 3 + (H - ft[x] - 3) * Math.sqrt(R())), ex = (x - LX) / LRX, ey = (y - LY) / LRY; if (ex * ex + ey * ey < 1.3) continue;
      c.fillStyle = css(R() < 0.5 ? [176, 128, 222] : [214, 172, 246]); c.fillRect(x, y, 1, 1);
      if (R() < 0.35 && y > 0.85 * H) { c.fillRect(x - 1, y, 1, 1); c.fillRect(x + 1, y, 1, 1); c.fillRect(x, y - 1, 1, 1); }
    }
  }

  // ---------- sakura tree ----------
  const BR = [], TIPS = [];
  function grow(x, y, a, len, w, dp) {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; BR.push([x, y, x2, y2, w, dp]); if (dp >= 2) TIPS.push([x2, y2, dp]);
    if (dp >= 6 || len < 5 * k) return; const n = dp < 1 ? 2 : (R() < 0.45 ? 3 : 2);
    for (let i = 0; i < n; i++) { let na = a + (i - (n - 1) / 2) * (0.42 + R() * 0.3) + (R() - 0.5) * 0.25; na = lerp(na, -Math.PI / 2, 0.12); grow(x2, y2, na, len * (0.66 + R() * 0.14), Math.max(1, w * 0.66), dp + 1); }
  }
  grow(0.05 * W, H + 4, -Math.PI / 2 - 0.05, 0.23 * H, 10 * k, 0);
  {
    const c = landBase.getContext('2d'), dark = css([66, 40, 56]), light = css([112, 70, 84]);
    for (const [x0, y0, x1, y1, w] of BR) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); disc(c, x, y, w / 2, dark); if (w >= 3) disc(c, x + w * 0.22, y, w * 0.2, light); } }
  }
  const canopy = mk(W, H), CPX = [], BUDS = []; let CB = [0, 0, W, H]; {
    const F = new Float32Array(W * H); let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const [tx, ty, dp] of TIPS) {
      if (R() < 0.08) continue;
      for (let j = 0; j < (dp >= 4 ? 2 : 1); j++) {
        const cx = tx + (R() - 0.5) * 9 * k, cy = ty + (R() - 0.5) * 6 * k, r = (dp < 4 ? 5 + R() * 4 : 5 + R() * 6) * k;
        BUDS.push([clamp(Math.round(cx), 0, W - 2), clamp(Math.round(cy), 0, H - 2)]);
        for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
          const f = 1 - Math.hypot(x - cx, y - cy) / r; if (f > 0) { const i = y * W + x; F[i] = Math.min(1.4, F[i] + f); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        }
      }
    }
    const dens = (x, y) => { x = clamp(Math.round(x), 0, W - 1); y = clamp(Math.round(y), 0, H - 1); return F[y * W + x] + (fbm(x * 0.16 / k, y * 0.16 / k, 0, 77, 4) - 0.5) * 1.1; };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dn = dens(x, y); if (dn < 0.45) continue; const l = dn - dens(x + 3 * k, y - k), t = 1.25 + l * 3.5 - Math.max(0, dn - 1) * 1.2;
      CPX.push(y * W + x, clamp(Math.floor(t + bay(x, y) * 0.9), 0, 3), 1.08 - Math.min(1, F[y * W + x]) * 0.7 + (fbm(x * 0.3 / k, y * 0.3 / k, 0, 88, 3) - 0.5) * 0.35);
    }
    CB = [x0, y0, x1 - x0 + 3, y1 - y0 + 3];
  }
  const cctx = canopy.getContext('2d'), cim = cctx.createImageData(W, H), TC = [[186, 94, 140], [234, 144, 180], [250, 186, 208], [255, 228, 236]], BUD = [200, 82, 132], BLO = [222, 112, 160];
  function drawCanopy(b) {
    const d = cim.data;
    for (let i = 0; i < CPX.length; i += 3) { const p = CPX[i] * 4, th = CPX[i + 2]; if (th < b) put(d, p, b - th < 0.06 ? BLO : TC[CPX[i + 1]]); else d[p + 3] = 0; }
    for (const [x, y] of BUDS) for (const o of [0, 1, W]) { const p = (y * W + x + o) * 4; if (d[p + 3] === 0) put(d, p, BUD); }
    cctx.putImageData(cim, 0, 0, CB[0], CB[1], CB[2], CB[3]);
  }

  // ---------- per-time-of-day layers (built lazily, then kept) ----------
  function transform(src, fn) {
    const c = mk(src.width, src.height), g2 = c.getContext('2d'); g2.drawImage(src, 0, 0);
    const im = g2.getImageData(0, 0, c.width, c.height), d = im.data, w = c.width;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { if (!d[i + 3]) continue; const x = p % w, y = (p / w) | 0; const o = qz(fn([d[i], d[i + 1], d[i + 2]], y, H), x, y, 6); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; }
    g2.putImageData(im, 0, 0); return c;
  }
  function makeSky(K) {
    const c = mk(W, H), g2 = c.getContext('2d'), im = g2.createImageData(W, H), d = im.data, s = K.sun, sx = s.x * W, sy = s.y * H, r1 = s.r * k, r2 = r1 + 2 * k;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let col = grad(K.sky, y / H / HOR); col = mix(col, s.glow, Math.min(1, glowAt(x, y, sx, sy, s.rays) * 0.6 * s.gs));
      const sd = Math.hypot(x - sx, y - sy);
      if (sd < r1) { col = s.core; if (K.moon && (hash(x >> 1, y >> 1, 9) > 0.78 || (x - sx < -r1 * 0.45 && sd > r1 * 0.55))) col = [200, 204, 228]; }
      else if (sd < r2) col = s.ring;
      put(d, (y * W + x) * 4, sd < r2 ? col : qz(col, x, y, 8));
    }
    if (K.stars) {
      const sr = rng(5);
      for (let i = 0; i < Math.round(380 * k * k); i++) {
        const x = Math.floor(sr() * W), y = Math.floor(Math.pow(sr(), 1.5) * HOR * H * 0.95), b = sr();
        if (Math.hypot(x - sx, y - sy) < r2 + 4 * k) continue;
        put(d, (y * W + x) * 4, b > 0.92 ? [255, 255, 240] : b > 0.6 ? [210, 214, 250] : [140, 142, 196]);
        if (b > 0.975 && x > 0 && x < W - 1 && y > 0) for (const o of [1, -1, W, -W]) put(d, (y * W + x + o) * 4, [150, 156, 214]);
      }
    }
    g2.putImageData(im, 0, 0); return c;
  }
  function makeGlow(K) {
    const c = mk(W, H), g2 = c.getContext('2d'), im = g2.createImageData(W, H), d = im.data, s = K.sun;
    for (let y = 0; y < BASEY; y++) for (let x = 0; x < W; x++) { const lv = clamp(Math.floor(Math.min(1, glowAt(x, y, s.x * W, s.y * H, s.rays) * s.gs) * 5 + bay(x, y)), 0, 4); if (lv) put(d, (y * W + x) * 4, s.glow, lv * 28); }
    g2.putImageData(im, 0, 0); return c;
  }
  const layers = {};
  function L(key) {
    if (!layers[key]) {
      const K = KEYS[key];
      layers[key] = { sky: makeSky(K), glow: makeGlow(K), clouds: key === 'sunset' ? cloudsBase : transform(cloudsBase, K.cloud), land: key === 'sunset' ? landBase : transform(landBase, K.land) };
    }
    return layers[key];
  }

  // ---------- living things ----------
  const GP = [[246, 196, 128], [232, 170, 104], [255, 214, 150], [214, 142, 92], [238, 182, 116]];
  const grass = []; {
    const r = rng(9), n = Math.round(520 * k * k);
    for (let i = 0; i < n; i++) {
      const x = r() * (W + 8) - 4, y = 0.745 * H + r() * 0.29 * H, f = r() < 0.12, dk = Math.max(0, (y / H - 0.86) * 3) * 0.5;
      const c = mix(GP[r() * GP.length | 0], [112, 66, 72], dk), gx = (x - LX) / LRX, gy = (y - LY) / LRY; if (gx * gx + gy * gy < 1.15) continue;
      grass.push({ x, y, h: (4 + r() * 11) * k * (0.4 + (y / H - 0.74) * 3.2), cs: css(c), ts: css(mix(c, [255, 232, 180], 0.5)), f, fs: css(r() < 0.5 ? [180, 132, 226] : [220, 180, 250]), ph: r() * 6 });
    }
    grass.sort((a, b) => a.y - b.y);
  }
  const STEM = css([150, 96, 72]);
  const PC = [[255, 198, 216], [246, 160, 190], [255, 232, 240]].map(css);
  const petals = []; for (let i = 0; i < Math.round(120 * k); i++) petals.push({ x: R() * W, y: R() * H, ph: R() * 6, c: PC[i % 3], fl: 0, seen: false });
  const birds = [[0.68 * W, 0.24 * H, 0], [0.715 * W, 0.27 * H, 1.7], [0.65 * W, 0.285 * H, 3.1]];
  const BIRD = css([74, 56, 92]), SPARK = css([255, 246, 220]);
  function spawn(p) { p.fl = 0; p.seen = false; if (R() < 0.75) { const b = BUDS[R() * BUDS.length | 0]; p.x = b[0] + (R() - 0.5) * 8 * k; p.y = b[1] + (R() - 0.5) * 6 * k; } else { p.x = -2; p.y = R() * H * 0.8; } }

  // koi in the lake: a chain of discs following the head
  const KOI = [
    [[250, 250, 246], [232, 60, 48], [250, 250, 246], [232, 60, 48], [246, 150, 130]], // kohaku
    [[255, 208, 84], [255, 220, 120], [248, 198, 72], [240, 184, 64], [255, 232, 150]], // ogon
    [[44, 38, 48], [232, 72, 52], [250, 250, 246], [44, 38, 48], [210, 90, 80]],      // showa
    [[255, 132, 44], [255, 150, 64], [255, 132, 44], [250, 122, 42], [255, 196, 130]], // orenji
    [[250, 250, 246], [232, 60, 48], [250, 250, 246], [250, 250, 246], [230, 230, 236]], // tancho-ish
  ].map(p => p.map(css));
  const koi = KOI.map((pal, i) => { const a = R() * TAU, x = LX + Math.cos(a) * LRX * 0.4, y = LY + Math.sin(a) * LRY * 0.4; return { x, y, a: R() * TAU, sp: (5 + R() * 3) * k, pal, seg: Array.from({ length: 5 }, () => [x, y]), turn: 0 }; });
  const ripples = [];
  const ripple = (x, y, big) => { if (ripples.length < 24) ripples.push({ x, y, r: 0.5, life: 1, big: !!big }); };

  // night: fireflies, twinkling stars, shooting stars
  const flies = Array.from({ length: Math.round(28 * k) }, () => ({ x: R() * W, y: (0.55 + R() * 0.4) * H, ph: R() * TAU, sp: 0.4 + R() * 0.6 }));
  const twinkles = Array.from({ length: Math.round(40 * k) }, () => [Math.floor(R() * W), Math.floor(Math.pow(R(), 1.4) * 0.6 * H), R() * TAU, 1 + R() * 2]);
  let shooting = null;
  // day: butterflies
  const BF = [[255, 250, 240], [255, 222, 92], [255, 172, 204], [150, 186, 255], [255, 196, 120]].map(css);
  const butterflies = BF.map((c, i) => ({ x: R() * W, y: (0.6 + R() * 0.3) * H, tx: R() * W, ty: (0.6 + R() * 0.3) * H, ph: R() * TAU, c }));
  // rare golden bird
  let gold = null, nextGold = 300 + R() * 600; const goldTrail = [];
  // weather
  const drops = Array.from({ length: Math.round(220 * k) }, () => ({ x: R() * W, y: R() * H, sp: (170 + R() * 80) * k, l: 2 + (R() * 3 | 0) }));
  const flakes = Array.from({ length: Math.round(160 * k) }, () => ({ x: R() * W, y: R() * H, sp: (10 + R() * 14) * k, ph: R() * TAU, big: R() < 0.2 }));
  // music: a ribbon of petals, koi leaps, ripples on the beat
  const ribbon = Array.from({ length: 90 }, (_, i) => ({ x: -9, y: 0, s: i / 90, c: PC[i % 3], ph: R() * TAU, out: true }));
  let windPath = 0, windBeat = -1, lastHit = 0, lastRipBeat = -1;

  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const fg = mk(W, H), f = fg.getContext('2d');
  const px = (ctx, x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
  let lastBloom = -1;

  return function frame(t, dt, st) {
    const bl = todBlend(st.hour), LA = L(bl.A), LB = bl.f > 0.001 ? L(bl.B) : null;
    const nf = weightOf(bl, 'night'), df = weightOf(bl, 'day'), sf = weightOf(bl, 'sunset') + weightOf(bl, 'dawn');
    const music = st.music || { on: 0, pulse: 0, bass: 0, beat: 0 }, mOn = music.on;
    const both = (key, x = 0, y = 0) => { g.drawImage(LA[key], x, y); if (LB) { g.globalAlpha = bl.f; g.drawImage(LB[key], x, y); g.globalAlpha = 1; } };

    // sky, stars, clouds, glow, land
    both('sky');
    if (nf > 0.2) { g.fillStyle = SPARK; for (const [x, y, ph, sp] of twinkles) if (Math.sin(t * sp + ph) > 0.75) { g.globalAlpha = nf; g.fillRect(x, y, 1, 1); } g.globalAlpha = 1; }
    if (!shooting && nf > 0.6 && Math.random() < dt / 45) shooting = { x: (0.3 + Math.random() * 0.6) * W, y: (0.04 + Math.random() * 0.25) * H, vx: -(150 + Math.random() * 90) * k, vy: (50 + Math.random() * 40) * k, life: 0.9 };
    if (shooting) {
      const s = shooting, v = Math.hypot(s.vx, s.vy), L2 = 16 * k; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      g.fillStyle = SPARK; for (let j = 0; j < L2; j++) { g.globalAlpha = (1 - j / L2) * clamp(s.life * 2, 0, 1); g.fillRect(Math.round(s.x - s.vx / v * j), Math.round(s.y - s.vy / v * j), 1, 1); }
      g.globalAlpha = 1; if (s.life <= 0) shooting = null;
    }
    const off = Math.round((t * 2.2 * k) % CW); both('clouds', -off); both('clouds', CW - off);
    both('glow');
    if (mOn > 0.05 && music.bass > 0.2) { g.globalAlpha = Math.min(0.35, music.bass * 0.3 * mOn); g.drawImage(LA.glow, 0, 0); g.globalAlpha = 1; }
    both('land');
    if (sf > 0.3) for (let i = 0; i < 10; i++) if (Math.sin(t * 3 + i * 2.3) > 0.6) { g.globalAlpha = sf; px(g, SUNX - 22 * k + ((i * 37) % 44) * k, BASEY + 2 + ((i * 13) % 14) * k, SPARK); g.globalAlpha = 1; }

    // lake: mirror what is above it, with a gentle wobble
    {
      const lb = lakeBuf.getContext('2d'), bx = LX0 - 2, bw = LX1 - LX0 + 5, bh = LY1 - LY0 + 1; lb.clearRect(bx, LY0, bw, bh);
      for (let y = LY0; y <= LY1; y++) { const dd = y - LY0 + 1, sy = Math.round(LY0 - 1 - dd * 3.9); if (sy < 0) continue; const wob = Math.round(Math.sin(t * 2.2 + y * 0.8) * Math.min(2, dd * 0.15)); lb.drawImage(canvas, bx + wob, sy, bw, 1, bx, y, bw, 1); }
      lb.fillStyle = 'rgba(110,120,190,0.2)'; lb.fillRect(bx, LY0, bw, bh); lb.globalCompositeOperation = 'destination-in'; lb.drawImage(lakeMask, 0, 0); lb.globalCompositeOperation = 'source-over'; g.drawImage(lakeBuf, 0, 0);
    }
    const RIP = nf > 0.5 ? 'rgb(190,200,240)' : 'rgb(255,238,246)';
    g.fillStyle = RIP; for (let i = 0; i < 7; i++) g.fillRect(Math.round(LX - 60 * k + i * 20 * k + Math.sin(t * 0.9 + i) * 5 * k), Math.round(LY - LRY * 0.2 + ((i * 5) % 3) * 4 * k), Math.round((3 + (i % 2) * 2) * k), 1);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.r += (r.big ? 9 : 6) * k * dt; r.life -= dt * (r.big ? 0.5 : 0.8); if (r.life <= 0) { ripples.splice(i, 1); continue; }
      g.globalAlpha = r.life * 0.8; g.fillStyle = RIP; const n = Math.max(8, Math.round(r.r * 5));
      for (let j = 0; j < n; j++) { const a = j / n * TAU, x = r.x + Math.cos(a) * r.r, y = r.y + Math.sin(a) * r.r * 0.4; if (inLake(x, y)) g.fillRect(Math.round(x), Math.round(y), 1, 1); }
      g.globalAlpha = 1;
    }

    // ---- foreground (tinted for the time of day) ----
    f.clearRect(0, 0, W, H);
    // koi
    f.globalAlpha = 0.88;
    for (const q of koi) {
      let target = null, best = 60 * k;
      for (const p of petals) if (p.fl > 0) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < best) { best = d; target = p; } }
      if (target) { const want = Math.atan2(target.y - q.y, target.x - q.x); let da = ((want - q.a + Math.PI * 3) % TAU) - Math.PI; q.a += clamp(da, -3 * dt, 3 * dt); if (best < 2 * k) { ripple(target.x, target.y); target.fl = 0; target.x = -99; } }
      else { q.turn += (Math.random() - 0.5) * dt * 3; q.turn *= 0.98; q.a += q.turn * dt; }
      const ex = (q.x - LX) / LRX, ey = (q.y - LY) / LRY;
      if (ex * ex + ey * ey > 0.45) { const want = Math.atan2(LY - q.y, LX - q.x); let da = ((want - q.a + Math.PI * 3) % TAU) - Math.PI; q.a += clamp(da, -2.5 * dt, 2.5 * dt); }
      const sp = q.sp * (target ? 1.8 : 1) * (1 + music.pulse * mOn * 0.6);
      q.x += Math.cos(q.a) * sp * dt; q.y += Math.sin(q.a) * sp * dt * 0.45;
      q.seg[0] = [q.x, q.y]; for (let i = 1; i < 5; i++) { const [ax, ay] = q.seg[i - 1], [bx, by] = q.seg[i], d = Math.hypot(ax - bx, ay - by) || 1, want = 1.3 * k; if (d > want) q.seg[i] = [ax + (bx - ax) / d * want, ay + (by - ay) / d * want]; }
      // a leap out of the water (on strong beats)
      let jy = 0; if (q.jump) { q.jump += dt / 0.75; if (q.jump >= 1) { q.jump = 0; ripple(q.x, q.y, true); } else jy = -Math.sin(Math.PI * q.jump) * 10 * k; }
      f.globalAlpha = q.jump ? 1 : 0.88;
      const tail = q.seg[4], pre = q.seg[3], ta = Math.atan2(tail[1] - pre[1], tail[0] - pre[0]) + Math.sin(t * 9 + q.sp) * 0.6;
      px(f, tail[0] + Math.cos(ta) * 1.5 * k, tail[1] + Math.sin(ta) * 1.5 * k + jy, q.pal[4]);
      for (let i = 4; i >= 0; i--) disc(f, q.seg[i][0], q.seg[i][1] + jy * (1 - i * 0.12), [1.5, 1.6, 1.3, 1.0, 0.7][i] * k, q.pal[i]);
    }
    f.globalAlpha = 1;
    // floating petals on the water
    for (const p of petals) if (p.fl > 0) { f.fillStyle = p.c; f.fillRect(Math.round(p.x), Math.round(p.y), 2, 1); }
    // grass
    // with music, gusts roll across the field in time with the beat
    const sway = st.wind * 0.9, gust = mOn * (0.55 + music.pulse * 0.6) * 0.4;
    for (const b of grass) {
      let lean = Math.sin(t * 1.4 + b.x * 0.05 / k + b.ph) * 0.22 + Math.sin(t * 0.6 - b.x * 0.012 / k) * 0.12 + sway;
      if (gust > 0.01) { const w = Math.max(0, Math.sin(b.x / W * 7 - t * 4.2)); lean += gust * w * w; }
      const n = Math.ceil(b.h);
      for (let j = 0; j < n; j++) { const q = j / n; px(f, b.x + lean * b.h * 0.6 * q * q, b.y - j, b.f ? STEM : (j >= n - 2 ? b.ts : b.cs)); }
      if (b.f) { const tx = b.x + lean * b.h * 0.6, ty = b.y - n; px(f, tx, ty, b.fs); px(f, tx - 1, ty, b.fs); px(f, tx + 1, ty, b.fs); px(f, tx, ty - 1, b.fs); }
    }
    // tree blossoms
    if (Math.abs(st.bloom - lastBloom) > 0.002) { drawCanopy(st.bloom); lastBloom = st.bloom; }
    f.drawImage(canopy, Math.round(Math.sin(t * 0.8) * 0.6 + st.wind * 1.5 * k + music.pulse * mOn * 1.5 * k), 0);
    // falling petals (some land on the lake and float)
    const act = Math.round(petals.length * (0.2 + 0.8 * clamp((st.bloom - 0.35) / 0.75, 0, 1)));
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      if (p.fl > 0) { p.fl -= dt; p.x += (2 + st.wind * 10) * k * dt; p.y += Math.sin(t + p.ph) * 0.5 * k * dt; if (p.fl <= 0 || !inLake(p.x, p.y)) { ripple(p.x, p.y); p.fl = 0; p.x = -99; } continue; }
      if (p.x < -50) { if (i < act) spawn(p); else continue; }
      p.x += (10 + st.wind * 70 + Math.sin(t * 1.3 + p.ph) * 6) * k * dt; p.y += (9 + Math.sin(p.ph) * 4 + Math.sin(t * 2 + p.ph) * 3) * k * dt;
      if (!p.seen && inLake(p.x, p.y)) { p.seen = true; if (Math.random() < 0.45) { p.fl = 8 + Math.random() * 6; ripple(p.x, p.y); continue; } }
      if (p.x > W + 2 || p.y > H + 2) { if (i < act) spawn(p); else { p.x = -99; continue; } }
      const fl = Math.sin(t * 3 + p.ph * 3); f.fillStyle = p.c; f.fillRect(Math.round(p.x), Math.round(p.y), fl > 0 ? 2 : 1, fl > 0 ? 1 : 2);
    }
    // butterflies (daytime)
    if (df > 0.4) {
      f.globalAlpha = clamp((df - 0.4) * 3, 0, 1);
      for (const b of butterflies) {
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        if (d < 3 * k) { b.tx = (0.05 + Math.random() * 0.9) * W; b.ty = (Math.random() < 0.3 ? 0.25 + Math.random() * 0.3 : 0.6 + Math.random() * 0.32) * H; }
        b.x += dx / (d || 1) * 14 * k * dt; b.y += dy / (d || 1) * 14 * k * dt + Math.sin(t * 6 + b.ph) * 8 * k * dt;
        const x = Math.round(b.x), y = Math.round(b.y), open = Math.sin(t * 14 + b.ph) > 0;
        px(f, x, y, BIRD); px(f, x, y + 1, BIRD);
        if (open) { for (const [ox, oy] of [[-1, 0], [-2, -1], [-2, 0], [1, 0], [2, -1], [2, 0]]) px(f, x + ox, y + oy, b.c); }
        else { px(f, x - 1, y - 1, b.c); px(f, x + 1, y - 1, b.c); }
      }
      f.globalAlpha = 1;
    }
    // birds (not at night)
    if (nf < 0.6) {
      f.globalAlpha = 1 - nf;
      for (const [bx, by, ph] of birds) {
        const span = W + 40, x = Math.round(((bx - t * 4 * k) % span + span) % span - 20), y = Math.round(by + Math.sin(t * 0.7 + ph) * 2 * k), up = Math.sin(t * 7 + ph) > 0;
        px(f, x, y, BIRD); if (up) { px(f, x - 1, y - 1, BIRD); px(f, x - 2, y - 2, BIRD); px(f, x + 1, y - 1, BIRD); px(f, x + 2, y - 2, BIRD); } else { px(f, x - 1, y, BIRD); px(f, x - 2, y + 1, BIRD); px(f, x + 1, y, BIRD); px(f, x + 2, y + 1, BIRD); }
      }
      f.globalAlpha = 1;
    }
    // tint the foreground for the time of day, then lay it over the scene
    { const a = KEYS[bl.A].fg, b = KEYS[bl.B].fg, tc = mix(a.c, b.c, bl.f), ta = lerp(a.a, b.a, bl.f);
      if (ta > 0.01) { f.globalCompositeOperation = 'source-atop'; f.globalAlpha = ta; f.fillStyle = css(tc); f.fillRect(0, 0, W, H); f.globalAlpha = 1; f.globalCompositeOperation = 'source-over'; } }
    g.drawImage(fg, 0, 0);

    // ---- glowing things on top ----
    if (nf > 0.15) for (const q of flies) {
      q.x += Math.sin(t * 0.3 * q.sp + q.ph) * 6 * k * dt; q.y += Math.cos(t * 0.4 * q.sp + q.ph * 2) * 4 * k * dt;
      let b = Math.pow(Math.max(0, Math.sin(t * 1.6 * q.sp + q.ph)), 3) * nf;
      if (mOn > 0.05) b = Math.min(1, lerp(b, nf * (0.25 + music.pulse * 0.9), mOn * 0.7)); // blink with the beat
      if (b < 0.12) continue;
      g.globalAlpha = b; px(g, q.x, q.y, 'rgb(236,255,160)');
      if (b > 0.5) { g.globalAlpha = b * 0.45; g.fillStyle = 'rgb(170,220,100)'; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.fillRect(Math.round(q.x) + ox, Math.round(q.y) + oy, 1, 1); }
      g.globalAlpha = 1;
    }
    if (!gold && t > nextGold && nf < 0.5) gold = { x: W + 10, y: (0.18 + Math.random() * 0.15) * H, ph: 0 };
    if (st.goldNow && !gold) gold = { x: W + 10, y: (0.18 + Math.random() * 0.15) * H, ph: 0 };
    if (gold) {
      gold.x -= 24 * k * dt; gold.ph += dt; const x = Math.round(gold.x), y = Math.round(gold.y + Math.sin(gold.ph * 2) * 3 * k), up = Math.sin(gold.ph * 9) > 0, G = 'rgb(255,214,90)', G2 = 'rgb(255,244,190)';
      if (Math.random() < 0.6) goldTrail.push({ x: x + 3 + Math.random() * 3, y: y + (Math.random() - 0.5) * 3, life: 1 });
      px(g, x, y, G2); px(g, x + 1, y, G); px(g, x - 1, y, G2);
      for (const [ox, oy] of up ? [[-2, -1], [-3, -2], [-4, -2], [2, -1], [3, -2], [4, -2]] : [[-2, 0], [-3, 1], [-4, 1], [2, 0], [3, 1], [4, 1]]) px(g, x + ox, y + oy, G);
      if (gold.x < -20) { gold = null; nextGold = t + 400 + Math.random() * 800; }
    }
    for (let i = goldTrail.length - 1; i >= 0; i--) { const s = goldTrail[i]; s.life -= dt * 0.8; if (s.life <= 0) { goldTrail.splice(i, 1); continue; } g.globalAlpha = s.life; px(g, s.x, s.y, 'rgb(255,240,170)'); }
    g.globalAlpha = 1;

    // ---- dancing to music: the wind carries a ribbon of petals from the tree, the tree lets
    // go of petals on strong hits, koi leap, and the lake ripples on the beat ----
    if (mOn > 0.01) {
      if (music.beat !== windBeat && music.beat % 16 === 0) { windBeat = music.beat; windPath = (windPath + 1 + Math.floor(Math.random() * (WINDS.length - 1))) % WINDS.length; }
      const ease = Math.min(1, dt * 2.2), speed = 0.035 + music.pulse * 0.05;
      g.globalAlpha = mOn * (0.7 + music.pulse * 0.3) * (1 - nf * 0.35);
      for (let i = 0; i < ribbon.length; i++) {
        const p = ribbon[i]; p.s = (p.s + speed * dt) % 1;
        if (p.out) { const b = BUDS[(Math.random() * BUDS.length) | 0]; p.x = b[0]; p.y = b[1]; p.out = false; } // leave from the tree
        const [ux, uy] = WINDS[windPath](p.s, t, i);
        p.x += (ux * W + Math.sin(t * 2 + p.ph) * 2.5 * k - p.x) * ease; p.y += (uy * H + Math.cos(t * 1.7 + p.ph) * 2 * k - p.y) * ease;
        const fl = Math.sin(t * 4 + p.ph * 3); g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), fl > 0 ? 2 : 1, fl > 0 ? 1 : 2);
      }
      g.globalAlpha = 1;
      if (music.bass > 0.75 && t - lastHit > 0.6) {
        lastHit = t;
        const q = koi[(Math.random() * koi.length) | 0]; if (!q.jump) { q.jump = 0.001; ripple(q.x, q.y, true); }
        for (let j = 0; j < 8; j++) { const p = petals[(Math.random() * act) | 0]; if (p && !(p.fl > 0)) spawn(p); }
      }
      if (music.beat !== lastRipBeat) { lastRipBeat = music.beat; const lx = LX + (Math.random() - 0.5) * LRX * 1.4, ly = LY + (Math.random() - 0.5) * LRY; if (inLake(lx, ly)) ripple(lx, ly); }
    } else for (const p of ribbon) p.out = true;

    // ---- weather ----
    if (st.rain > 0.01) {
      g.fillStyle = `rgba(40,50,90,${0.2 * st.rain})`; g.fillRect(0, 0, W, H);
      g.fillStyle = nf > 0.5 ? 'rgba(160,176,230,0.6)' : 'rgba(220,230,255,0.55)';
      const n = Math.round(drops.length * st.rain), slant = (0.25 + st.wind * 0.6);
      for (let i = 0; i < n; i++) {
        const d = drops[i]; d.y += d.sp * dt; d.x += d.sp * slant * 0.3 * dt; if (d.y > H) { d.y = -4; d.x = Math.random() * (W + 40) - 40; if (Math.random() < 0.15) { const lx = LX + (Math.random() - 0.5) * LRX * 1.6, ly = LY + (Math.random() - 0.5) * LRY; if (inLake(lx, ly)) ripple(lx, ly); } }
        for (let j = 0; j < d.l; j++) g.fillRect(Math.round(d.x - j * slant * 0.3), Math.round(d.y - j), 1, 1);
      }
    }
    if (st.snow > 0.01) {
      g.fillStyle = `rgba(200,210,240,${0.12 * st.snow})`; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgb(250,250,255)';
      const n = Math.round(flakes.length * st.snow);
      for (let i = 0; i < n; i++) { const s = flakes[i]; s.y += s.sp * dt; s.x += (Math.sin(t + s.ph) * 6 + st.wind * 30) * k * dt; if (s.y > H) { s.y = -2; s.x = Math.random() * W; } if (s.x > W) s.x -= W; g.fillRect(Math.round(s.x), Math.round(s.y), s.big ? 2 : 1, s.big ? 2 : 1); }
    }
  };
}

// ---------------- runner ----------------
// Hourly "weather dice": in auto mode, some hours get a light shower for ~20 minutes.
function autoRainFor(d) {
  const h = d.getHours(), m = d.getMinutes(), day = Math.floor(d.getTime() / 86400000);
  return hash(day, h, 31) < 0.1 && m >= 15 && m < 37;
}

window.Yugure = {
  bloomForHour, todBlend,
  start(canvas, opts) {
    const SCALE = 3, W = Math.max(160, Math.round(innerWidth / SCALE)), H = Math.max(100, Math.round(innerHeight / SCALE));
    const frame = build(canvas, W, H);
    const o = { bloomMode: 'time', skyMode: 'time', weatherMode: 'auto', saver: false, fixedHour: null, ...opts };
    const st = { wind: 0, bloom: FULL, hour: 18, rain: 0, snow: 0, music: { on: 0, pulse: 0, bass: 0, beat: 0 }, goldNow: false };
    let paused = false, t = 0, last = 0, acc = 0, lastCursor = null, musicIn = null, demo = false, demoBeat = 0, lastBeatAt = 0, beatCount = 0;
    const realHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
    function hourNow() {
      if (o.fixedHour != null) return o.fixedHour;
      if (o.skyMode === 'sunset') return 18;
      if (o.skyMode === 'demo') return (6 + t * 24 / 120) % 24; // a full day in two minutes
      return realHour();
    }
    function bloomNow(h) {
      if (o.bloomMode === 'always') return FULL;
      if (o.bloomMode === 'demo') return 0.74 + 0.43 * Math.sin(t * TAU / 24 + Math.PI / 2);
      return bloomForHour(o.skyMode === 'sunset' && o.fixedHour == null ? realHour() : h);
    }
    function musicState(dt) {
      const m = st.music; let playing = false, pulse = 0, bass = 0, beat = m.beat;
      if (demo) { // a built-in 118 BPM beat
        const per = 60 / 118; demoBeat += dt; const ph = (demoBeat % per) / per, b = Math.floor(demoBeat / per);
        playing = true; pulse = Math.exp(-ph * 6); bass = b % 2 === 0 ? Math.exp(-ph * 8) : Math.exp(-ph * 8) * 0.5; beat = b;
      } else if (musicIn && musicIn.playing) { playing = true; pulse = musicIn.pulse; bass = musicIn.bass; beat = musicIn.beat; }
      m.on += ((playing ? 1 : 0) - m.on) * Math.min(1, dt * 2.5); m.pulse = pulse; m.bass = bass; m.beat = beat;
      return playing;
    }
    function loop(now) {
      if (paused) { last = 0; return; }
      requestAnimationFrame(loop);
      if (!last) last = now; const dt = Math.min(0.25, (now - last) / 1000); last = now; acc += dt;
      const dancing = st.music.on > 0.05 || demo || (musicIn && musicIn.playing);
      const fps = dancing ? (o.saver ? 20 : 30) : (o.saver ? 8 : 12);
      if (acc < 1 / fps - 0.004) return;
      const step = Math.min(0.25, acc); acc = 0; t += step; st.wind *= Math.exp(-step * 1.4);
      musicState(step);
      st.hour = hourNow(); st.bloom = bloomNow(st.hour);
      const wm = o.weatherMode, wantRain = wm === 'rain' || (wm === 'auto' && autoRainFor(new Date())), wantSnow = wm === 'snow';
      st.rain += ((wantRain ? 1 : 0) - st.rain) * Math.min(1, step * 0.4); st.snow += ((wantSnow ? 1 : 0) - st.snow) * Math.min(1, step * 0.4);
      frame(t, step, st); st.goldNow = false;
    }
    requestAnimationFrame(loop);
    return {
      set(n) { Object.assign(o, n); },
      setPaused(p) { if (p === paused) return; paused = p; if (!p) requestAnimationFrame(loop); },
      cursor(x, y) { if (lastCursor) st.wind = Math.min(1.6, st.wind + Math.hypot(x - lastCursor[0], y - lastCursor[1]) * 5); lastCursor = [x, y]; },
      music(m) { musicIn = m; },
      demoDance(on) { if (!!on !== demo) { demo = !!on; demoBeat = 0; } },
      goldenBird() { st.goldNow = true; },
    };
  },
};
})();
