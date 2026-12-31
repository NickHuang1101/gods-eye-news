// 在瀏覽器裡用 three.js 建立小模型並拍成透明圖。由 scripts/build-sprites.js 執行。
import * as T from 'three';

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + rnd() * (b - a);
const C = (hex) => new T.Color(hex);
const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...extra });

// ---- 雜訊 ----
const h2 = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, s) {
  const xi = Math.floor(x); const yi = Math.floor(y); const f = (t) => t * t * (3 - 2 * t); const u = f(x - xi); const v = f(y - yi);
  const a = h2(xi, yi, s); const b = h2(xi + 1, yi, s); const c = h2(xi, yi + 1, s); const d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const ridge = (x, y, s) => { let sum = 0; let amp = 0.55; let f = 1; for (let i = 0; i < 5; i++) { sum += amp * (1 - Math.abs(2 * noise(x * f, y * f, s + i) - 1)) ** 2; amp *= 0.48; f *= 2.1; } return sum; };

/** 一整塊岩石山群：數個主峰加上稜線雜訊，邊緣自然收到地面 */
function massif(s, peaks, look) {
  const n = 150; const size = 4.4;
  const geo = new T.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
  const p = geo.attributes.position; const H = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const z = p.getZ(i);
    let base = 0;
    for (const [px, pz, r, h] of peaks) { const d = Math.hypot(x - px, (z - pz) * 1.15) / r; base = Math.max(base, h * Math.max(0, 1 - d) ** 1.35); }
    const wob = ridge(x * 1.25 + s, z * 1.25 - s, s);
    H[i] = Math.max(0, base * (0.22 + wob * 1.45) - 0.12);
    p.setY(i, H[i]);
  }
  const flat = geo.toNonIndexed(); const q = flat.attributes.position; const col = new Float32Array(q.count * 3);
  flat.computeVertexNormals(); const N = flat.attributes.normal;
  const keep = [];
  for (let i = 0; i < q.count; i += 3) {
    const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3;
    if (y > 0.012) keep.push(i);
    const x = q.getX(i); const z = q.getZ(i);
    const up = N.getY(i); const speck = h2(x * 9, z * 9, s) * 0.12;
    const line = look.snow + (noise(x * 3, z * 3, s) - 0.5) * 0.5;
    let c;
    if (y > line && up > look.steep) c = C(look.snowColor).lerp(C(look.snowShade), speck * 2);
    else c = C(look.rock).lerp(C(look.rockLight), Math.min(1, y * 0.45 + speck)).lerp(C(look.foot), Math.max(0, 0.75 - y * 3));
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  const pos = new Float32Array(keep.length * 9); const cc = new Float32Array(keep.length * 9);
  keep.forEach((i, j) => { pos.set(q.array.subarray(i * 3, i * 3 + 9), j * 9); cc.set(col.subarray(i * 3, i * 3 + 9), j * 9); });
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('color', new T.BufferAttribute(cc, 3)); out.computeVertexNormals();
  return new T.Mesh(out, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
}

// ---- 樹 ----
const add = (g, geo, m, x, y, z, ry = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
function pine(g, x, z, h, colors) {
  add(g, new T.CylinderGeometry(0.03, 0.045, h * 0.3, 5), mat('#7a5638'), x, h * 0.12, z);
  const c = colors[Math.floor(rnd() * colors.length)];
  for (let i = 0; i < 3; i++) add(g, new T.ConeGeometry(h * (0.3 - i * 0.075), h * 0.42, 7), mat(c), x, h * (0.36 + i * 0.22), z, rnd() * 3);
}
function round(g, x, z, h, colors) {
  add(g, new T.CylinderGeometry(0.03, 0.05, h * 0.45, 5), mat('#7d5a3c'), x, h * 0.2, z);
  const c = colors[Math.floor(rnd() * colors.length)];
  for (let i = 0; i < 3; i++) { const r = h * between(0.2, 0.3); const o = add(g, new T.IcosahedronGeometry(r, 1), mat(c), x + between(-0.1, 0.1) * h, h * between(0.52, 0.74), z + between(-0.1, 0.1) * h, rnd() * 3); o.scale.y = 0.85; }
}
function palm(g, x, z, h, colors) {
  const lean = between(-0.12, 0.12);
  const t = add(g, new T.CylinderGeometry(0.022, 0.04, h * 0.9, 5), mat('#8d6b45'), x + lean * h * 0.4, h * 0.42, z); t.rotation.z = -lean;
  const c = colors[Math.floor(rnd() * colors.length)];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + rnd(); const leaf = new T.ConeGeometry(0.07 * h + 0.02, 0.5 * h, 3); leaf.translate(0, 0.25 * h, 0);
    const o = new T.Mesh(leaf, mat(c)); o.position.set(x + lean * h * 0.8, h * 0.86, z); o.rotation.set(0, a, 0); o.rotateX(1.85); o.scale.z = 0.35; g.add(o);
  }
}
function acacia(g, x, z, h, colors) {
  add(g, new T.CylinderGeometry(0.025, 0.05, h * 0.6, 5), mat('#7a5a3a'), x, h * 0.3, z);
  const o = add(g, new T.IcosahedronGeometry(h * 0.42, 1), mat(colors[Math.floor(rnd() * colors.length)]), x, h * 0.68, z, rnd() * 3); o.scale.y = 0.3;
}
function clump(kinds, count, spread, lo, hi) {
  const g = new T.Group(); const pts = [];
  for (let t = 0; t < 500 && pts.length < count; t++) {
    const a = rnd() * 6.283; const r = Math.sqrt(rnd()) * spread; const x = Math.cos(a) * r * 1.25; const z = Math.sin(a) * r;
    if (pts.every((q) => Math.hypot(q[0] - x, q[1] - z) > 0.24)) pts.push([x, z, 1 - r / spread]);
  }
  for (const [x, z, mid] of pts) { const [make, colors] = kinds[Math.floor(rnd() * kinds.length)]; make(g, x, z, between(lo, hi) * (0.8 + mid * 0.35), colors); }
  return g;
}
function rocks(colors, count) {
  const g = new T.Group();
  for (let i = 0; i < count; i++) { const r = between(0.08, 0.24); const o = add(g, new T.DodecahedronGeometry(r, 0), mat(colors[i % colors.length]), between(-0.6, 0.6), r * 0.4, between(-0.4, 0.4), rnd() * 3); o.scale.y = 0.75; }
  return g;
}
function dunes() {
  const n = 60; const geo = new T.PlaneGeometry(3.4, 2.2, n, n).rotateX(-Math.PI / 2); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); const z = p.getZ(i); const e = Math.max(0, 1 - Math.hypot(x / 1.6, z / 1)); const w = (x * 1.5 + Math.sin(z * 2.4) * 0.5 + 10) % 1; p.setY(i, (w < 0.72 ? w / 0.72 : (1 - w) / 0.28) * 0.34 * Math.min(1, e * 2.2) - 0.03); }
  const ng = geo.toNonIndexed(); const q = ng.attributes.position; const keep = [];
  for (let i = 0; i < q.count; i += 3) if (q.getY(i) + q.getY(i + 1) + q.getY(i + 2) > 0.02) for (let k = 0; k < 9; k++) keep.push(q.array[i * 3 + k]);
  const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(new Float32Array(keep), 3)); out.computeVertexNormals();
  return new T.Mesh(out, mat('#f0cf8c', { flatShading: false }));
}

// ---- 城鎮 ----
const glow = (c = '#ffd36b') => new T.MeshBasicMaterial({ color: c });
function house(g, x, z, w, d, h, ry, wall, roof, win) {
  const o = new T.Group(); o.position.set(x, 0, z); o.rotation.y = ry; g.add(o);
  add(o, new T.BoxGeometry(w, h, d), mat(wall), 0, h / 2, 0);
  const s = new T.Shape(); s.moveTo(-w / 2 - 0.04, 0); s.lineTo(0, w * 0.62); s.lineTo(w / 2 + 0.04, 0); s.closePath();
  const r = new T.ExtrudeGeometry(s, { depth: d + 0.08, bevelEnabled: false }); add(o, r, mat(roof), 0, h, -d / 2 - 0.04);
  if (win) for (const sx of [-1, 1]) add(o, new T.BoxGeometry(w * 0.17, h * 0.3, 0.02), win, sx * w * 0.22, h * 0.5, d / 2 + 0.005);
}
function tower(g, x, z, r, h, wall, roof, win) {
  add(g, new T.CylinderGeometry(r, r * 1.08, h, 10), mat(wall), x, h / 2, z);
  add(g, new T.ConeGeometry(r * 1.4, h * 0.55, 10), mat(roof), x, h * 1.27, z);
  if (win) add(g, new T.BoxGeometry(0.06, 0.1, 0.02), win, x, h * 0.7, z + r);
}
function village(walls, roofs, win) {
  const g = new T.Group();
  for (const [x, z, w, d, h, r] of [[-0.55, -0.2, 0.36, 0.46, 0.3, 0.5], [0, -0.42, 0.34, 0.42, 0.34, -0.4], [0.55, -0.12, 0.36, 0.44, 0.3, -0.7], [-0.32, 0.32, 0.34, 0.4, 0.27, 0.15], [0.3, 0.36, 0.38, 0.42, 0.3, -0.15]]) house(g, x, z, w, d, h, r, walls, roofs[Math.floor(rnd() * roofs.length)], win);
  tower(g, 0.02, 0, 0.13, 0.72, walls, roofs[0], win);
  return g;
}
function castle(wall, roof, win) {
  const g = new T.Group(); const R = 0.95;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.39; const b = a + 6.283 / 8; const mx = (Math.cos(a) + Math.cos(b)) * R / 2; const mz = (Math.sin(a) + Math.sin(b)) * R / 2;
    const len = 2 * R * Math.sin(Math.PI / 8); add(g, new T.BoxGeometry(len, 0.3, 0.1), mat(wall), mx, 0.15, mz, -(a + b) / 2 + Math.PI / 2);
    tower(g, Math.cos(a) * R, Math.sin(a) * R, 0.13, 0.46, wall, roof, null);
  }
  add(g, new T.BoxGeometry(0.62, 0.62, 0.5), mat(wall), 0, 0.31, -0.1);
  tower(g, -0.32, -0.1, 0.15, 0.95, wall, roof, win); tower(g, 0.32, -0.1, 0.15, 0.95, wall, roof, win); tower(g, 0, -0.18, 0.2, 1.28, wall, roof, win);
  for (const [x, z, r] of [[-0.45, 0.42, 0.2], [0.42, 0.45, -0.3], [0, 0.52, 0]]) house(g, x, z, 0.26, 0.3, 0.2, r, '#f1e2c4', '#c4694a', win);
  return g;
}
function desertTown(win) {
  const g = new T.Group();
  for (const [x, z, w, h] of [[-0.55, -0.1, 0.42, 0.34], [0, -0.4, 0.46, 0.46], [0.55, -0.05, 0.4, 0.32], [-0.25, 0.35, 0.36, 0.26], [0.3, 0.38, 0.4, 0.3]]) {
    add(g, new T.BoxGeometry(w, h, w * 0.9), mat('#efd6a6'), x, h / 2, z, x * 0.3);
    if (win) add(g, new T.BoxGeometry(0.07, 0.1, 0.02), win, x, h * 0.55, z + w * 0.46, x * 0.3);
  }
  add(g, new T.SphereGeometry(0.2, 14, 8, 0, 6.3, 0, 1.57), mat('#5fb3b0', { flatShading: false }), 0, 0.46, -0.4);
  tower(g, 0.33, -0.28, 0.07, 0.85, '#f3dfb6', '#5fb3b0', win);
  return g;
}

const ROCK = { rock: '#666577', rockLight: '#a7a2a8', foot: '#8c9070', snowColor: '#ffffff', snowShade: '#cfe0f5', snow: 0.72, steep: 0.36 };
const LOOKS = {
  peak: ROCK,
  bare: { ...ROCK, rock: '#77706a', rockLight: '#b0a391', foot: '#8f9a68', snow: 9 },
  green: { ...ROCK, rock: '#6c8a58', rockLight: '#a9bd84', foot: '#86ab5c', snow: 9 },
  ice: { ...ROCK, rock: '#7486a8', rockLight: '#b8c8e2', foot: '#dfe9f4', snow: 0.28, steep: 0.5 },
  mesa: { ...ROCK, rock: '#a8683f', rockLight: '#dca066', foot: '#dcb476', snow: 9 },
};
const SHAPES = [
  [[-0.6, 0.1, 1.2, 1.7], [0.45, -0.25, 1.35, 2.3], [1.15, 0.35, 0.8, 1.1]],
  [[0, 0, 1.4, 2.4], [-1, 0.3, 0.8, 1.1]],
  [[-1.1, 0, 0.95, 1.4], [-0.1, -0.3, 1.2, 1.9], [0.95, 0.05, 1.1, 1.75], [0.2, 0.6, 0.8, 0.95]],
  [[0, 0, 1.05, 1.5]],
  [[-0.5, 0, 0.95, 1.25], [0.55, 0.2, 0.85, 1.05]],
];
const P = ['#3f8a5a', '#4b9a62', '#357a55']; const B = ['#6fb24c', '#82c05a', '#5da04a']; const A = ['#d8843c', '#e0a044', '#c4603a', '#8fb04e'];
const J = ['#2f9150', '#3da85a', '#279050']; const SN = ['#9fc4c8', '#dcebf2', '#79aeb0'];

const items = [];
const item = (name, w, h, view, make) => items.push({ name, w, h, view, make });
SHAPES.forEach((pk, i) => { for (const k of Object.keys(LOOKS)) item(`mt-${k}-${i}`, i > 2 ? 72 : 104, i > 2 ? 62 : 88, i > 2 ? 2.5 : 3.9, () => massif(i * 7.3 + 2, pk, LOOKS[k])); });
for (let i = 0; i < 3; i++) {
  item(`pine-${i}`, 56, 46, 2.8, () => clump([[pine, P]], 13 + i * 3, 0.95, 0.5, 0.72));
  item(`snowpine-${i}`, 56, 46, 2.8, () => clump([[pine, SN]], 12 + i * 2, 0.95, 0.5, 0.72));
  item(`wood-${i}`, 56, 46, 2.8, () => clump([[round, B], [round, B], [pine, P]], 12 + i * 2, 0.95, 0.5, 0.7));
  item(`autumn-${i}`, 56, 46, 2.8, () => clump([[round, A], [round, A], [pine, P]], 12 + i * 2, 0.95, 0.5, 0.7));
  item(`jungle-${i}`, 60, 50, 2.95, () => clump([[palm, J], [round, J], [round, J]], 15 + i * 2, 1, 0.55, 0.8));
  item(`savanna-${i}`, 44, 36, 2, () => clump([[acacia, ['#a9b552', '#93a848', '#bcbf62']]], 3 + i, 0.7, 0.5, 0.75));
  item(`bush-${i}`, 34, 28, 1.6, () => clump([[round, B]], 2 + i, 0.45, 0.42, 0.55));
  item(`rock-${i}`, 30, 22, 1.5, () => rocks(['#9a97a0', '#b5b0b0', '#86848f'], 3 + i));
}
item('dune-0', 70, 38, 3.3, dunes);
for (const [n, win] of [['', mat('#5b5148')], ['-lit', glow()]]) {
  item(`village${n}`, 58, 50, 2.25, () => village('#f6e7c8', ['#cf5b41', '#d97a4a', '#b94a3c'], win));
  item(`north${n}`, 58, 50, 2.25, () => village('#e9e2d8', ['#5f86b3', '#7599c0', '#eef4fa'], win));
  item(`desert${n}`, 58, 50, 2.25, () => desertTown(win));
  item(`castle${n}`, 76, 68, 2.9, () => castle('#d9d4cc', '#4f7fb8', win));
}

export async function renderAll() {
  const S = 2; const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NoToneMapping;
  const out = [];
  for (const it of items) {
    seed = [...it.name.replace('-lit', '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7) + 1; for (let i = 0; i < 5; i++) rnd();
    const scene = new T.Scene(); const obj = it.make();
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(obj);
    const ground = new T.Mesh(new T.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#1d3440', opacity: 0.3 })); ground.receiveShadow = true; scene.add(ground);
    scene.add(new T.HemisphereLight('#f3f8ff', '#a9a58c', 1.9));
    const sun = new T.DirectionalLight('#fff1d6', 3); sun.position.set(-3.4, 6.6, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.normalBias = 0.03; scene.add(sun);
    const vw = it.view; const vh = (vw * it.h) / it.w; const cam = new T.OrthographicCamera(-vw / 2, vw / 2, vh / 2, -vh / 2, 0.1, 50);
    cam.position.set(0, 9, 9.4); cam.lookAt(0, 0, 0); // 約 44 度俯視，和地圖的傾斜角相近
    cam.top = vh * 0.72; cam.bottom = -vh * 0.28; cam.updateProjectionMatrix();
    renderer.setSize(it.w * S, it.h * S, false); renderer.setClearColor(0, 0); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = it.w * S; c.height = it.h * S; c.getContext('2d').drawImage(renderer.domElement, 0, 0); out.push({ name: it.name, w: it.w * S, h: it.h * S, c });
  }
  // 排成一張圖集
  const W = 1536; let x = 0; let y = 0; let row = 0; const index = {};
  for (const o of [...out].sort((a, b) => b.h - a.h)) { if (x + o.w > W) { x = 0; y += row + 2; row = 0; } index[o.name] = [x, y, o.w, o.h]; x += o.w + 2; row = Math.max(row, o.h); }
  const atlas = document.createElement('canvas'); atlas.width = W; atlas.height = y + row; const g = atlas.getContext('2d');
  for (const o of out) g.drawImage(o.c, index[o.name][0], index[o.name][1]);
  return { png: atlas.toDataURL('image/png'), index };
}
window.renderAll = renderAll;
