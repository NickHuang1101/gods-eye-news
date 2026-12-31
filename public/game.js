// 2.5D 遊戲風格：把目前視野的真實高度、水域、地表顏色取樣後，畫成連續的手繪地表加立體模型、剪紙、黏土或六角格。
// 顏色只記代號（k），日夜切換只換色票，不必重算地形。
import { blur2, contours } from '/contour.js';
import { paint } from '/ground.js';
import { altitude } from '/sun.js';

const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const LAND = 'https://tiles.openfreemap.org/natural_earth/ne2sr';
const MAX_ZOOM = 11.5; // 再放大就是街道與立體建築
const KINDS = ['grass', 'dry', 'desert', 'tundra', 'forest', 'jungle', 'snow'];
const painted = (shape) => shape === 'realm' || shape === 'chart';
const EMPTY = { type: 'FeatureCollection', features: [] };

const mod = (a, n) => ((a % n) + n) % n;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const toY = (lat) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
const toLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

// ---- 圖磚取樣 ----
const tiles = new Map();
function pixels(url) {
  if (!tiles.has(url)) {
    if (tiles.size > 240) tiles.delete(tiles.keys().next().value);
    tiles.set(url, (async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`圖磚回應 ${res.status}`);
      const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const g = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height);
    })().catch(() => { tiles.delete(url); return null; }));
  }
  return tiles.get(url);
}
/** 取得範圍內的圖磚，回傳以世界座標（0 到 1）取色的函式。 */
async function sampler(base, z, x0, x1, y0, y1) {
  const n = 2 ** z;
  const got = new Map();
  const jobs = [];
  for (let ty = Math.max(0, Math.floor(y0 * n)); ty <= Math.min(n - 1, Math.floor(y1 * n)); ty++) {
    for (let tx = Math.floor(x0 * n); tx <= Math.floor(x1 * n); tx++) {
      const wx = mod(tx, n);
      const id = ty * n + wx;
      if (got.has(id)) continue;
      got.set(id, null);
      jobs.push(pixels(`${base}/${z}/${wx}/${ty}.png`).then((d) => got.set(id, d)));
    }
  }
  await Promise.all(jobs);
  return (x, y) => {
    const fx = mod(x, 1) * n; const fy = Math.min(Math.max(y, 0), 0.999999) * n;
    const d = got.get(Math.floor(fy) * n + Math.floor(fx));
    if (!d) return null;
    const i = (Math.floor((fy % 1) * d.height) * d.width + Math.floor((fx % 1) * d.width)) * 4;
    return [d.data[i], d.data[i + 1], d.data[i + 2]];
  };
}
const metres = (c) => (c ? Math.max(0, c[0] * 256 + c[1] + c[2] / 256 - 32768) : 0);

/** Natural Earth 地表顏色 → 地貌。低緯度海岸混到海水的藍色，不能當成冰雪。 */
function biome(c, y, elev) {
  if (!c) return 'grass';
  const [r, g, b] = c;
  const cold = Math.abs(toLat(y)) > 50 || elev > 3200;
  if (b - r > 6) return cold ? 'snow' : 'forest';
  if (g - r > 25 && r < 172) return 'jungle';
  if (g - r > 12) return 'forest';
  if (r - b > 25 && g - r < -7) return 'desert';
  if (r - b < 14) return cold ? 'tundra' : 'forest';
  return g >= r ? 'grass' : 'dry';
}

// ---- 視野與格線 ----
function frame(map, shape) {
  const z = Math.max(1, Math.floor(map.getZoom() * 2) / 2);
  const b = map.getBounds();
  let x0 = (b.getWest() + 180) / 360; let x1 = (b.getEast() + 180) / 360;
  let y0 = toY(Math.min(84, b.getNorth())); let y1 = toY(Math.max(-84, b.getSouth()));
  const px = (x1 - x0) * 0.12; const py = (y1 - y0) * 0.12;
  const turns = Math.floor((x0 + x1) / 2); x0 -= px + turns; x1 += px - turns; // 畫布中心必須落在同一個世界裡
  y0 = Math.max(0.03, y0 - py); y1 = Math.min(0.97, y1 + py);
  if (x1 - x0 >= 1) { x0 = 0; x1 = 1; }
  // 看全世界時格子要夠細，台灣海峽、對馬海峽才分得開；陸地多的近景則用大格子
  const world = z < 4.5;
  const cellPx = !world ? 12 : shape === 'hex' ? 6 : 9;
  const maxCells = shape === 'hex' ? (world ? 45000 : 13000) : painted(shape) ? (world ? 19000 : 9500) : world ? 22000 : 13000;
  let N = (512 * 2 ** z) / cellPx;
  const cells = (x1 - x0) * (y1 - y0) * N * N;
  if (cells > maxCells) N *= Math.sqrt(maxCells / cells);
  // 格子大小取固定級距，平移時地形才不會跳動
  N = Math.max(48, Math.round(2 ** (Math.floor(Math.log2(N) * 4) / 4)));
  return { z, N, x0, x1, y0, y1, lat: map.getCenter().lat };
}

async function survey(map, f, sub) {
  const { N } = f;
  const c0 = Math.floor(f.x0 * N); const c1 = Math.ceil(f.x1 * N);
  const r0 = Math.floor(f.y0 * N); const r1 = Math.ceil(f.y1 * N);
  const w = (c1 - c0) * sub; const h = (r1 - r0) * sub;
  const at = (i, r) => [(c0 + (i + 0.5) / sub) / N, (r0 + (r + 0.5) / sub) / N];

  const zt = Math.min(12, Math.max(1, Math.round(Math.log2((N * sub) / 256)) + 1));
  const [dem, land] = await Promise.all([
    sampler(DEM, zt, f.x0, f.x1, f.y0, f.y1),
    sampler(LAND, Math.min(5, Math.max(0, Math.round(Math.log2(N / 256)))), f.x0, f.x1, f.y0, f.y1),
  ]);

  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000';
  const seen = new Set();
  for (const feat of map.querySourceFeatures('openmaptiles', { sourceLayer: 'water' })) {
    const polys = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.type === 'MultiPolygon' ? feat.geometry.coordinates : [];
    for (const poly of polys) {
      const id = `${poly[0].length}|${poly[0][0]}|${poly[0][1]}`;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const shift of [-1, 0, 1]) {
        g.beginPath();
        for (const ring of poly) {
          ring.forEach(([lon, lat], i) => {
            const X = (((lon + 180) / 360 + shift) * N - c0) * sub; const Y = (toY(lat) * N - r0) * sub;
            if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
          });
          g.closePath();
        }
        g.fill('evenodd');
      }
    }
  }
  const img = g.getImageData(0, 0, w, h).data;
  const dry = new Float32Array(w * h); const elev = new Float32Array(w * h); const kind = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) {
    for (let i = 0; i < w; i++) {
      const [x, y] = at(i, r); const n = r * w + i;
      dry[n] = img[n * 4] / 255;
      elev[n] = metres(dem(x, y));
      if (!(i % 2) || !kind[n - 1]) kind[n] = KINDS.indexOf(biome(land(x, y), y, elev[n])); else kind[n] = kind[n - 1];
    }
  }
  return { ...f, c0, r0, w, h, sub, dry, elev, kind };
}

/** 格子座標處的平均高度、起伏、陸地比例與最常見的地貌 */
function probe(s, u, v, rad = 0.5) {
  const i0 = Math.max(0, Math.floor((u - rad - s.c0) * s.sub)); const i1 = Math.min(s.w - 1, Math.ceil((u + rad - s.c0) * s.sub) - 1);
  const j0 = Math.max(0, Math.floor((v - rad - s.r0) * s.sub)); const j1 = Math.min(s.h - 1, Math.ceil((v + rad - s.r0) * s.sub) - 1);
  let n = 0; let land = 0; let sum = 0; let lo = Infinity; let hi = 0; const votes = {};
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * s.w + i;
      n++; land += s.dry[k]; sum += s.elev[k]; lo = Math.min(lo, s.elev[k]); hi = Math.max(hi, s.elev[k]);
      votes[s.kind[k]] = (votes[s.kind[k]] ?? 0) + 1;
    }
  }
  if (!n) return null;
  return { land: land / n, elev: sum / n, rough: hi - lo, kind: KINDS[Object.keys(votes).reduce((a, b) => (votes[b] > votes[a] ? b : a))] };
}

// ---- 造型 ----
function builder(s) {
  const out = [];
  const unit = (40075016.7 / s.N) * Math.cos((s.lat * Math.PI) / 180);
  const ll = (u, v) => [Math.round(((u / s.N) * 360 - 180) * 1e5) / 1e5, Math.round(toLat(v / s.N) * 1e5) / 1e5];
  const push = (k, coordinates, b, h, type = 'Polygon') => out.push({ type: 'Feature', properties: { k, b: Math.round(b * unit), h: Math.round(h * unit) }, geometry: { type, coordinates } });
  const ring = (u, v, rad, n, turn = 0) => {
    const pts = Array.from({ length: n }, (_, i) => { const a = turn - (i / n) * 2 * Math.PI; return ll(u + rad * Math.cos(a), v + rad * Math.sin(a)); });
    pts.push(pts[0]);
    return [pts];
  };
  const prism = (k, u, v, rad, n, b, h, turn) => push(k, ring(u, v, rad, n, turn), b, h);
  return { out, push, prism, ll };
}

const Q = Math.PI / 4;
const step = (z) => Math.max(25, 420 / 2 ** ((z - 2) * 0.55));
const levelOf = (e, z) => (e < step(z) * 0.3 ? 0 : Math.min(9, Math.round(1.7 * Math.sqrt(e / step(z)))));

/** 在 (u, v) 高度 top 的地面上放一件景物；shape 是邊數，決定方塊、六角或圓潤的樣子。 */
function decorate(b, s, u, v, top, p, sides, turn, size = 1) {
  const r = hash(Math.round(u * 8), Math.round(v * 8));
  const T = 1100 / 2 ** ((s.z - 2) * 0.25);
  if (p.rough > T && r < 0.48) {
    const tall = (0.55 + Math.min(1.1, p.rough / (T * 2.7))) * size;
    const tiers = sides === 4 ? 4 : 5;
    const snowy = p.elev > 2600 || p.kind === 'snow' || p.kind === 'tundra';
    for (let i = 0; i < tiers; i++) {
      const cap = i >= tiers - 2 && (snowy || p.elev + p.rough > 3000);
      b.prism(cap ? 'cap' : i % 2 ? 'peak2' : 'peak', u, v, 0.52 * size * (1 - (i / tiers) * 0.86), sides, top + (tall * i) / tiers, top + (tall * (i + 1)) / tiers, turn);
    }
    return;
  }
  const chance = { jungle: 0.8, forest: 0.62, grass: 0.13, dry: 0.08, tundra: 0.12, desert: 0.1 }[p.kind] ?? 0;
  if (r > chance) return;
  const du = u + (hash(u, v + 9) - 0.5) * 0.35; const dv = v + (hash(u + 5, v) - 0.5) * 0.35;
  const k = (0.8 + hash(u, v) * 0.5) * size;
  if (p.kind === 'desert') { b.prism('cactus', du, dv, 0.1 * k, sides, top, top + 0.42 * k, turn); return; }
  b.prism('trunk', du, dv, 0.08 * k, sides, top, top + 0.2 * k, turn);
  const leaf = p.kind === 'jungle' ? 'leaf2' : 'leaf';
  if (sides === 4) b.prism(leaf, du, dv, 0.36 * k, 4, top + 0.2 * k, top + 0.68 * k, turn);
  else if (p.kind === 'jungle' || p.kind === 'grass') { // 圓樹
    b.prism(leaf, du, dv, 0.26 * k, sides, top + 0.18 * k, top + 0.42 * k, turn);
    b.prism(leaf, du, dv, 0.19 * k, sides, top + 0.42 * k, top + 0.58 * k, turn);
  } else if (sides === 6) [0.3, 0.17].forEach((w, i) => b.prism(leaf, du, dv, w * k, 6, top + (0.16 + i * 0.27) * k, top + (0.43 + i * 0.27) * k, turn));
  else [0.3, 0.21, 0.11].forEach((w, i) => b.prism(leaf, du, dv, w * k, sides, top + (0.16 + i * 0.2) * k, top + (0.36 + i * 0.2) * k, turn)); // 針葉樹
}

function house(b, u, v, top, big, size = 1) {
  const k = (big ? 1.25 : 0.9) * size;
  b.prism('wall', u, v, 0.36 * k, 4, top, top + 0.34 * k, Q);
  [0.42, 0.29, 0.15].forEach((w, i) => b.prism('roof', u, v, w * k, 4, top + (0.34 + i * 0.12) * k, top + (0.46 + i * 0.12) * k, Q));
  if (big) { b.prism('wall', u + 0.42 * size, v + 0.1, 0.16 * size, 4, top, top + 0.75 * size, Q); b.prism('roof', u + 0.42 * size, v + 0.1, 0.2 * size, 4, top + 0.75 * size, top + 0.92 * size, Q); }
}

function towns(map, s) {
  const spots = new Map();
  for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'place' })) {
    const p = f.properties;
    if (p.class !== 'city' && !(p.class === 'town' && s.z >= 7)) continue;
    const [lon, lat] = f.geometry.coordinates;
    const u = ((lon + 180) / 360) * s.N; const v = toY(lat) * s.N;
    const key = `${Math.floor(u)},${Math.floor(v)}`;
    const rank = p.rank ?? 20;
    if (!spots.has(key) || spots.get(key).rank > rank) spots.set(key, { u, v, rank, capital: p.capital === 2 });
  }
  return [...spots.values()].sort((a, b) => a.rank - b.rank).slice(0, 140);
}

function tiled(map, s) {
  const b = builder(s); const flat = [];
  const shore = builder(s);
  const dv = Math.sqrt(3) / 2;
  const cols = s.w / s.sub; const rows = Math.floor(s.h / s.sub / dv);
  const j0 = Math.ceil(s.r0 / dv);
  const homes = new Map();
  const cellOf = (u, v) => { const j = Math.round(v / dv - 0.5); return `${Math.floor(u - (mod(j, 2) ? 0.5 : 0))},${j}`; };
  for (const t of towns(map, s)) { const id = cellOf(t.u, t.v); if (!homes.has(id)) homes.set(id, t); }
  const rad = 0.545; const sides = 6; const turn = Math.PI / 6; const lip = 0.12;
  const world = s.z < 4.5;
  const cells = new Map();
  for (let j = j0; j < j0 + rows; j++) {
    for (let c = s.c0; c < s.c0 + cols; c++) {
      const u = c + 0.5 + (mod(j, 2) ? 0.5 : 0); const v = (j + 0.5) * dv;
      const p = probe(s, u, v);
      if (!p) continue;
      if (p.land < (world ? 0.42 : 0.3)) {
        if (probe(s, u, v, 1.6).land > 0.08) shore.prism('shallow', u, v, rad, sides, 0, 0, turn);
        else if (hash(c, j) > 0.55) shore.prism('sea2', u, v, rad, sides, 0, 0, turn);
        continue;
      }
      const lvl = levelOf(p.elev, s.z);
      cells.set(`${c},${j}`, { c, j, u, v, p, lvl, top: 0.22 + lvl * 0.2 });
    }
  }
  for (const { c, j, u, v, p, lvl, top } of cells.values()) {
    const high = lvl >= 6 && p.kind !== 'snow' ? 'rock' : p.kind;
    const key = high + (hash(c, j) > 0.5 ? '2' : '');
    const o = mod(j, 2);
    const next = [[-1, 0], [1, 0], [o - 1, -1], [o, -1], [o - 1, 1], [o, 1]];
    // 四周都一樣高時底座看不到，省下來
    if (next.some(([x, y]) => (cells.get(`${c + x},${j + y}`)?.top ?? 0) < top - 0.01)) b.prism('base', u, v, rad, sides, 0, top - lip, turn);
    b.prism(key, u, v, rad, sides, top - lip, top, turn);
    const town = homes.get(cellOf(u, v));
    if (town) house(b, u, v, top, town.capital || town.rank <= 2, world ? 1.7 : 1);
    else if (!world || p.rough > 900 || hash(j, c) > 0.4) decorate(b, s, u, v, top, p, sides, turn, world ? 1.3 : 0.92);
  }
  flat.push(...shore.out);
  return { solid: b.out, flat };
}

const HILLS = [1.2, 2, 2.9, 3.8, 4.8, 5.8];

/** 沒有格子的風格：paper 是層層疊起的剪紙，clay 是貼在立體地形上的顏色。 */
function soft(map, s, shape) {
  const b = builder(s); const shore = builder(s); const { w, h } = s;
  const smooth = (data, r) => blur2({ data: Float64Array.from(data), width: w, height: h }, r).data;
  const draw = (to, key, field, t, base = 0, top = 0) => {
    const [c] = contours().size([w, h]).thresholds([t])(field);
    if (!c.coordinates.length) return;
    to.push(key, c.coordinates.map((poly) => poly.map((r) => r.map(([x, y]) => to.ll(s.c0 + x / s.sub, s.r0 + y / s.sub)))), base, top, 'MultiPolygon');
  };
  const wide = s.z < 4.5; // 看全世界時放寬海岸，台灣、日本這類島嶼才不會被抹平
  const land = smooth(s.dry, wide ? 0.5 : 1.4);
  const edge = wide ? 0.34 : 0.45;
  draw(shore, 'sea2', smooth(s.dry, 9), 0.05);
  draw(shore, 'shallow', smooth(s.dry, 4), 0.08);

  const solid = shape !== 'clay';
  const put = (key, field, t, base, top) => draw(solid ? b : shore, key, field, t, base, top);
  put('grass', land, edge, 0, 0.3);
  const lv = smooth(s.elev.map((e, i) => (s.dry[i] > 0.4 ? 1.7 * Math.sqrt(e / step(s.z)) : 0)), shape === 'paper' ? 3.2 : 2.6);
  const on = lv.map((x, i) => (land[i] > edge + 0.05 ? x : 0));
  for (const k of ['dry', 'desert', 'tundra', 'forest', 'jungle', 'snow']) {
    const m = smooth(Float32Array.from(s.kind, (x) => (x === KINDS.indexOf(k) ? 1 : 0)), 3.4);
    // 高處改用山地顏色，低處才看地表
    put(k, m.map((x, i) => Math.min(x, land[i] - edge + 0.5, 0.5 + (HILLS[1] - lv[i]))), 0.5, 0.2, 0.33);
  }
  HILLS.forEach((t, i) => { if (shape === 'clay' || i % 2 === 0) put(`hill${i}`, on, t, 0.3 + (i / 2) * 0.42, 0.72 + (i / 2) * 0.42); });

  return { solid: b.out, flat: shore.out, art: shape === 'clay' ? models(map, s, land, edge) : [] };
}

/** 依真實地形與氣候擺放立體模型：起伏大的地方是山群，其餘依氣候帶種樹，城市蓋城鎮。 */
function models(map, s, land, edge) {
  const art = []; const spots = []; const cell = (512 * 2 ** s.z) / s.N; // 一格等於螢幕上幾個像素
  const zoom = s.z < 3 ? 0.62 : s.z < 4.5 ? 0.74 : 0.92; const month = new Date().getMonth();
  const { ll } = builder(s);
  const free = (u, v, gap) => spots.every((o) => Math.hypot(o.u - u, (o.v - v) * 1.3) * cell > (gap + o.gap) / 2);
  const place = (u, v, gap, icon, size) => { spots.push({ u, v, gap }); const at = ll(u, v); art.push({ type: 'Feature', properties: { icon, size: Math.round(size * 100) / 100, dark: altitude(at[0], at[1]) < -4 ? 1 : 0 }, geometry: { type: 'Point', coordinates: at } }); };
  const homes = towns(map, s).slice(0, s.z < 3 ? 34 : 60);
  for (const t of homes) {
    const big = t.capital || t.rank <= 2; const k = probe(s, t.u, t.v, 1.5)?.kind;
    const gap = (big ? 62 : 48) * zoom;
    if (free(t.u, t.v, gap)) place(t.u, t.v, gap, big ? 'castle' : k === 'desert' ? 'desert' : k === 'snow' || k === 'tundra' ? 'north' : 'village', zoom * (big ? 0.66 : 0.72));
  }
  const cells = [];
  for (let r = s.r0; r < s.r0 + s.h / s.sub; r++) {
    for (let c = s.c0; c < s.c0 + s.w / s.sub; c++) {
      const u = c + 0.5 + (hash(c, r) - 0.5) * 0.8; const v = r + 0.5 + (hash(r, c) - 0.5) * 0.8;
      const i = Math.min(s.h - 1, Math.max(0, Math.floor((v - s.r0) * s.sub))) * s.w + Math.min(s.w - 1, Math.max(0, Math.floor((u - s.c0) * s.sub)));
      if (!(land[i] > edge + 0.2)) continue;
      const p = probe(s, u, v, 1);
      if (p && p.land > 0.8) cells.push({ u, v, p, r: hash(c * 3, r * 7), lat: toLat(v / s.N) });
    }
  }
  const T = 1300 / 2 ** (Math.max(0, s.z - 4) * 0.35);
  for (const { u, v, p, r } of cells.filter((x) => x.p.rough > T).sort((x, y) => y.p.rough - x.p.rough)) {
    const big = p.rough > T * 1.7; const size = zoom * (big ? 0.72 + Math.min(0.3, (p.rough / T - 1.7) * 0.14) : 0.85);
    const gap = (big ? 66 : 50) * size;
    const look = p.kind === 'snow' || p.kind === 'tundra' ? 'ice' : p.elev + p.rough / 2 > 2700 ? 'peak' : p.kind === 'desert' ? 'mesa' : ['forest', 'jungle', 'grass'].includes(p.kind) && p.elev < 1500 ? 'green' : 'bare';
    if (free(u, v, gap)) place(u, v, gap, `mt-${look}-${big ? Math.floor(r * 3) : 3 + Math.floor(r * 2)}`, size);
  }
  for (const { u, v, p, r, lat } of cells.sort((x, y) => x.r - y.r)) {
    const f = hash(u * 5, v * 3); const far = Math.abs(lat); const m = lat > 0 ? month : (month + 6) % 12; // 南北半球季節相反
    const winter = m === 11 || m < 2; const autumn = m >= 8 && m <= 10;
    let icon; let gap = 40; let size = 0.86;
    if (p.kind === 'forest') icon = far > 50 ? (winter && f < 0.75 ? 'snowpine' : 'pine') : far > 30 ? (autumn && f < 0.7 ? 'autumn' : winter && f < 0.6 ? 'pine' : 'wood') : 'wood';
    else if (p.kind === 'jungle') { icon = 'jungle'; gap = 36; }
    else if (p.kind === 'grass') { icon = f < 0.5 ? 'bush' : 'wood'; gap = 62; }
    else if (p.kind === 'dry') { icon = far < 32 ? 'savanna' : f < 0.6 ? 'bush' : 'rock'; gap = 58; }
    else if (p.kind === 'desert') { icon = f < 0.6 ? 'dune' : 'rock'; gap = 78; } else if (p.kind === 'tundra') { icon = f < 0.6 ? 'snowpine' : 'rock'; gap = 64; } else { icon = 'rock'; gap = 110; }
    if (free(u, v, gap * zoom)) place(u, v, gap * zoom, icon === 'dune' ? 'dune-0' : `${icon}-${Math.floor(r * 2.99)}`, zoom * size * (0.85 + f * 0.3));
  }
  return art;
}

/** 相鄰城鎮之間拉一條小路，不跨海。座標是地表畫布上的像素。 */
function paths(map, s) {
  const at = towns(map, s).slice(0, 90).map((t) => [(t.u - s.c0) * s.sub, (t.v - s.r0) * s.sub]);
  const out = []; const done = new Set();
  at.forEach((a, i) => {
    const near = at.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j]).filter(([d, j]) => j !== i && d > 14 && d < 190).sort((x, y) => x[0] - y[0]).slice(0, 2);
    for (const [d, j] of near) {
      const id = [i, j].sort().join(); if (done.has(id)) continue; done.add(id);
      const b = at[j]; const n = Math.ceil(d / 7); const nx = (b[1] - a[1]) / d; const ny = (a[0] - b[0]) / d; const p = hash(i, j) * 6;
      const line = Array.from({ length: n + 1 }, (_, k) => { const t = k / n; const bend = Math.sin(t * Math.PI) * (Math.sin(t * 7 + p) * 0.07 + 0.08) * d; return [a[0] + (b[0] - a[0]) * t + nx * bend, a[1] + (b[1] - a[1]) * t + ny * bend]; });
      if (line.every(([x, y]) => s.dry[Math.min(s.h - 1, Math.max(0, Math.round(y))) * s.w + Math.min(s.w - 1, Math.max(0, Math.round(x)))] > 0.5)) out.push(line);
    }
  });
  return out;
}

// ---- 圖層 ----
let shape = null;
let built = null;
let job = 0;
let look = null;
const board = document.createElement('canvas');
board.width = board.height = 4;
export const GAME_LAYERS = ['ground', 'game-flat', 'game-solid', 'game-art'];

/** 讀進模型圖集，並替每個模型準備一張夜色版本；夜晚的窗戶會亮。 */
async function loadModels(map) {
  const [index, sheet] = await Promise.all([fetch('/sprites/atlas.json').then((r) => r.json()), fetch('/sprites/atlas.png').then((r) => r.blob()).then(createImageBitmap)]);
  const g = Object.assign(document.createElement('canvas'), { width: sheet.width, height: sheet.height }).getContext('2d', { willReadFrequently: true });
  g.drawImage(sheet, 0, 0);
  const cut = (name) => g.getImageData(...index[name]);
  for (const name of Object.keys(index)) {
    if (name.endsWith('-lit')) continue;
    const day = cut(name); const night = cut(index[`${name}-lit`] ? `${name}-lit` : name); const d = night.data;
    map.addImage(`god-${name}`, day, { pixelRatio: 2 });
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 200 && d[i] - day.data[i] > 60) continue;
      d[i] = d[i] * 0.6 + 12; d[i + 1] = d[i + 1] * 0.66 + 18; d[i + 2] = d[i + 2] * 0.74 + 34;
    }
    map.addImage(`god-${name}@n`, night, { pixelRatio: 2 });
  }
}

export function addGame(map, labels, names, roads) {
  const attribution = '地形 Mapzen、USGS、NOAA 等';
  map.addSource('game-solid', { type: 'geojson', data: EMPTY, tolerance: 0, buffer: 8, maxzoom: 12, attribution });
  map.addSource('game-flat', { type: 'geojson', data: EMPTY, tolerance: 0, maxzoom: 12 });
  map.addSource('ground', { type: 'canvas', canvas: board, animate: false, coordinates: [[-1, 1], [1, 1], [1, -1], [-1, -1]], attribution });
  const hidden = { visibility: 'none' };
  map.addLayer({ id: 'ground', type: 'raster', source: 'ground', maxzoom: MAX_ZOOM, layout: hidden, paint: { 'raster-fade-duration': 0, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 10.3, 1, 11.4, 0] } }, roads);
  map.addLayer({ id: 'game-flat', type: 'fill', source: 'game-flat', maxzoom: MAX_ZOOM, layout: hidden, paint: { 'fill-antialias': true } }, labels);
  map.addLayer({
    id: 'game-solid', type: 'fill-extrusion', source: 'game-solid', maxzoom: MAX_ZOOM, layout: hidden,
    paint: { 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'] },
  }, labels);
  map.addSource('game-art', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'game-art', type: 'symbol', source: 'game-art', maxzoom: MAX_ZOOM, layout: {
      ...hidden, 'icon-size': ['get', 'size'], 'icon-anchor': 'bottom', 'icon-offset': [0, 12],
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y',
    },
  }, names);
  loadModels(map).catch((e) => console.error('模型載入失敗', e));
  map.on('moveend', () => build(map));
}

function repaint(map) {
  const { s, roads } = built;
  paint(board, s, KINDS, look.ground, roads);
  const lon = (c) => ((s.c0 + c / s.sub) / s.N) * 360 - 180; const lat = (r) => toLat((s.r0 + r / s.sub) / s.N);
  const src = map.getSource('ground');
  src.setCoordinates([[lon(0), lat(0)], [lon(s.w), lat(0)], [lon(s.w), lat(s.h)], [lon(0), lat(s.h)]]);
  src.play(); src.pause();
}

async function build(map) {
  if (!shape || map.getZoom() >= MAX_ZOOM) return;
  const f = frame(map, shape);
  const inner = (f.x1 - f.x0) * 0.08; // 還在已產生的範圍內就不用重做
  if (built && built.shape === shape && built.N === f.N && Math.abs(built.lat - f.lat) < 12
    && f.x0 >= built.x0 - inner && f.x1 <= built.x1 + inner && f.y0 >= built.y0 - inner && f.y1 <= built.y1 + inner) return;
  const mine = ++job;
  // 移動剛結束時圖磚還沒開始要，先等地圖畫過一次；少了水域圖磚，整片海會變成陸地
  await new Promise((r) => { map.once('render', r); map.triggerRepaint(); });
  for (let i = 0; i < 80 && mine === job && !map.isSourceLoaded('openmaptiles'); i++) await new Promise((r) => { setTimeout(r, 100); });
  if (mine !== job) return;
  const want = shape;
  const s = await survey(map, f, painted(want) ? (f.z < 4.5 ? 7 : 9) : want !== 'hex' ? 4 : f.z < 4.5 ? 2 : 3);
  if (mine !== job) return;
  const t0 = performance.now();
  const { solid = [], flat = [], art = [] } = painted(want) ? { art: models(map, s, s.dry, 0.45) } : want === 'hex' ? tiled(map, s) : soft(map, s, want);
  built = { ...f, shape: want, s, roads: painted(want) ? paths(map, s) : null };
  if (painted(want)) repaint(map);
  map.getSource('game-flat').setData({ type: 'FeatureCollection', features: flat });
  map.getSource('game-art').setData({ type: 'FeatureCollection', features: art });
  map.getSource('game-solid').setData({ type: 'FeatureCollection', features: solid });
  document.body.dataset.game = `${want}:${solid.length}+${art.length}:${s.w}x${s.h}:${Math.round(performance.now() - t0)}ms`;
}

const mix = (hex, to, amount) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + parseInt(to.slice(i, i + 2), 16) * amount).toString(16).padStart(2, '0')).join('')}`;

export function showGame(map, game, { night = false, dusk = false } = {}) {
  const on = Boolean(game);
  const changed = look !== game;
  shape = game?.shape ?? null;
  look = game;
  for (const id of GAME_LAYERS) map.setLayoutProperty(id, 'visibility', on && (id !== 'ground' || painted(shape)) ? 'visible' : 'none');
  if (!on) return;
  const icon = ['concat', 'god-', ['get', 'icon']];
  map.setLayoutProperty('game-art', 'icon-image', night ? ['concat', icon, '@n'] : dusk ? ['concat', icon, ['case', ['==', ['get', 'dark'], 1], '@n', '']] : icon);
  if (painted(shape)) {
    if (changed && built?.shape === shape) repaint(map);
  } else {
    const c = { ...game.colors };
    for (const k of ['grass', 'dry', 'desert', 'tundra', 'forest', 'jungle', 'snow', 'rock', 'peak']) if (c[k]) c[`${k}2`] ??= mix(c[k], '#ffffff', 0.13);
    const match = ['match', ['get', 'k'], ...Object.entries(c).flat(), c.grass];
    map.setPaintProperty('game-solid', 'fill-extrusion-color', match);
    map.setPaintProperty('game-flat', 'fill-color', match);
  }
  build(map);
}
