// 可愛風格的立體模型，造型都是自行設計：環遊世界與繪本世界（travel）、糖果樂園（candy）、氣球派對（party）。由 scripts/build-sprites.js 執行。
import * as T from 'three';

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];
const M = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.62, ...extra });
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); g.add(o); return o; };
const ball = (g, r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(g, new T.SphereGeometry(r, 28, 20), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
const rod = (g, r, h, m, x, y, z, r2 = r) => add(g, new T.CylinderGeometry(r2, r, h, 16), m, x, y + h / 2, z);
const cone = (g, r, h, m, x, y, z) => add(g, new T.ConeGeometry(r, h, 24), m, x, y + h / 2, z);
const lathe = (g, pts, m, x = 0, y = 0, z = 0) => add(g, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 40), m, x, y, z);
const INK = '#4a3440';

/** 笑臉，貼在半徑 R、高 H 的圓頂前方 */
function face(g, x, y, z, R, H, k = 1, el = 0.62) {
  const at = (az, e, out = 1.0) => [x + R * out * Math.sin(az) * Math.cos(e), y + H * out * Math.sin(e), z + R * out * Math.cos(az) * Math.cos(e)];
  for (const s of [-1, 1]) {
    ball(g, 0.095 * k * R, new T.MeshBasicMaterial({ color: INK }), ...at(s * 0.3, el), 1, 1.25, 1);
    ball(g, 0.035 * k * R, new T.MeshBasicMaterial({ color: '#fff' }), ...at(s * 0.3 - 0.03, el + 0.09, 1.08));
    ball(g, 0.09 * k * R, new T.MeshBasicMaterial({ color: '#ff9bb0' }), ...at(s * 0.56, el - 0.2, 0.985), 1.2, 0.7, 0.8);
  }
  const m = add(g, new T.TorusGeometry(0.085 * k * R, 0.026 * k * R, 8, 16, Math.PI), new T.MeshBasicMaterial({ color: INK }), ...at(0, el - 0.1, 1.05)); m.rotation.set(-el * 0.8, 0, Math.PI);
}
/** 圓頂小山；cap 是山頂的糖霜或雪 */
function dome(g, x, z, r, h, color, cap, smile) {
  const prof = (t) => Math.cos(t * Math.PI / 2) ** 0.62;
  lathe(g, Array.from({ length: 21 }, (_, i) => [Math.max(0.001, r * prof(i / 20)), h * Math.sin((i / 20) * Math.PI / 2)]), color, x, 0, z);
  if (cap) {
    const geo = new T.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { // 邊緣做成滴下來的波浪
      const a = Math.atan2(p.getZ(i), p.getX(i)); const v = Math.acos(Math.min(1, p.getY(i))) / (Math.PI / 2); const drip = 0.46 + 0.09 * Math.sin(a * 5 + x * 9) + 0.05 * Math.sin(a * 3 + 1);
      const t = 1 - v * drip; const R = r * prof(t) * 1.035 + 0.012; p.setXYZ(i, Math.cos(a) * R * (v < 0.001 ? 0 : 1), h * Math.sin(t * Math.PI / 2) * 1.02 + 0.02, Math.sin(a) * R * (v < 0.001 ? 0 : 1));
    }
    geo.computeVertexNormals(); add(g, geo, M(cap, { side: T.DoubleSide }), x, 0, z);
  }
  if (smile) face(g, x, 0, z, r * 0.93, h * 0.96, 1.25, cap ? 0.44 : 0.62);
}
const SHAPES = [[[-0.75, 0.05, 0.8, 1.15], [0.5, -0.1, 1, 1.75], [1.25, 0.35, 0.55, 0.7]], [[0, 0, 1.1, 1.95], [-1.05, 0.3, 0.62, 0.85]], [[-1.05, 0, 0.75, 1.1], [0, -0.25, 0.9, 1.6], [1, 0.05, 0.8, 1.25]], [[0, 0, 0.9, 1.15]], [[-0.45, 0, 0.75, 1], [0.55, 0.2, 0.6, 0.72]]];
const KINDS = ['peak', 'bare', 'green', 'ice', 'mesa'];

// ---- 樹 ----
const trunk = (g, x, z, h) => rod(g, 0.055, h, '#a8734a', x, 0, z, 0.04);
const isleTree = (colors, fruit) => (g, x, z, h) => { trunk(g, x, z, h * 0.4); const c = pick(colors); ball(g, h * 0.34, c, x, h * 0.62, z, 1.05, 0.95, 1.05); ball(g, h * 0.2, c, x - h * 0.2, h * 0.5, z + h * 0.1); ball(g, h * 0.2, c, x + h * 0.2, h * 0.52, z + h * 0.08); if (fruit) for (const [a, b] of [[-0.16, 0.6], [0.12, 0.7], [0.18, 0.5]]) ball(g, h * 0.065, fruit, x + a * h, b * h, z + h * 0.3); };
const isleBig = (g, x, z, h, a, b) => { trunk(g, x, z, h * 0.25); [[0.34, 0.2], [0.26, 0.45], [0.17, 0.68]].forEach(([r, y], i) => lathe(g, [[0.001, 0], [r * h, 0.04 * h], [r * h * 0.92, 0.12 * h], [r * h * 0.4, 0.3 * h], [0.001, 0.4 * h]], i % 2 ? a : b, x, y * h, z)); };
const islePine = (g, x, z, h) => isleBig(g, x, z, h, '#4dbb86', '#3fac7a');
const isleSnow = (g, x, z, h) => isleBig(g, x, z, h, '#ffffff', '#9ddcd8');
const islePalm = (g, x, z, h) => { rod(g, 0.05, h * 0.8, '#c08a55', x, 0, z, 0.035); for (let i = 0; i < 7; i++) { const a = i * 0.898; const o = ball(g, h * 0.24, pick(['#4cc26a', '#5fd07a']), x + Math.cos(a) * h * 0.2, h * 0.8, z + Math.sin(a) * h * 0.2, 1, 0.22, 0.42); o.rotation.set(0, -a, -0.45); } ball(g, h * 0.07, '#ff9d4d', x + 0.05, h * 0.74, z + 0.08); ball(g, h * 0.07, '#ff9d4d', x - 0.05, h * 0.73, z + 0.08); };

// ---- 糖果樂園 ----
function swirl(g, x, z, r, h, color, topping) { // 霜淇淋
  const n = 5; for (let i = 0; i < n; i++) { const k = 1 - i / n; ball(g, r * (0.35 + 0.65 * k), i % 2 ? color[1] : color[0], x + Math.sin(i * 2) * 0.03, h * (0.08 + i * 0.185), z, 1, 0.42 * (h / r) * 0.5, 1); }
  cone(g, r * 0.22, h * 0.25, color[0], x, h * 0.86, z); if (topping) ball(g, r * 0.17, topping, x, h * 1.12, z);
  sprinkles(g, x, z, r, h * 0.8);
}
function sprinkles(g, x, z, r, h) { for (let i = 0; i < 12; i++) { const a = between(-1.2, 1.2); const e = between(0.25, 1.1); const o = add(g, new T.CapsuleGeometry(0.022, 0.07, 3, 8), pick(['#ff5d8f', '#4cc9f0', '#ffd23f', '#7ae582', '#b388ff']), x + r * 1.0 * Math.sin(a) * Math.cos(e), h * Math.sin(e), z + r * 1.0 * Math.cos(a) * Math.cos(e)); o.rotation.set(rnd() * 3, 0, rnd() * 3); } }
function scoop(g, x, z, r, h, color, sauce, cherry, smile) { dome(g, x, z, r, h, color, sauce, smile); sprinkles(g, x, z, r * 0.98, h * 0.98); if (cherry) { ball(g, r * 0.19, '#ff3d5e', x, h * 1.1, z); const s = rod(g, 0.014, r * 0.32, '#5fae4b', x, h * 1.16, z); s.rotation.z = -0.3; } }
const CANDY = { peak: ['#d9b8ff', '#ffffff'], bare: ['#ffb3cf', '#fff3e0'], green: ['#a4ecc6', '#7a4a35'], ice: ['#bdeaff', '#ffffff'], mesa: ['#ffcf8a', '#8a4f33'] };
const sweets = (i, k) => () => { const g = new T.Group(); const [c, sauce] = CANDY[k]; const top = Math.max(...SHAPES[i].map((s) => s[3])); SHAPES[i].forEach(([x, z, r, h], j) => { if ((i + j) % 2 === 1 && k !== 'mesa') swirl(g, x, z, r * 0.92, h, [c, sauce === '#7a4a35' ? '#d8f8e6' : '#fff6fb'], h === top ? '#ff3d5e' : null); else scoop(g, x, z, r, h, c, sauce, h === top, h === top); }); return g; };
const lolly = (g, x, z, h) => { rod(g, 0.028, h * 0.6, '#ffffff', x, 0, z); const c = pick([['#ff6f9f', '#ffffff'], ['#54c8f0', '#ffffff'], ['#ffc93c', '#fff6d0'], ['#9b7bff', '#efe6ff'], ['#5fd68b', '#eafff0']]); for (let i = 0; i < 4; i++) { const o = add(g, new T.CylinderGeometry(h * (0.3 - i * 0.075), h * (0.3 - i * 0.075), 0.09 + i * 0.02, 28), c[i % 2], x, h * 0.74, z); o.rotation.x = 1.05; } };
const floss = (colors) => (g, x, z, h) => { cone(g, 0.07, h * 0.45, '#fff1d6', x, 0, z).rotation.x = Math.PI; const c = pick(colors); for (const [a, b, r] of [[0, 0.62, 0.3], [-0.2, 0.52, 0.2], [0.2, 0.54, 0.2], [0.03, 0.84, 0.2]]) ball(g, h * r, M(c, { roughness: 1 }), x + a * h, b * h, z + 0.02); };
const cane = (a) => (g, x, z, h) => { for (let i = 0; i < 7; i++) rod(g, 0.05, h * 0.1, i % 2 ? '#ffffff' : a, x, h * 0.1 * i, z); for (let i = 0; i < 7; i++) { const t = (i / 6) * Math.PI; ball(g, 0.055, i % 2 ? a : '#ffffff', x + 0.12 - Math.cos(t) * 0.12, h * 0.7 + Math.sin(t) * 0.13, z); } };
const macaron = (g, x, z, h) => { const c = pick(['#ffa9c6', '#a7e8c5', '#ffe08a', '#c9b3ff']); ball(g, h * 0.36, c, x, h * 0.42, z, 1, 0.45, 1); ball(g, h * 0.35, '#fffaf0', x, h * 0.28, z, 1, 0.25, 1); ball(g, h * 0.36, c, x, h * 0.14, z, 1, 0.42, 1); };

// ---- 氣球派對 ----
const POP = ['#ff5f7e', '#ffb02e', '#ffe14d', '#4fd18b', '#3fb8ff', '#a07bff', '#ff8ad0'];
const HAT = { peak: ['#8f7bff', '#ffffff', '#5cc8ff'], bare: ['#ffb02e', '#fff2c2', '#ff7f6e'], green: ['#4fd18b', '#e9ffd9', '#ffe14d'], ice: ['#6fd3ff', '#ffffff', '#c7efff'], mesa: ['#ff7f6e', '#ffe7a8', '#ffb02e'] };
function hat(g, x, z, r, h, c, smile) { const n = 6; for (let i = 0; i < n; i++) { const a = r * (1 - i / n); const b = r * (1 - (i + 1) / n); add(g, new T.CylinderGeometry(Math.max(0.03, b), a, h / n + 0.004, 40), c[i % c.length], x, (h * (i + 0.5)) / n, z); } ball(g, r * 0.2, '#fff6a8', x, h * 1.03, z); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; ball(g, 0.075, pick(POP), x + Math.cos(a) * r, 0.05, z + Math.sin(a) * r); } if (smile) for (const s of [-1, 1]) { ball(g, 0.075, INK, x + s * 0.17, h * 0.4, z + r * 0.62, 1, 1.3, 1); ball(g, 0.07, '#ff9bb0', x + s * 0.33, h * 0.29, z + r * 0.67, 1.2, 0.7, 1); } }
const hats = (i, k) => () => { const g = new T.Group(); const top = Math.max(...SHAPES[i].map((s) => s[3])); SHAPES[i].forEach(([x, z, r, h], j) => { const c = HAT[k]; hat(g, x, z, r * 0.88, h * 1.15, j % 2 ? [c[1], c[2], c[0]] : c, h === top); }); return g; };
const balloon = (n, colors = POP) => (g, x, z, h) => { for (let i = 0; i < n; i++) { const a = n === 1 ? 0 : i * (6.283 / n) + rnd(); const d = n === 1 ? 0 : 0.16; const bx = x + Math.cos(a) * d; const bz = z + Math.sin(a) * d * 0.7; const y = h * (0.72 + rnd() * 0.25); const s = add(g, new T.CylinderGeometry(0.009, 0.009, y, 5), '#ffffff', (bx + x) / 2, y / 2, (bz + z) / 2); s.rotation.z = -(bx - x) / y; const c = pick(colors); ball(g, h * 0.2, M(c, { roughness: 0.25 }), bx, y, bz, 1, 1.22, 1); ball(g, h * 0.04, '#ffffff', bx - h * 0.07, y + h * 0.1, bz + h * 0.16); cone(g, h * 0.05, h * 0.07, c, bx, y - h * 0.29, bz); } };
const gift = (g, x, z, h) => { const c = pick(POP); const s = h * 0.5; add(g, new T.BoxGeometry(s, s, s), c, x, s / 2, z).rotation.y = 0.4; add(g, new T.BoxGeometry(s * 1.03, s * 1.03, s * 0.2), '#fff', x, s / 2, z).rotation.y = 0.4; for (const k of [-1, 1]) ball(g, s * 0.2, '#fff', x + k * s * 0.2, s * 1.1, z, 1.2, 0.7, 0.6); };
const pinwheel = (g, x, z, h) => { rod(g, 0.022, h * 0.7, '#ffffff', x, 0, z); for (let i = 0; i < 6; i++) { const a = i * 1.047; const o = ball(g, h * 0.14, POP[i], x + Math.cos(a) * h * 0.16, h * 0.74 + Math.sin(a) * h * 0.16, z + 0.03, 1.2, 0.6, 0.3); o.rotation.z = a; } ball(g, h * 0.06, '#ffe14d', x, h * 0.74, z + 0.09); };

// ---- 環遊世界 ----
const ROCKY = { peak: ['#8f9db8', '#ffffff', 0.5], bare: ['#c2a27c', '#d9c29c', 0.8], green: ['#6fbf4f', '#8bd35f', 0.62], ice: ['#a9cdea', '#ffffff', 0.25], mesa: ['#e39a4c', '#f7c66b', 0.6] };
/** 圓潤但有稜線的尖山，山頂鋸齒狀的積雪 */
function alp(g, x, z, r, h, [rock, top, line]) {
  const N = 72; const K = 40; const pos = []; const col = []; const idx = []; const s = rnd() * 9; const a0 = new T.Color(rock); const dark = a0.clone().multiplyScalar(0.8); const cap = new T.Color(top);
  for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) {
    const t = j / K; const a = (i / N) * 6.28318; const rib = Math.abs(Math.sin(a * 3.5 + s)) * 0.6 + Math.abs(Math.sin(a * 2 + s * 2)) * 0.4;
    const R = r * (1 - t) ** 0.92 * (0.8 + rib * 0.28 * (0.35 + 0.65 * (1 - t))) + 0.03 * (1 - t); pos.push(x + Math.cos(a) * R, h * t * (0.96 + 0.04 * rib), z + Math.sin(a) * R);
    const edge = line + (Math.abs(((i / N) * 9 + s) % 1 - 0.5) - 0.25) * 0.42; const c = t > edge ? cap : a0.clone().lerp(dark, (1 - rib) * 0.8); col.push(c.r, c.g, c.b);
    if (j < K && i < N) { const q = j * (N + 1) + i; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide })));
}
const alps = (i, k) => () => { const g = new T.Group(); for (const [x, z, r, h] of SHAPES[i]) alp(g, x, z, r * 1.12, h * 1.18, ROCKY[k]); if (k === 'green' || k === 'bare') for (const [x, z] of [[-0.9, 0.75], [0.35, 0.95], [1.1, 0.8]]) if (i < 3) isleTree(['#4fb94c', '#66c955'])(g, x, z, 0.42); return g; };

// ---- 世界地標（自行簡化造型） ----
const box = (g, w, h, d, m, x, y, z, ry = 0) => { const o = add(g, new T.BoxGeometry(w, h, d), m, x, y + h / 2, z); o.rotation.y = ry; return o; };
const pyr = (g, r, h, m, x, y, z, ry = Math.PI / 4) => { const o = add(g, new T.ConeGeometry(r, h, 4), M(m, { flatShading: true }), x, y + h / 2, z); o.rotation.y = ry; return o; };
const onion = (g, r, m, x, y, z) => lathe(g, [[r * 0.55, 0], [r * 0.95, r * 0.35], [r, r * 0.75], [r * 0.7, r * 1.25], [r * 0.2, r * 1.75], [0.001, r * 2.2]], m, x, y, z);
const beam = (g, a, b, r, m) => { const A = new T.Vector3(...a); const B = new T.Vector3(...b); const o = add(g, new T.CylinderGeometry(r, r, A.distanceTo(B), 8), m); o.position.copy(A.clone().add(B).multiplyScalar(0.5)); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
const disc = (g, r, m, x, y, z) => { const o = add(g, new T.CylinderGeometry(r, r, 0.04, 28), m, x, y, z); o.rotation.x = Math.PI / 2; return o; };
const pad = (g, r = 0.95, c = '#a5df6e') => ball(g, r, c, 0, 0, 0, 1.1, 0.08, 0.72);
const LANDMARKS = {
  liberty(g) { const c = '#7fd6bd'; box(g, 0.8, 0.22, 0.6, '#f0dcb8', 0, 0, 0); box(g, 0.52, 0.5, 0.42, '#e4c99c', 0, 0.22, 0); lathe(g, [[0.3, 0], [0.24, 0.4], [0.16, 0.85], [0.1, 0.95]], c, 0, 0.72, 0); ball(g, 0.15, c, 0, 1.78, 0); for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; beam(g, [Math.sin(a) * 0.12, 1.84 + Math.cos(a) * 0.08, 0], [Math.sin(a) * 0.3, 1.86 + Math.cos(a) * 0.25, 0], 0.025, c); } beam(g, [0.1, 1.5, 0], [0.34, 2.05, 0], 0.06, c); cone(g, 0.09, 0.1, '#ffd23f', 0.35, 2.05, 0).rotation.x = Math.PI; ball(g, 0.09, '#ff9d3c', 0.35, 2.2, 0, 0.9, 1.4, 0.9); box(g, 0.18, 0.26, 0.08, c, -0.24, 1.25, 0.12); },
  bigben(g) { box(g, 1.1, 0.45, 0.5, '#e9b96a', 0.55, 0, -0.1); for (let i = 0; i < 4; i++) cone(g, 0.07, 0.2, '#6d86a8', 0.2 + i * 0.28, 0.45, 0.05); box(g, 0.42, 1.5, 0.42, '#f1c77c', -0.15, 0, 0); box(g, 0.5, 0.42, 0.5, '#e2ad58', -0.15, 1.4, 0); disc(g, 0.17, '#ffffff', -0.15, 1.61, 0.26); beam(g, [-0.15, 1.61, 0.3], [-0.15, 1.73, 0.3], 0.015, INK); beam(g, [-0.15, 1.61, 0.3], [-0.06, 1.61, 0.3], 0.015, INK); pyr(g, 0.38, 0.55, '#5f7fae', -0.15, 1.82, 0); ball(g, 0.04, '#ffd23f', -0.15, 2.4, 0); box(g, 0.36, 0.24, 0.2, '#ff4d5e', 0.55, 0.02, 0.5); },
  eiffel(g) { const c = '#c98f5a'; for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { beam(g, [x * 0.52, 0, z * 0.42], [x * 0.27, 0.62, z * 0.22], 0.065, c); beam(g, [x * 0.27, 0.62, z * 0.22], [x * 0.12, 1.25, z * 0.1], 0.05, c); beam(g, [x * 0.12, 1.25, z * 0.1], [0, 2.25, 0], 0.035, c); } for (let i = 0; i < 4; i++) { const y = 0.75 + i * 0.22; const k = 0.24 - i * 0.045; beam(g, [-k, y, k], [k, y + 0.16, k], 0.02, c); beam(g, [k, y, k], [-k, y + 0.16, k], 0.02, c); } box(g, 0.72, 0.08, 0.6, '#dba56d', 0, 0.58, 0); box(g, 0.36, 0.07, 0.3, '#dba56d', 0, 1.2, 0); const a = add(g, new T.TorusGeometry(0.36, 0.035, 8, 24, Math.PI), c, 0, 0.12, 0.38); a.scale.y = 1.1; ball(g, 0.05, '#ff4d5e', 0, 2.3, 0); },
  pyramids(g) { pyr(g, 0.95, 1.15, '#f5c25b', -0.25, 0, -0.1); pyr(g, 0.6, 0.72, '#eeb54c', 0.75, 0, 0.1); pyr(g, 0.24, 0.29, '#ffe9b0', -0.25, 0.87, -0.1); ball(g, 0.16, '#ffd98a', 0.05, 0.42, 0.75); box(g, 0.24, 0.2, 0.5, '#eebb5d', 0.05, 0.1, 0.55); box(g, 0.36, 0.26, 0.12, '#58b7e8', 0.05, 0.32, 0.66); },
  taj(g) { box(g, 1.7, 0.16, 0.9, '#fff2f4', 0, 0, 0); box(g, 0.95, 0.6, 0.6, '#ffffff', 0, 0.16, 0); onion(g, 0.34, '#f6f3ff', 0, 0.8, 0); ball(g, 0.04, '#ffd23f', 0, 1.6, 0); for (const s of [-1, 1]) { onion(g, 0.14, '#ffffff', s * 0.36, 0.76, 0.08); rod(g, 0.065, 1.1, '#ffffff', s * 0.76, 0.16, 0.2, 0.05); onion(g, 0.08, '#e9e2ff', s * 0.76, 1.26, 0.2); disc(g, 0.09, '#b9c8ee', s * 0.32, 0.44, 0.31); } disc(g, 0.16, '#a5b6e4', 0, 0.44, 0.31); box(g, 0.32, 0.28, 0.04, '#a5b6e4', 0, 0.16, 0.3); box(g, 0.3, 0.04, 0.5, '#5cc4f2', 0, 0, 0.7); },
  opera(g) { box(g, 1.9, 0.18, 0.95, '#e8b98a', 0, 0, 0); for (const [x, r, k] of [[-0.6, 0.5, 1], [-0.12, 0.62, 1], [0.36, 0.48, 1], [0.78, 0.34, 1]]) { const o = add(g, new T.SphereGeometry(r, 24, 16, 0, Math.PI, 0, Math.PI / 2), M('#ffffff', { side: 2 }), x, 0.18, 0); o.scale.set(0.62, 1.5 * k, 0.75); o.rotation.z = -0.42; } },
  torii(g) { const c = '#ff4f3d'; for (const s of [-1, 1]) { rod(g, 0.09, 1.35, c, s * 0.5, 0, 0); rod(g, 0.12, 0.14, '#4a3440', s * 0.5, 0, 0); } box(g, 1.3, 0.11, 0.14, c, 0, 0.98, 0); box(g, 1.55, 0.14, 0.2, c, 0, 1.34, 0); box(g, 1.75, 0.09, 0.26, '#4a3440', 0, 1.47, 0); for (const s of [-1, 1]) { const o = box(g, 0.26, 0.09, 0.26, '#4a3440', s * 0.92, 1.51, 0); o.rotation.z = s * 0.35; } box(g, 0.16, 0.26, 0.08, '#ffd23f', 0, 1.08, 0.08); for (const s of [-1, 1]) { ball(g, 0.2, '#ffb3cf', s * 0.95, 0.42, 0.1); rod(g, 0.04, 0.3, '#a8734a', s * 0.95, 0, 0.1); } },
  colosseum(g) { for (const [y, r, h, c] of [[0, 0.95, 0.34, '#f2cf96'], [0.34, 0.92, 0.3, '#eac283'], [0.64, 0.88, 0.26, '#f2cf96']]) { const o = add(g, new T.CylinderGeometry(r, r, h, 40, 1, true, y > 0.6 ? 0.5 : 0, y > 0.6 ? 4.6 : 6.284), M(c, { side: 2 }), 0, y + h / 2, 0); o.scale.z = 0.72; for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; if (y > 0.6 && (a < 1 || a > 4.9)) continue; const q = box(g, 0.13, h * 0.6, 0.05, '#9c6a48', Math.sin(a) * r * 1.005, y + h * 0.1, Math.cos(a) * r * 0.725); q.rotation.y = a; } } },
  basil(g) { box(g, 1.1, 0.4, 0.7, '#e8604f', 0, 0, 0); for (const [x, z, r, h, c, b] of [[0, 0, 0.17, 1.15, '#ffd23f', '#e8604f'], [-0.42, 0.1, 0.19, 0.8, '#3fb8ff', '#ffffff'], [0.42, 0.1, 0.19, 0.85, '#4fd18b', '#ffffff'], [-0.2, 0.32, 0.15, 0.58, '#ff8ad0', '#fff0d0'], [0.22, 0.32, 0.15, 0.62, '#ffb02e', '#ffffff']]) { rod(g, r * 0.72, h, b, x, 0.1, z); onion(g, r, c, x, 0.1 + h, z); for (let i = 0; i < 3; i++) add(g, new T.TorusGeometry(r * (0.98 - i * 0.2), 0.02, 6, 20), '#ffffff', x, 0.1 + h + r * (0.6 + i * 0.45), z).rotation.x = Math.PI / 2; ball(g, 0.035, '#ffd23f', x, 0.12 + h + r * 2.25, z); } },
  wall(g) { const at = (t) => [-1 + t * 2, 0.25 + Math.sin(t * 6) * 0.16, Math.cos(t * 5) * 0.3]; for (let i = 0; i < 24; i++) { const [x, y, z] = at(i / 24); box(g, 0.14, y + 0.2, 0.22, '#d8bd92', x, 0, z); if (i % 2) box(g, 0.08, 0.09, 0.24, '#c9a878', x, y + 0.2, z); } for (const t of [0.05, 0.5, 0.92]) { const [x, y, z] = at(t); box(g, 0.34, y + 0.42, 0.34, '#e2c99f', x, 0, z); pyr(g, 0.32, 0.22, '#c9603f', x, y + 0.42, z); } },
  taipei(g) { box(g, 0.62, 0.3, 0.55, '#4fb8a8', 0, 0, 0); for (let i = 0; i < 7; i++) { const o = add(g, new T.CylinderGeometry(0.29, 0.2, 0.22, 4), M(i % 2 ? '#5cd0bd' : '#46b8a6', { flatShading: true }), 0, 0.41 + i * 0.22, 0); o.rotation.y = Math.PI / 4; } box(g, 0.2, 0.18, 0.2, '#3ea594', 0, 1.84, 0); cone(g, 0.05, 0.5, '#dff7f2', 0, 2.02, 0); ball(g, 0.12, '#ff8fb3', -0.55, 0.12, 0.35); ball(g, 0.12, '#ffd84d', 0.55, 0.12, 0.35); },
  christ(g) { dome(g, 0, 0, 0.8, 0.85, '#6cc95a'); box(g, 0.24, 0.2, 0.2, '#d9d4cc', 0, 0.8, 0); lathe(g, [[0.15, 0], [0.11, 0.5], [0.12, 0.72], [0.05, 0.8]], '#fff8ee', 0, 1, 0); beam(g, [-0.55, 1.66, 0], [0.55, 1.66, 0], 0.07, '#fff8ee'); ball(g, 0.1, '#fff8ee', 0, 1.9, 0); },
  pisa(g) { const t = new T.Group(); g.add(t); for (let i = 0; i < 6; i++) { rod(t, 0.33, 0.24, '#fff6e6', 0, i * 0.28, 0); rod(t, 0.38, 0.05, '#e9cfa6', 0, i * 0.28 + 0.23, 0); for (let k = 0; k < 7; k++) { const a = -1.3 + k * 0.433; box(t, 0.06, 0.15, 0.03, '#b98f6a', Math.sin(a) * 0.33, i * 0.28 + 0.04, Math.cos(a) * 0.33).rotation.y = a; } } rod(t, 0.23, 0.26, '#fff6e6', 0, 1.68, 0); rod(t, 0.26, 0.05, '#ff7f6e', 0, 1.94, 0); t.rotation.z = -0.16; },
  moai(g) { for (const [x, z, k] of [[-0.55, 0, 0.85], [0.1, 0.1, 1.05], [0.7, -0.05, 0.75]]) { const c = '#a5a0ab'; const o = box(g, 0.42 * k, 1.25 * k, 0.36 * k, c, x, 0, z); o.scale.set(1, 1, 1); box(g, 0.48 * k, 0.14 * k, 0.12 * k, '#8f8a97', x, 0.93 * k, z + 0.19 * k); box(g, 0.13 * k, 0.4 * k, 0.17 * k, c, x, 0.55 * k, z + 0.22 * k); box(g, 0.24 * k, 0.06 * k, 0.06 * k, '#6f6a78', x, 0.36 * k, z + 0.19 * k); rod(g, 0.22 * k, 0.2 * k, '#e2714f', x, 1.25 * k, z); } },
  windmill(g) { rod(g, 0.36, 0.95, '#fff3dc', 0, 0, 0, 0.25); cone(g, 0.34, 0.34, '#ff7f5c', 0, 0.95, 0); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; const o = box(g, 0.13, 0.7, 0.03, '#ffffff', Math.sin(a) * 0.38, 0.98 + Math.cos(a) * 0.38 - 0.35, 0.38); o.rotation.z = -a; } ball(g, 0.07, '#ffd23f', 0, 0.98, 0.4); for (let i = 0; i < 7; i++) { ball(g, 0.075, POP[i], -0.75 + i * 0.25, 0.12, 0.62, 1, 1.4, 1); } },
  wat(g) { box(g, 1.3, 0.16, 0.8, '#fff0d0', 0, 0, 0); box(g, 0.8, 0.4, 0.5, '#ffffff', 0, 0.16, 0); for (const [y, w] of [[0.55, 1], [0.76, 0.72]]) { const o = add(g, new T.ConeGeometry(w * 0.68, 0.36, 4), M('#ff8a3c', { flatShading: true }), 0, y + 0.18, 0); o.rotation.y = Math.PI / 4; o.scale.z = 0.75; } lathe(g, [[0.2, 0], [0.16, 0.2], [0.07, 0.45], [0.02, 0.95], [0.001, 1]], '#ffd23f', 0, 1, 0); for (const s of [-1, 1]) lathe(g, [[0.17, 0], [0.18, 0.15], [0.07, 0.4], [0.001, 0.9]], '#ffd23f', s * 0.62, 0.16, 0.15); },
  maya(g) { for (let i = 0; i < 6; i++) box(g, 1.5 - i * 0.22, 0.17, 1.1 - i * 0.16, i % 2 ? '#e3c48f' : '#f1d7a5', 0, i * 0.17, 0); box(g, 0.32, 0.26, 0.26, '#f7e2b8', 0, 1.02, 0); box(g, 0.42, 0.07, 0.34, '#c9a066', 0, 1.28, 0); const r = box(g, 0.26, 0.04, 1.15, '#fff1cf', 0, 0.5, 0.3); r.rotation.x = 1.0; },
  bridge(g) { const c = '#ff6a45'; box(g, 2.2, 0.07, 0.24, c, 0, 0.5, 0); for (const s of [-1, 1]) { for (const z of [-0.1, 0.1]) box(g, 0.09, 1.35, 0.06, c, s * 0.55, 0, z); box(g, 0.09, 0.06, 0.26, c, s * 0.55, 1.05, 0); for (let i = 0; i < 8; i++) { const y = (t) => 0.6 + 0.72 * Math.abs(t) ** 2; const a = (i / 8) * s; const b = ((i + 1) / 8) * s; beam(g, [a * 0.55, y(a), 0.1], [b * 0.55, y(b), 0.1], 0.022, c); if (i) beam(g, [a * 0.55, y(a), 0.1], [a * 0.55, 0.54, 0.1], 0.012, c); } beam(g, [s * 0.55, 1.32, 0.1], [s * 1.08, 0.56, 0.1], 0.022, c); } },
  twins(g) { for (const s of [-1, 1]) { let y = 0; for (const [r, h] of [[0.25, 0.7], [0.21, 0.5], [0.16, 0.35], [0.1, 0.22]]) { rod(g, r, h, y ? '#c9dbe8' : '#b5cbdc', s * 0.33, y, 0); rod(g, r * 1.08, 0.04, '#f4fbff', s * 0.33, y + h - 0.04, 0); y += h; } cone(g, 0.05, 0.42, '#eef6fb', s * 0.33, y, 0); } box(g, 0.5, 0.06, 0.1, '#7da2bd', 0, 0.86, 0); },
  burj(g) { let y = 0; for (const [r, h] of [[0.42, 0.35], [0.33, 0.4], [0.25, 0.42], [0.17, 0.42], [0.1, 0.36]]) { rod(g, r, h, y % 0.8 < 0.4 ? '#bcd9ee' : '#d7ebf8', 0, y, 0, r * 0.92); y += h; } cone(g, 0.05, 0.42, '#ffffff', 0, y, 0); for (const s of [-1, 1]) islePalm(g, s * 0.75, 0.2, 0.7); },
  parthenon(g) { box(g, 1.6, 0.14, 0.95, '#f3e6cf', 0, 0, 0); box(g, 1.45, 0.1, 0.82, '#fff8ea', 0, 0.14, 0); for (let i = 0; i < 6; i++) rod(g, 0.075, 0.6, '#ffffff', -0.6 + i * 0.24, 0.24, 0.32); box(g, 1.2, 0.6, 0.4, '#e6d3b3', 0, 0.24, -0.1); box(g, 1.45, 0.13, 0.82, '#fff8ea', 0, 0.84, 0); const s = new T.Shape(); s.moveTo(-0.76, 0); s.lineTo(0, 0.34); s.lineTo(0.76, 0); add(g, new T.ExtrudeGeometry(s, { depth: 0.84, bevelEnabled: false }), '#f3e6cf', 0, 0.97, -0.42); },
  baobab(g) { for (const [x, z, k] of [[-0.5, 0, 1], [0.55, 0.15, 0.8]]) { rod(g, 0.2 * k, 0.95 * k, '#c08a5c', x, 0, z, 0.15 * k); for (const [a, b, r] of [[0, 1.15, 0.26], [-0.32, 1.02, 0.2], [0.32, 1.05, 0.2]]) ball(g, r * k, '#9ccf4a', x + a * k, b * k, z, 1.3, 0.55, 1); } },
  seoul(g) { dome(g, 0, 0, 0.75, 0.5, '#6cc95a'); rod(g, 0.09, 1.05, '#ffffff', 0, 0.4, 0, 0.07); lathe(g, [[0.1, 0], [0.26, 0.12], [0.28, 0.24], [0.16, 0.36], [0.08, 0.4]], '#5cc4f2', 0, 1.3, 0); rod(g, 0.035, 0.5, '#ff5f7e', 0, 1.68, 0); for (const s of [-1, 1]) isleTree(['#4fb94c'])(g, s * 0.55, 0.3, 0.45); },
  cntower(g) { rod(g, 0.13, 1.35, '#f0ebe4', 0, 0, 0, 0.07); lathe(g, [[0.08, 0], [0.26, 0.1], [0.26, 0.2], [0.1, 0.3]], '#ff5f5f', 0, 1.3, 0); rod(g, 0.03, 0.6, '#ffffff', 0, 1.58, 0); for (const [x, h, c] of [[-0.5, 0.7, '#8fc7f2'], [0.45, 0.85, '#a5b8f5'], [0.75, 0.5, '#ffd08a']]) box(g, 0.3, h, 0.3, c, x, 0, -0.05); },
  igloo(g) { ball(g, 0.6, '#eef9ff', 0, 0, 0, 1, 0.95, 1); const o = add(g, new T.CylinderGeometry(0.25, 0.25, 0.4, 20), '#d3eefc', 0, 0.05, 0.6); o.rotation.x = Math.PI / 2; disc(g, 0.18, '#5a7fb0', 0, 0.09, 0.8); for (const [x, z] of [[-0.85, 0.1], [0.85, 0]]) isleSnow(g, x, z, 0.75); },
  rocket(g) { box(g, 1, 0.1, 0.7, '#d9dfe8', 0, 0, 0); lathe(g, [[0.16, 0], [0.24, 0.35], [0.23, 0.95], [0.12, 1.35], [0.001, 1.6]], '#ffffff', 0, 0.2, 0); lathe(g, [[0.17, 0], [0.12, 0.2], [0.001, 0.46]], '#ff5f5f', 0, 1.36, 0); disc(g, 0.09, '#5cc4f2', 0, 1.1, 0.23); for (const a of [0.6, 2.2, 3.7, 5.3]) box(g, 0.05, 0.36, 0.24, '#ff5f5f', Math.sin(a) * 0.26, 0.12, Math.cos(a) * 0.26, a); box(g, 0.1, 1.3, 0.1, '#ffb347', 0.5, 0.1, -0.1); },
};
LANDMARKS.compass = (g) => { const d = new T.Group(); g.add(d); for (let i = 0; i < 8; i++) { const a = i * 0.785; const l = i % 2 ? 0.55 : 0.95; const o = add(d, new T.ConeGeometry(0.15, l, 4), i === 2 ? '#ff5f5f' : i % 2 ? '#ffd23f' : '#ffffff', Math.cos(a) * l * 0.5, 0.08, -Math.sin(a) * l * 0.5); o.rotation.set(-Math.PI / 2, 0, a - Math.PI / 2); } ball(d, 0.17, '#ffd23f', 0, 0.1, 0, 1, 0.6, 1); };
/** 海上與天空的小東西，由動態圖層移動 */
const TOYS = {
  duck(g) { ball(g, 0.42, '#ffd52e', 0, 0.28, 0, 1.25, 0.78, 0.95); ball(g, 0.31, '#ffd52e', 0.28, 0.78, 0.05); const b = cone(g, 0.12, 0.25, '#ff8a2e', 0.6, 0.62, 0.12); b.rotation.z = -1.57; b.scale.z = 1.3; ball(g, 0.05, INK, 0.42, 0.88, 0.3); const t = cone(g, 0.16, 0.3, '#ffd52e', -0.5, 0.36, 0); t.rotation.z = 0.8; ball(g, 0.2, '#ffc414', -0.08, 0.32, 0.34, 1.3, 0.7, 0.5); },
  serpent(g) { const c = '#46c98b'; for (const [x, r] of [[-0.75, 0.2], [-0.05, 0.27]]) add(g, new T.TorusGeometry(r, 0.12, 12, 24, Math.PI), c, x, 0, 0); for (let i = 0; i < 6; i++) ball(g, 0.14 - i * 0.004, c, 0.6 + Math.sin(i * 0.5) * 0.08, i * 0.15, 0); ball(g, 0.22, c, 0.74, 0.92, 0.03, 1.25, 0.9, 1); ball(g, 0.05, INK, 0.82, 1, 0.24); ball(g, 0.06, '#ff9bb0', 0.95, 0.88, 0.2, 1, 0.7, 0.5); for (const [x, y] of [[-0.75, 0.33], [-0.05, 0.4], [0.5, 0.72], [0.6, 1.16]]) cone(g, 0.08, 0.17, '#ffd23f', x, y, 0); },
  whale(g) { ball(g, 0.55, '#4f9df0', 0, 0.2, 0, 1.35, 0.78, 0.95); ball(g, 0.46, '#e8f5ff', 0.12, 0.08, 0.14, 1.3, 0.6, 0.9); for (const s of [-1, 1]) { const t = ball(g, 0.2, '#4f9df0', -0.88, 0.62, s * 0.1, 0.9, 0.4, 1); t.rotation.z = -0.7 * s; } rod(g, 0.12, 0.4, '#4f9df0', -0.72, 0.2, 0).rotation.z = 0.5; ball(g, 0.055, INK, 0.5, 0.3, 0.42); ball(g, 0.07, '#ff9bb0', 0.62, 0.18, 0.36, 1, 0.7, 0.5); for (const [x, y] of [[0, 0.75], [0.02, 0.92], [-0.12, 1.02], [0.16, 1.04], [-0.22, 0.95], [0.26, 0.96]]) ball(g, 0.075, '#bfeaff', x + 0.05, y, 0); },
  boat(g) { lathe(g, [[0.001, 0], [0.3, 0.02], [0.46, 0.3], [0.42, 0.32], [0.001, 0.2]], '#b8743e', 0, 0, 0).scale.set(1.3, 1, 0.75); add(g, new T.TorusGeometry(0.45, 0.04, 8, 30), '#ffffff', 0, 0.3, 0).rotation.x = Math.PI / 2; rod(g, 0.035, 1.15, '#8a5630', 0, 0.2, 0); const s = ball(g, 0.42, '#ffffff', 0.12, 0.85, 0.06, 1, 0.9, 0.3); s.rotation.y = 0.3; ball(g, 0.12, '#ff5f5f', 0.13, 0.87, 0.18, 1, 1, 0.3); box(g, 0.24, 0.13, 0.02, '#ff5f5f', -0.13, 1.28, 0); },
  turtle(g) { ball(g, 0.5, '#4fb96a', 0, 0.2, 0, 1.15, 0.7, 0.95); for (const [x, y, z] of [[0, 0.52, 0.1], [-0.28, 0.4, 0.2], [0.28, 0.4, 0.2], [0, 0.32, 0.42]]) ball(g, 0.13, '#8adf7c', x, y, z, 1, 0.5, 1); ball(g, 0.2, '#b9e88a', 0.68, 0.28, 0.1); ball(g, 0.045, INK, 0.78, 0.34, 0.26); for (const [x, z] of [[0.35, 0.5], [-0.4, 0.45]]) ball(g, 0.18, '#b9e88a', x, 0.06, z, 1.3, 0.3, 1); },
  cargo(g) { const h = box(g, 1.7, 0.3, 0.42, '#e85f5f', 0, 0, 0); h.scale.x = 1; box(g, 1.72, 0.08, 0.44, '#ffffff', 0, 0.28, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(g, 0.26, 0.19, 0.32, POP[(i * 2 + j * 3) % 7], -0.24 + i * 0.29, 0.36 + j * 0.2, 0); box(g, 0.28, 0.5, 0.34, '#ffffff', -0.65, 0.36, 0); box(g, 0.2, 0.1, 0.02, '#5cc4f2', -0.65, 0.66, 0.18); },
  berg(g) { pyr(g, 0.6, 0.95, '#f4fcff', -0.15, 0, 0, 0.4); pyr(g, 0.42, 0.6, '#cfeefc', 0.45, 0, 0.15, 0.9); },
  balloon(g) { for (let i = 0; i < 12; i++) { const o = add(g, new T.SphereGeometry(0.62, 6, 22, (i / 12) * 6.283, 6.283 / 12), i % 2 ? '#ffffff' : ['#ff5f7e', '#ffb02e', '#3fb8ff'][(i / 2) % 3], 0, 1.35, 0); o.scale.y = 1.12; } cone(g, 0.34, 0.3, '#ff8a5c', 0, 0.58, 0).rotation.x = Math.PI; for (const [x, z] of [[-0.14, 0.1], [0.14, 0.1]]) beam(g, [x, 0.34, z], [x * 1.8, 0.78, z], 0.012, '#8a5630'); box(g, 0.32, 0.25, 0.28, '#c98a4b', 0, 0.1, 0); box(g, 0.36, 0.05, 0.32, '#8a5630', 0, 0.32, 0); },
};

// ---- 共用 ----
function clump(kinds, count, spread, lo, hi) {
  const g = new T.Group(); const pts = [];
  for (let t = 0; t < 600 && pts.length < count; t++) { const a = rnd() * 6.283; const r = Math.sqrt(rnd()) * spread; const x = Math.cos(a) * r * 1.3; const z = Math.sin(a) * r; if (pts.every((q) => Math.hypot(q[0] - x, q[1] - z) > 0.46)) pts.push([x, z]); }
  for (const [x, z] of pts) pick(kinds)(g, x, z, between(lo, hi)); return g;
}
const pebbles = (colors, smile) => () => { const g = new T.Group(); for (const [x, z, r] of [[-0.3, 0, 0.27], [0.25, 0.1, 0.2], [0.02, 0.3, 0.13]]) ball(g, r, pick(colors), x, r * 0.55, z, 1.15, 0.8, 1); if (smile) face(g, -0.3, 0.1, 0, 0.29, 0.23, 1.3); return g; };
const mounds = (a, b) => () => { const g = new T.Group(); for (const [x, z, r] of [[-0.7, 0, 0.62], [0.45, -0.2, 0.75], [0.2, 0.45, 0.42]]) ball(g, r, r > 0.6 ? a : b, x, 0, z, 1.35, 0.5, 0.8); return g; };
const glow = (on, off = '#8a5a4a') => (on ? new T.MeshBasicMaterial({ color: '#ffd95e' }) : M(off));
function cottage(g, x, z, s, ry, wall, roof, on, trim) {
  const o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o);
  rod(o, 0.42, 0.5, wall, 0, 0, 0, 0.4); lathe(o, [[0.001, -0.05], [0.54, -0.05], [0.58, 0.02], [0.4, 0.2], [0.14, 0.52], [0.001, 0.62]], roof, 0, 0.5, 0);
  if (trim) for (let i = 0; i < 12; i++) ball(o, 0.07, trim, Math.cos(i * 0.5236) * 0.54, 0.5, Math.sin(i * 0.5236) * 0.54);
  add(o, new T.BoxGeometry(0.17, 0.27, 0.05), '#a8694a', 0, 0.14, 0.41); for (const k of [-1, 1]) add(o, new T.CylinderGeometry(0.07, 0.07, 0.06, 16), glow(on), k * 0.24, 0.32, 0.33).rotation.x = Math.PI / 2;
}
const village = (walls, roofs, trim) => (on) => { const g = new T.Group(); [[-0.6, -0.15, 0.85, 0.3], [0.1, -0.4, 1, 0], [0.7, 0.05, 0.8, -0.3], [-0.05, 0.42, 0.75, 0.1]].forEach(([x, z, s, r], i) => cottage(g, x, z, s, r, walls[i % walls.length], roofs[i % roofs.length], on, trim)); return g; };
const palace = (wall, roofs, trim) => (on) => { const g = new T.Group(); for (const [x, z, r, h, i] of [[-0.8, 0.1, 0.24, 0.85, 0], [0.8, 0.1, 0.24, 0.85, 1], [-0.42, -0.25, 0.26, 1.25, 2], [0.42, -0.25, 0.26, 1.25, 3], [0, -0.1, 0.36, 1.45, 4]]) { rod(g, r, h, wall, x, 0, z); if (trim) for (let k = 0; k < 10; k++) ball(g, 0.055, trim, x + Math.cos(k * 0.628) * r, h, z + Math.sin(k * 0.628) * r); cone(g, r * 1.3, h * 0.45, roofs[i % roofs.length], x, h, z); ball(g, 0.06, '#ffe14d', x, h * 1.47, z); add(g, new T.CylinderGeometry(0.055, 0.055, 0.05, 14), glow(on), x, h * 0.72, z + r).rotation.x = Math.PI / 2; } add(g, new T.BoxGeometry(1.5, 0.42, 0.3), wall, 0, 0.21, 0.2); const d = add(g, new T.CylinderGeometry(0.17, 0.17, 0.05, 20), '#a8694a', 0, 0.2, 0.36); d.rotation.x = Math.PI / 2; return g; };
function cake(on) { const g = new T.Group(); [[1, 0.42, '#ffb3cf'], [0.72, 0.4, '#fff3dc'], [0.44, 0.36, '#a9e8ff']].reduce((y, [r, h, c]) => { rod(g, r, h, c, 0, y, 0); for (let i = 0; i < 16; i++) ball(g, r * 0.13, '#ffffff', Math.cos(i * 0.3927) * r * 0.96, y + h, Math.sin(i * 0.3927) * r * 0.96); return y + h; }, 0); for (const [x, z, c] of [[-0.2, 0.1, '#ff5d8f'], [0.2, 0.1, '#4cc9f0'], [0, -0.12, '#ffd23f']]) { rod(g, 0.035, 0.32, c, x, 1.18, z); ball(g, 0.06, on ? glow(true) : '#ff9d3c', x, 1.56, z, 0.8, 1.5, 0.8); } for (let i = 0; i < 5; i++) ball(g, 0.09, '#ff3d5e', -0.56 + i * 0.28, 0.9, 0.5 - Math.abs(i - 2) * 0.03); return g; }
function tent(g, x, z, r, h, c, on) { const seg = 16; for (let i = 0; i < seg; i++) { const m = i % 2 ? '#ffffff' : c; const w = add(g, new T.CylinderGeometry(r, r, h * 0.45, 3, 1, false, (i / seg) * 6.283, 6.283 / seg), m, x, h * 0.225, z); w.material.side = 2; const t = add(g, new T.ConeGeometry(r * 1.18, h * 0.6, 3, 1, false, (i / seg) * 6.283, 6.283 / seg), m, x, h * 0.75, z); t.material.side = 2; } ball(g, 0.07, '#ffe14d', x, h * 1.07, z); add(g, new T.BoxGeometry(r * 0.4, h * 0.3, 0.04), glow(on, '#6d4a7a'), x, h * 0.15, z + r); }
const fair = (cs) => (on) => { const g = new T.Group(); tent(g, -0.45, 0, 0.45, 0.95, cs[0], on); tent(g, 0.5, 0.15, 0.38, 0.75, cs[1], on); return g; };
function wheel(on) { const g = new T.Group(); const y = 1.05; for (const s of [-1, 1]) { const l = rod(g, 0.045, 1.15, '#ffffff', s * 0.24, 0, 0); l.rotation.z = s * 0.4; } add(g, new T.TorusGeometry(0.8, 0.05, 10, 48), '#ff8ad0', 0, y, 0); add(g, new T.TorusGeometry(0.52, 0.03, 8, 40), '#ffffff', 0, y, 0); for (let i = 0; i < 8; i++) { const a = i * 0.7854; const s = add(g, new T.CylinderGeometry(0.02, 0.02, 1.6, 6), '#ffe9f5', 0, y, 0); s.rotation.z = a; ball(g, 0.15, on && i % 2 ? glow(true) : POP[i % 7], Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, 0.06, 1, 0.9, 0.9); } ball(g, 0.13, on ? glow(true) : '#ffe14d', 0, y, 0.08); tent(g, -0.95, 0.35, 0.34, 0.66, '#3fb8ff', on); tent(g, 0.95, 0.35, 0.34, 0.66, '#ff5f7e', on); return g; }

// ---- 各地動物 ----
function critter({ c, belly = '#ffffff', ear = 'round', earC = c, neck = 0, long = false, spots, extra }) {
  return () => {
    const g = new T.Group(); const hy = 0.66 + neck; ball(g, 0.42, c, 0, 0.36, 0, long ? 1.25 : 1, 0.92, 0.95); ball(g, 0.27, belly, 0, 0.3, 0.2, 1, 1, 0.85);
    for (const s of [-1, 1]) { ball(g, 0.13, earC === c ? c : earC, s * 0.25, 0.08, 0.22, 1, 0.9, 1.2); ball(g, 0.11, earC === c ? c : earC, s * 0.4, 0.4, 0.12, 0.8, 1.2, 0.9); }
    if (neck) rod(g, 0.17, neck + 0.4, c, 0, 0.45, 0.02, 0.15);
    ball(g, 0.4, c, 0, hy + 0.16, 0.06, 1.12, 0.95, 0.98);
    for (const s of [-1, 1]) {
      if (ear === 'round') ball(g, 0.14, earC, s * 0.32, hy + 0.48, 0);
      if (ear === 'long') { const o = ball(g, 0.12, earC, s * 0.2, hy + 0.68, 0, 0.75, 2.2, 0.5); o.rotation.z = -s * 0.2; }
      if (ear === 'big') ball(g, 0.3, earC, s * 0.5, hy + 0.2, -0.04, 0.95, 1.1, 0.3);
      if (ear === 'cat') { const o = cone(g, 0.13, 0.26, earC, s * 0.27, hy + 0.42, 0); o.rotation.z = -s * 0.3; }
      ball(g, 0.052, INK, s * 0.17, hy + 0.2, 0.43, 1, 1.3, 0.8); ball(g, 0.018, '#ffffff', s * 0.17 - 0.015, hy + 0.235, 0.475); ball(g, 0.065, '#ff9bb0', s * 0.31, hy + 0.08, 0.36, 1.1, 0.7, 0.6);
    }
    ball(g, 0.045, INK, 0, hy + 0.11, 0.47, 1.3, 0.8, 0.8);
    if (spots) for (const [x, y, z] of [[-0.32, 0.5, 0.24], [0.33, 0.35, 0.26], [-0.2, hy + 0.42, 0.3], [0.1, neck * 0.6 + 0.6, 0.16]]) ball(g, 0.085, spots, x, y, z, 1, 1, 0.6);
    extra?.(g, hy); return g;
  };
}
const patch = (c) => (g, hy) => { for (const s of [-1, 1]) ball(g, 0.12, c, s * 0.17, hy + 0.18, 0.36, 0.9, 1.15, 0.6); for (const s of [-1, 1]) { ball(g, 0.05, '#ffffff', s * 0.17, hy + 0.2, 0.44, 1, 1.2, 0.8); ball(g, 0.032, INK, s * 0.17, hy + 0.2, 0.485); } };
const ANIMALS = {
  panda: critter({ c: '#ffffff', earC: '#4b4550', extra: patch('#4b4550') }), bear: critter({ c: '#ffffff', belly: '#eef6ff', earC: '#ffffff' }), brown: critter({ c: '#b97a4e', belly: '#f3d3a8' }),
  lion: critter({ c: '#ffc34f', belly: '#fff0c8', extra: (g, hy) => { for (let i = 0; i < 12; i++) ball(g, 0.17, '#e2803a', Math.cos(i * 0.5236) * 0.43, hy + 0.18 + Math.sin(i * 0.5236) * 0.4, -0.06); } }),
  elephant: critter({ c: '#a9c4e8', belly: '#cfe0f5', ear: 'big', earC: '#c3d6f2', extra: (g, hy) => { for (let i = 0; i < 6; i++) ball(g, 0.095 - i * 0.007, '#a9c4e8', 0, hy + 0.06 - i * 0.085, 0.47 + Math.sin(i * 0.6) * 0.1); } }),
  giraffe: critter({ c: '#ffd45e', belly: '#fff2cc', ear: 'cat', neck: 0.55, spots: '#d9893c' }), roo: critter({ c: '#e09a5f', belly: '#ffe3c2', ear: 'long' }), rabbit: critter({ c: '#ffffff', ear: 'long', earC: '#ffc9d8' }),
  camel: critter({ c: '#e8b877', belly: '#f8dcae', ear: 'cat', neck: 0.18, long: true, extra: (g) => ball(g, 0.25, '#d9a15c', 0, 0.78, -0.3) }), llama: critter({ c: '#fff3e2', belly: '#ffffff', ear: 'long', earC: '#ffd9b8', neck: 0.3, extra: (g) => { for (let i = 0; i < 5; i++) ball(g, 0.07, POP[i], -0.24 + i * 0.12, 0.72, 0.22); } }),
  tiger: critter({ c: '#ffa443', belly: '#fff3dd', extra: (g, hy) => { for (const [x, y] of [[0, 0.5], [-0.12, 0.47], [0.12, 0.47], [-0.36, 0.2], [0.36, 0.2]]) ball(g, 0.04, INK, x, hy + y - 0.02, 0.32 - Math.abs(x) * 0.35, 0.8, 2, 1); } }), fox: critter({ c: '#ff8f4a', belly: '#ffffff', ear: 'cat' }), cat: critter({ c: '#fff6ea', earC: '#ffb27a', ear: 'cat', spots: '#ffb27a' }),
  cow: critter({ c: '#ffffff', belly: '#ffd9df', ear: 'cat', earC: '#6b5b66', spots: '#6b5b66' }), koala: critter({ c: '#b7bfd0', belly: '#ffffff', ear: 'big', earC: '#d3d9e6' }), monkey: critter({ c: '#b98358', belly: '#ffe0bd', earC: '#ffd0a5' }),
  toucan: () => penguin('#4b4a66', '#ffffff', '#ffa62e', 1.9), penguin: () => penguin('#5b6b93', '#ffffff', '#ffb03a', 1),
};
function penguin(c, b, beak, k) { const g = new T.Group(); ball(g, 0.46, c, 0, 0.5, 0, 0.95, 1.12, 0.9); ball(g, 0.36, b, 0, 0.44, 0.17, 0.95, 1.12, 0.8); for (const s of [-1, 1]) { const w = ball(g, 0.2, c, s * 0.46, 0.5, 0, 0.42, 1.25, 0.8); w.rotation.z = s * 0.35; ball(g, 0.12, beak, s * 0.17, 0.04, 0.26, 1.1, 0.5, 1.3); ball(g, 0.05, INK, s * 0.15, 0.76, 0.42, 1, 1.3, 0.8); ball(g, 0.06, '#ff9bb0', s * 0.27, 0.64, 0.4, 1, 0.7, 0.6); } ball(g, 0.075, beak, 0, 0.66, 0.5, 1.2, 0.8, 1.4 * k); return g; }

const hamlet = (roofs, wall = '#fff3dc') => (on) => { const g = new T.Group(); [[-0.62, -0.1, 0.42, 0.3, 0.35], [0, -0.42, 0.46, 0.42, -0.1], [0.62, -0.08, 0.4, 0.32, -0.35], [-0.12, 0.38, 0.42, 0.28, 0.12]].forEach(([x, z, w, h, r], i) => { const o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = r; g.add(o); box(o, w, h, w * 1.05, wall, 0, 0, 0); const s = new T.Shape(); s.moveTo(-w * 0.62, 0); s.lineTo(0, w * 0.6); s.lineTo(w * 0.62, 0); add(o, new T.ExtrudeGeometry(s, { depth: w * 1.2, bevelEnabled: false }), roofs[i % roofs.length], 0, h, -w * 0.6); for (const k of [-1, 1]) add(o, new T.BoxGeometry(w * 0.17, h * 0.3, 0.02), glow(on, '#5f9fd0'), k * w * 0.22, h * 0.55, w * 0.54); }); return g; };
/** 穿各地傳統服飾的小人 */
const person = ({ skin = '#ffd9b8', hair = '#4a3440', dress, sash, hat }) => () => {
  const g = new T.Group(); lathe(g, [[0.34, 0], [0.36, 0.06], [0.2, 0.55], [0.12, 0.66]], dress, 0, 0, 0); if (sash) rod(g, 0.24, 0.1, sash, 0, 0.36, 0, 0.215);
  for (const s of [-1, 1]) { beam(g, [s * 0.14, 0.58, 0.04], [s * 0.38, 0.38, 0.12], 0.07, dress); ball(g, 0.07, skin, s * 0.4, 0.35, 0.13); ball(g, 0.042, INK, s * 0.12, 0.93, 0.3, 1, 1.3, 0.7); ball(g, 0.05, '#ff9bb0', s * 0.21, 0.83, 0.26, 1, 0.7, 0.5); }
  ball(g, 0.32, skin, 0, 0.9, 0); ball(g, 0.335, hair, 0, 0.99, -0.07, 1.03, 0.95, 1); hat?.(g); return g;
};
const PEOPLE = {
  kimono: person({ dress: '#ff8fb3', sash: '#ffd23f', hat: (g) => { ball(g, 0.13, '#4a3440', 0, 1.34, -0.05); ball(g, 0.06, '#ff5f7e', 0.2, 1.24, 0.12); } }),
  sombrero: person({ skin: '#eab88a', dress: '#4fbf8b', sash: '#ff5f5f', hat: (g) => { lathe(g, [[0.6, 0.06], [0.45, 0], [0.24, 0.02], [0.2, 0.26], [0.001, 0.34]], '#ffcf5a', 0, 1.1, 0); } }),
  sari: person({ skin: '#c98d62', dress: '#ff8a3c', sash: '#c94fa0', hat: (g) => ball(g, 0.035, '#ff3d5e', 0, 1.04, 0.31) }), savanna: person({ skin: '#8f5d3f', hair: '#3a2a30', dress: '#ff5f4a', sash: '#ffd23f', hat: (g) => { for (let i = 0; i < 8; i++) ball(g, 0.045, POP[i % 7], Math.cos(i * 0.785) * 0.2, 0.64, Math.sin(i * 0.785) * 0.2); } }),
  beret: person({ dress: '#3f7fd0', sash: '#ffffff', hair: '#b97a4e', hat: (g) => { ball(g, 0.3, '#ff4d5e', 0.05, 1.24, -0.02, 1.15, 0.4, 1); } }), ushanka: person({ dress: '#d94f5c', sash: '#ffffff', hair: '#e8b86a', hat: (g) => { ball(g, 0.36, '#b98f6a', 0, 1.14, -0.04, 1, 0.62, 1); for (const s of [-1, 1]) ball(g, 0.12, '#b98f6a', s * 0.31, 0.88, 0, 0.7, 1.4, 1); } }),
  cowboy: person({ dress: '#5f8fd8', sash: '#8a5630', hair: '#8a5630', hat: (g) => { ball(g, 0.5, '#c98a4b', 0, 1.14, 0, 1.1, 0.13, 0.8); ball(g, 0.25, '#c98a4b', 0, 1.24, 0, 1, 0.85, 0.9); } }), poncho: person({ skin: '#d9a070', dress: '#e85f8a', sash: '#5cc4f2', hat: (g) => { cone(g, 0.3, 0.34, '#ffb02e', 0, 1.12, 0); ball(g, 0.07, '#5cc4f2', 0, 1.48, 0); } }),
};
const SETS = {
  travel: {
    mount: alps, pine: [[islePine, (g, x, z, h) => isleBig(g, x, z, h, '#3aa65a', '#2f9450')], 9, 0.55, 0.85], snowpine: [[isleSnow], 8, 0.55, 0.85], wood: [[isleTree(['#4fb94c', '#66c955', '#7dd35c']), isleTree(['#4fb94c', '#66c955']), islePine], 9, 0.5, 0.78], autumn: [[isleTree(['#ffb14d', '#ff8d4c', '#8fcf52'])], 9, 0.5, 0.78],
    jungle: [[islePalm, isleTree(['#2fb560', '#48c768'])], 9, 0.55, 0.85], savanna: [[isleTree(['#c5cf47', '#a9c84a'])], 3, 0.6, 0.8], bush: [[isleTree(['#66c955', '#8bdc6c'])], 3, 0.5, 0.65], rock: pebbles(['#c2c4cf', '#d8d9e2'], false), dune: mounds('#ffdb7a', '#f7c95e'),
    village: hamlet(['#ff6b4a', '#ff8f3f', '#e8553f']), north: hamlet(['#5fa3e8', '#ffffff', '#7bb8f0']), desert: hamlet(['#f0a24a', '#4fc2b5'], '#ffe6b0'), castle: palace('#fff4ea', ['#ff6b4a', '#3f9df0', '#ff6b4a', '#3f9df0', '#ffb02e']),
  },
  candy: {
    mount: sweets, pine: [[cane('#ff4f6d'), cane('#3ec98a')], 5, 0.75, 1], snowpine: [[floss(['#ffffff', '#d5f1ff']), cane('#58bff5')], 5, 0.7, 0.95], wood: [[lolly, lolly, floss(['#ffb8d9', '#bfe6ff'])], 6, 0.72, 0.98], autumn: [[lolly, floss(['#ffc48a', '#ffd9a0'])], 6, 0.72, 0.98],
    jungle: [[floss(['#ff9fce', '#a8f0c8', '#c9b3ff']), lolly], 7, 0.72, 0.98], savanna: [[lolly], 3, 0.7, 0.9], bush: [[macaron], 3, 0.6, 0.75], rock: pebbles(['#ff8fb1', '#8fdcff', '#ffe27a', '#b7f0a5'], false), dune: mounds('#ffe7b8', '#f7cf9a'),
    village: village(['#d99a5f', '#e5aa70'], ['#fff5f8', '#ffb3cf', '#a9e8ff', '#c9f5d8'], '#ff6f9f'), north: village(['#fff0dc'], ['#bfe6ff', '#ffffff'], '#58bff5'), desert: village(['#c98a5a'], ['#ffe08a', '#fff5f8'], '#7a4a35'), castle: cake,
  },
  party: {
    mount: hats, pine: [[balloon(3, ['#4fd18b', '#3fb8ff', '#7fe0b0'])], 4, 0.85, 1.1], snowpine: [[balloon(3, ['#ffffff', '#9fe0ff', '#c9b8ff'])], 4, 0.85, 1.1], wood: [[balloon(3), balloon(1), pinwheel], 5, 0.8, 1.1], autumn: [[balloon(3, ['#ffb02e', '#ff7f6e', '#ffe14d'])], 5, 0.8, 1.1],
    jungle: [[balloon(3, ['#4fd18b', '#ffe14d', '#ff8ad0']), pinwheel], 5, 0.8, 1.1], savanna: [[pinwheel], 3, 0.75, 0.95], bush: [[gift], 3, 0.6, 0.85], rock: pebbles(POP, false), dune: mounds('#ffe59a', '#ffd06e'),
    village: fair(['#ff5f7e', '#ffb02e']), north: fair(['#3fb8ff', '#a07bff']), desert: fair(['#ffb02e', '#4fd18b']), castle: wheel,
  },
};

export async function renderSet(set) {
  const def = SETS[set]; const items = []; const item = (name, w, h, view, make) => items.push({ name, w, h, view, make });
  SHAPES.forEach((_, i) => KINDS.forEach((k) => item(`mt-${k}-${i}`, i > 2 ? 78 : 104, i > 2 ? 72 : 92, i > 2 ? 2.7 : 3.9, def.mount(i, k))));
  for (const k of ['pine', 'snowpine', 'wood', 'autumn', 'jungle', 'savanna', 'bush']) for (let i = 0; i < 3; i++) { const [kinds, n, lo, hi] = def[k]; const small = n < 4; item(`${k}-${i}`, small ? 48 : 66, small ? 42 : 58, small ? 2 : 2.75, () => clump(kinds, Math.max(1, n - 1 + i - (small ? 1 : 0)), small ? 0.6 : 0.85, lo, hi)); }
  for (let i = 0; i < 3; i++) item(`rock-${i}`, 32, 26, 1.45, def.rock);
  item('dune-0', 70, 40, 3.2, def.dune);
  for (const [n, on] of [['', false], ['-lit', true]]) { for (const k of ['village', 'north', 'desert']) item(`${k}${n}`, 66, 60, 2.45, () => def[k](on)); item(`castle${n}`, 86, 88, 2.9, () => def.castle(on)); }
  for (const [k, make] of Object.entries(ANIMALS)) item(`pet-${k}`, 48, 62, ['giraffe', 'llama', 'roo', 'rabbit'].includes(k) ? 1.75 : 1.5, make);
  for (const [k, make] of Object.entries(PEOPLE)) item(`pet-${k}`, 48, 56, 1.55, make);
  for (const [k, make] of Object.entries(LANDMARKS)) item(`lm-${k}`, 92, 104, 2.45, () => { const g = new T.Group(); make(g); return g; });
  for (const [k, make] of Object.entries(TOYS)) item(`toy-${k}`, 60, 66, 2.1, () => { const g = new T.Group(); make(g); return g; });
  const S = 2; const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NoToneMapping;
  const out = [];
  for (const it of items) {
    seed = [...it.name.replace('-lit', '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7) + 1; for (let i = 0; i < 5; i++) rnd();
    const scene = new T.Scene(); const obj = it.make(); obj.traverse((o) => { if (o.isMesh) { o.castShadow = !(o.material.isMeshBasicMaterial); o.receiveShadow = true; } }); scene.add(obj);
    const ground = new T.Mesh(new T.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#5a4a86', opacity: 0.2 })); ground.receiveShadow = true; if (!it.name.startsWith('toy-')) scene.add(ground);
    scene.add(new T.HemisphereLight('#ffffff', '#ffe3ee', 2.35)); const sun = new T.DirectionalLight('#fff4e0', 1.7); sun.position.set(-3, 6.8, 3.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.normalBias = 0.05; sun.shadow.radius = 5; scene.add(sun);
    const vw = it.view; const vh = (vw * it.h) / it.w; const cam = new T.OrthographicCamera(-vw / 2, vw / 2, vh * 0.74, -vh * 0.26, 0.1, 50); cam.position.set(0, 7.2, 11); cam.lookAt(0, 0, 0);
    renderer.setSize(it.w * S, it.h * S, false); renderer.setClearColor(0, 0); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = it.w * S; c.height = it.h * S; c.getContext('2d').drawImage(renderer.domElement, 0, 0); out.push({ name: it.name, w: it.w * S, h: it.h * S, c });
  }
  const W = 1536; let x = 0; let y = 0; let row = 0; const index = {};
  for (const o of [...out].sort((a, b) => b.h - a.h)) { if (x + o.w > W) { x = 0; y += row + 2; row = 0; } index[o.name] = [x, y, o.w, o.h]; x += o.w + 2; row = Math.max(row, o.h); }
  const atlas = document.createElement('canvas'); atlas.width = W; atlas.height = y + row; const g = atlas.getContext('2d'); for (const o of out) g.drawImage(o.c, index[o.name][0], index[o.name][1]);
  return { png: atlas.toDataURL('image/png'), index };
}
window.renderSet = renderSet;
