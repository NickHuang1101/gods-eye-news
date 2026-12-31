// 手繪感的連續地表：依真實高度、水域、氣候逐像素上色，沒有格子也沒有色塊邊界。
import { blur2 } from '/contour.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// 可以無縫重複的雜訊，固定在世界座標上，平移地圖時紋理不會跳動
const SIZE = 512;
const grain = (() => {
  const out = new Float32Array(SIZE * SIZE);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [cell, amp] of [[64, 0.4], [16, 0.3], [5.12, 0.16], [2, 0.14]]) {
    const n = Math.round(SIZE / cell); const g = Float32Array.from({ length: n * n }, rnd);
    for (let y = 0; y < SIZE; y++) {
      const fy = (y / SIZE) * n; const y0 = Math.floor(fy); const v = fy - y0; const sv = v * v * (3 - 2 * v);
      for (let x = 0; x < SIZE; x++) {
        const fx = (x / SIZE) * n; const x0 = Math.floor(fx); const u = fx - x0; const su = u * u * (3 - 2 * u);
        const a = g[y0 * n + x0]; const b = g[y0 * n + ((x0 + 1) % n)]; const c = g[((y0 + 1) % n) * n + x0]; const d = g[((y0 + 1) % n) * n + ((x0 + 1) % n)];
        out[y * SIZE + x] += amp * (a + (b - a) * su + (c - a + (a - b - c + d) * su) * sv);
      }
    }
  }
  return out;
})();

/** s 是 game.js 的取樣結果；kinds 是地貌名稱，順序和 s.kind 的編號相同。 */
export function paint(canvas, s, kinds, pal, roads) {
  const { w, h } = s; const c = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, typeof v === 'string' ? rgb(v) : v]));
  const smooth = (data, r) => blur2({ data: Float32Array.from(data), width: w, height: h }, r).data;
  s.fields ??= { near: smooth(s.dry, 1.1), mid: smooth(s.dry, 5), far: smooth(s.dry, 17), elev: smooth(s.elev, 1.2), wide: smooth(s.elev, 7) };
  const { near, mid, far, elev, wide } = s.fields;

  // 地貌顏色先在四分之一解析度混合、柔化，再內插回來，交界處自然過渡
  const q = 4; const qw = Math.ceil(w / q) + 1; const qh = Math.ceil(h / q) + 1;
  const table = kinds.map((k) => c[k]);
  const tint = [0, 1, 2].map((ch) => {
    const data = new Float32Array(qw * qh);
    for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) data[y * qw + x] = table[s.kind[Math.min(h - 1, y * q) * w + Math.min(w - 1, x * q)]][ch];
    return blur2({ data, width: qw, height: qh }, 2.2).data;
  });

  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'); const img = g.createImageData(w, h); const px = img.data;
  const relief = 2 ** ((s.z - 2) * 0.42) / 300;
  const ox = (((s.c0 * s.sub) % SIZE) + SIZE) % SIZE; const oy = (((s.r0 * s.sub) % SIZE) + SIZE) % SIZE;
  const col = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const gy = ((y + oy) % SIZE) * SIZE; const qy = y / q; const y0 = Math.floor(qy); const v = qy - y0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x; const n = grain[gy + ((x + ox) % SIZE)] - 0.5;
      const land = near[i] + n * 0.16;
      let light = 0;
      if (land > 0.42) {
        const qx = x / q; const x0 = Math.floor(qx); const u = qx - x0; const k = y0 * qw + x0;
        for (let ch = 0; ch < 3; ch++) { const t = tint[ch]; col[ch] = (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + qw] * (1 - u) + t[k + qw + 1] * u) * v; }
        const E = i + (x < w - 1 ? 1 : 0); const W = i - (x > 0 ? 1 : 0); const S = y < h - 1 ? i + w : i; const N = y > 0 ? i - w : i;
        const slope = ((elev[E] - elev[W]) + (elev[S] - elev[N])) * relief;
        const high = ramp(500, 3200, wide[i]) * 0.55;
        light = -Math.tanh(slope * 1.1) * -0.24 + n * 0.3;
        for (let ch = 0; ch < 3; ch++) col[ch] += (c.rock[ch] - col[ch]) * high;
        const beach = 1 - ramp(0.5, 0.86, land);
        for (let ch = 0; ch < 3; ch++) col[ch] += (c.sand[ch] - col[ch]) * beach;
      } else {
        const glow = ramp(0.05, 0.55, mid[i] + n * 0.05); const shelf = ramp(0.02, 0.42, far[i]); const foam = ramp(0.2, 0.4, land);
        for (let ch = 0; ch < 3; ch++) {
          let t = c.deep[ch] + (c.sea[ch] - c.deep[ch]) * shelf;
          t += (c.shallow[ch] - t) * glow; col[ch] = t + (c.foam[ch] - t) * foam * 0.85;
        }
        light = n * 0.1;
      }
      if (c.ink) { const line = 1 - Math.min(1, Math.abs(land - 0.44) / 0.13); if (line > 0) for (let ch = 0; ch < 3; ch++) col[ch] += (c.ink[ch] - col[ch]) * line * 0.8; }
      const o = i * 4; const to = light > 0 ? 255 : 0; const a = Math.abs(light);
      px[o] = col[0] + (to - col[0]) * a; px[o + 1] = col[1] + (to - col[1]) * a; px[o + 2] = col[2] + (to - col[2]) * a; px[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // 城鎮之間的小路
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [width, color, alpha] of [[3.4, pal.sand, 0.55], [1.7, pal.road, 0.95]]) {
    g.lineWidth = width; g.strokeStyle = color; g.globalAlpha = alpha;
    for (const r of roads) { g.beginPath(); r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  }
  g.globalAlpha = 1;
}
