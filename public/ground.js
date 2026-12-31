// 卡通感的連續地表：陸地像浮在海上的島，有厚度；草原、沙漠、雪地或各洲用不同顏色，沒有格子。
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

const mixTo = (col, to, a) => { for (let i = 0; i < 3; i++) col[i] += (to[i] - col[i]) * a; };
const spot = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

/** klass 是每個像素的分類編號，names 是編號對應到 pal 裡的顏色名稱。 */
export function paint(canvas, s, klass, names, pal, roads, blur2) {
  const { w, h } = s; const c = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, /^#/.test(v) ? rgb(v) : v]));
  const smooth = (data, r) => blur2({ data: Float32Array.from(data), width: w, height: h }, r).data;
  s.fields ??= { near: smooth(s.dry, 1.5), mid: smooth(s.dry, 5), far: smooth(s.dry, 20), elev: smooth(s.elev, 2.5) };
  const { near, mid, far, elev } = s.fields;

  // 每一類各做一張柔化過的權重圖，逐像素挑最強的那類，交界就會圓滑又清楚
  const q = 4; const qw = Math.ceil(w / q) + 1; const qh = Math.ceil(h / q) + 1; const used = [...new Set(klass)];
  const fields = used.map((k) => {
    const data = new Float32Array(qw * qh);
    for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) data[y * qw + x] = klass[Math.min(h - 1, y * q) * w + Math.min(w - 1, x * q)] === k ? 1 : 0;
    return blur2({ data, width: qw, height: qh }, 2.6).data;
  });
  const table = used.map((k) => c[names[k]]);

  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'); const img = g.createImageData(w, h); const px = img.data;
  const edge = 0.4; const thick = pal.thick; const relief = (2 ** ((s.z - 2) * 0.42) / 300) * (pal.relief ?? 0.5); const brush = pal.texture === 'brush';
  const ox = (((s.c0 * s.sub) % SIZE) + SIZE) % SIZE; const oy = (((s.r0 * s.sub) % SIZE) + SIZE) % SIZE;
  const col = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const gy = ((y + oy) % SIZE) * SIZE; const qy = y / q; const y0 = Math.floor(qy); const v = qy - y0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x; const n = grain[gy + ((x + ox) % SIZE)] - 0.5;
      const streak = brush ? grain[((y * 3 + oy) % SIZE) * SIZE + (((x >> 1) + ox) % SIZE)] - 0.5 : 0;
      let light = 0;
      if (near[i] > edge) {
        const qx = x / q; const x0 = Math.floor(qx); const u = qx - x0; const k = y0 * qw + x0; const wob = n * 0.12;
        let a = 0; let b = -1; let first = 0; let second = 0;
        for (let f = 0; f < fields.length; f++) {
          const t = fields[f]; const val = (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + qw] * (1 - u) + t[k + qw + 1] * u) * v + (f % 2 ? wob : -wob);
          if (val > a) { b = a; second = first; a = val; first = f; } else if (val > b) { b = val; second = f; }
        }
        const A = table[first]; const B = table[second]; const m = 0.5 + 0.5 * ramp(0, 0.07, a - b);
        for (let ch = 0; ch < 3; ch++) col[ch] = A[ch] * m + B[ch] * (1 - m);
        const slope = x > 0 && y > 0 ? (elev[i] - elev[i - 1] + elev[i] - elev[i - w]) * relief : 0;
        light = Math.tanh(slope) * 0.14 + n * (brush ? 0.1 : 0.16) + streak * 0.22;
        mixTo(col, c.rim, (1 - ramp(edge + 0.03, 0.74, near[i])) * (pal.rimAlpha ?? 0.85));
      } else {
        let wall = 0; for (let d = 1; d <= thick + 3 && y - d >= 0; d++) if (near[i - d * w] > edge) { wall = d; break; }
        if (wall && wall <= thick) { // 島的側面
          for (let ch = 0; ch < 3; ch++) col[ch] = c.cliff[ch]; light = 0.12 - (wall / thick) * 0.34 + (((x + ox) >> 2) % 3 === 0 ? -0.05 : 0.03);
        } else {
          const shelf = ramp(0.02, 0.42, far[i] + n * 0.05); const glow = ramp(0.06, 0.5, mid[i]);
          for (let ch = 0; ch < 3; ch++) { const t = c.deep[ch] + (c.sea[ch] - c.deep[ch]) * shelf; col[ch] = t + (c.shallow[ch] - t) * glow; }
          const ring = Math.sin((far[i] * 7 + n * 1.3) * 6.283); if (ring > 0.86) mixTo(col, c.shallow, brush ? 0.1 : 0.24); // 一圈圈的波紋
          if (n > 0.13) mixTo(col, c.shallow, 0.1);
          if (wall || near[i] > edge - 0.12) mixTo(col, c.foam, 0.85);
          light = streak * 0.3;
        }
      }
      const o = i * 4; const to = light > 0 ? 255 : 0; const a = Math.abs(light);
      px[o] = col[0] + (to - col[0]) * a; px[o + 1] = col[1] + (to - col[1]) * a; px[o + 2] = col[2] + (to - col[2]) * a; px[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (pal.road) for (const [width, color, alpha] of [[4, pal.rim, 0.5], [2.2, pal.road, 0.95]]) {
    g.lineWidth = width; g.strokeStyle = color; g.globalAlpha = alpha;
    for (const r of roads) { g.beginPath(); r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  }
  g.globalAlpha = 1;

  // 草叢、小花、彩色糖粒或紙花；位置固定在世界座標上
  if (!pal.bits) return;
  const step = pal.texture === 'tuft' ? 17 : 13; const gx = s.c0 * s.sub; const gy = s.r0 * s.sub;
  for (let Y = Math.ceil(gy / step); Y * step < gy + h; Y++) for (let X = Math.ceil(gx / step); X * step < gx + w; X++) {
    const r = spot(X, Y); const x = X * step - gx + (spot(X, Y + 0.5) - 0.5) * step; const y = Y * step - gy + (spot(X + 0.5, Y) - 0.5) * step;
    const i = Math.round(y) * w + Math.round(x);
    if (r > 0.55 || !(near[i] > 0.85)) continue;
    const kind = names[klass[i]];
    if (pal.texture === 'tuft') {
      if (kind === 'snow' || kind === 'tundra') continue;
      if (r < 0.09 && kind !== 'desert') { g.fillStyle = pal.bits[Math.floor(r * 99) % pal.bits.length]; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.571) * 1.3, y + Math.sin(k * 1.571) * 1.3, 1, 0, 6.3); g.fill(); } continue; }
      g.strokeStyle = kind === 'desert' ? 'rgba(190,120,30,.45)' : 'rgba(30,120,40,.38)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 2.5, y - 2); g.lineTo(x - 1, y + 1); g.moveTo(x, y - 3); g.lineTo(x, y + 1); g.moveTo(x + 2.5, y - 2); g.lineTo(x + 1, y + 1); g.stroke();
    } else {
      g.save(); g.translate(x, y); g.rotate(r * 40); g.fillStyle = pal.bits[Math.floor(r * 997) % pal.bits.length];
      if (pal.texture === 'confetti' && r < 0.2) { g.beginPath(); g.arc(0, 0, 1.9, 0, 6.3); g.fill(); } else { g.beginPath(); g.roundRect(-3, -1.1, 6, 2.2, 1.1); g.fill(); }
      g.restore();
    }
  }
}
