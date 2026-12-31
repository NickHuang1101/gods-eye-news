// 2.5D 遊戲風格：把目前視野的真實高度、水域、地表顏色取樣成格子，再堆成積木、六角格或梯田。
// 顏色只記代號（k），日夜切換只換色票，不必重算地形。
import { blur2, contours } from '/contour.js';

const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const LAND = 'https://tiles.openfreemap.org/natural_earth/ne2sr';
const MAX_ZOOM = 11.5; // 再放大就是街道與立體建築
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
  x0 -= px; x1 += px; y0 = Math.max(0.03, y0 - py); y1 = Math.min(0.97, y1 + py);
  if (x1 - x0 >= 1) { x0 = 0; x1 = 1; }
  // 看全世界時格子要夠細，台灣海峽、對馬海峽才分得開；陸地多的近景則用大格子
  const world = z < 4.5;
  const cellPx = !world ? 12 : shape === 'terrace' ? 9 : 6;
  const maxCells = !world ? 13000 : shape === 'terrace' ? 22000 : 45000;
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
  const dry = new Float64Array(w * h); const elev = new Float64Array(w * h); const kind = new Array(w * h);
  for (let r = 0; r < h; r++) {
    for (let i = 0; i < w; i++) {
      const [x, y] = at(i, r); const n = r * w + i;
      dry[n] = img[n * 4] / 255;
      elev[n] = metres(dem(x, y));
      kind[n] = biome(land(x, y), y, elev[n]);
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
  return { land: land / n, elev: sum / n, rough: hi - lo, kind: Object.keys(votes).reduce((a, b) => (votes[b] > votes[a] ? b : a)) };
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

function tiled(map, s, hex) {
  const b = builder(s); const flat = [];
  const shore = builder(s);
  const dv = hex ? Math.sqrt(3) / 2 : 1;
  const cols = s.w / s.sub; const rows = Math.floor(s.h / s.sub / dv);
  const j0 = Math.ceil(s.r0 / dv);
  const homes = new Map();
  const cellOf = (u, v) => { const j = Math.round(v / dv - 0.5); return `${Math.floor(u - (hex && mod(j, 2) ? 0.5 : 0))},${j}`; };
  for (const t of towns(map, s)) { const id = cellOf(t.u, t.v); if (!homes.has(id)) homes.set(id, t); }
  const rad = hex ? 0.545 : Math.SQRT1_2; const sides = hex ? 6 : 4; const turn = hex ? Math.PI / 6 : Q;
  const lip = hex ? 0.12 : 0.14;
  const world = s.z < 4.5;
  const cells = new Map();
  for (let j = j0; j < j0 + rows; j++) {
    for (let c = s.c0; c < s.c0 + cols; c++) {
      const u = c + 0.5 + (hex && mod(j, 2) ? 0.5 : 0); const v = (j + 0.5) * dv;
      const p = probe(s, u, v);
      if (!p) continue;
      if (p.land < (world ? 0.42 : 0.3)) {
        if (probe(s, u, v, 1.6).land > 0.08) shore.prism('shallow', u, v, rad, sides, 0, 0, turn);
        else if (hex && hash(c, j) > 0.55) shore.prism('sea2', u, v, rad, sides, 0, 0, turn);
        continue;
      }
      const lvl = levelOf(p.elev, s.z);
      cells.set(`${c},${j}`, { c, j, u, v, p, lvl, top: 0.22 + lvl * (hex ? 0.2 : 0.25) });
    }
  }
  for (const { c, j, u, v, p, lvl, top } of cells.values()) {
    const high = lvl >= 6 && p.kind !== 'snow' ? 'rock' : p.kind;
    const key = high + (hex ? (hash(c, j) > 0.5 ? '2' : '') : mod(c + j, 2) ? '2' : '');
    const o = hex && mod(j, 2) ? 1 : 0;
    const next = hex ? [[-1, 0], [1, 0], [o - 1, -1], [o, -1], [o - 1, 1], [o, 1]] : [[-1, 0], [1, 0], [0, -1], [0, 1]];
    // 四周都一樣高時底座看不到，省下來
    if (next.some(([x, y]) => (cells.get(`${c + x},${j + y}`)?.top ?? 0) < top - 0.01)) b.prism(hex ? 'base' : 'dirt', u, v, rad, sides, 0, top - lip, turn);
    b.prism(key, u, v, rad, sides, top - lip, top, turn);
    const town = homes.get(cellOf(u, v));
    if (town) house(b, u, v, top, town.capital || town.rank <= 2, world ? 1.7 : 1);
    else if (!world || p.rough > 900 || hash(j, c) > 0.4) decorate(b, s, u, v, top, p, sides, turn, world ? 1.3 : 0.92);
  }
  flat.push(...shore.out);
  return { solid: b.out, flat };
}

function terraced(map, s) {
  const b = builder(s); const shore = builder(s);
  const { w, h } = s;
  const smooth = (data, r) => blur2({ data: Float64Array.from(data), width: w, height: h }, r).data;
  const draw = (to, key, field, t, base, top) => {
    const [c] = contours().size([w, h]).thresholds([t])(field);
    if (!c.coordinates.length) return;
    to.push(key, c.coordinates.map((poly) => poly.map((r) => r.map(([x, y]) => to.ll(s.c0 + x / s.sub, s.r0 + y / s.sub)))), base, top, 'MultiPolygon');
  };
  // 看全世界時放寬海岸，台灣、日本這類島嶼才不會被抹平
  const wide = s.z < 4.5;
  const land = smooth(s.dry, wide ? 0.5 : 1.6);
  draw(shore, 'sea2', smooth(s.dry, 9), 0.05, 0, 0);
  draw(shore, 'shallow', smooth(s.dry, 4), 0.08, 0, 0);
  draw(b, 'sand', land, wide ? 0.24 : 0.28, 0, 0.1);
  draw(b, 'grass', land, wide ? 0.38 : 0.42, 0, 0.26);
  for (const k of ['dry', 'desert', 'tundra', 'forest', 'jungle', 'snow']) {
    const m = smooth(s.kind.map((x) => (x === k ? 1 : 0)), 2.2);
    draw(b, k, m.map((x, i) => Math.min(x, land[i] + (wide ? 0.2 : 0.02))), 0.5, 0.2, 0.29);
  }
  const lv = smooth(s.elev.map((e, i) => (s.dry[i] > 0.5 ? 1.7 * Math.sqrt(e / step(s.z)) : 0)), 2);
  const arid = smooth(s.kind.map((x) => (x === 'desert' || x === 'dry' ? 1 : 0)), 2.2);
  const tops = [[1.4, 0.44], [2.4, 0.62], [3.4, 0.82], [4.5, 1.05], [5.6, 1.3]];
  tops.forEach(([t, top], i) => {
    const under = i ? tops[i - 1][1] - 0.04 : 0.24;
    const on = lv.map((x, n) => (land[n] > 0.55 ? x : 0));
    draw(b, `hill${i}`, on, t, under, top);
    if (i < 2) draw(b, `mesa${i}`, on.map((x, n) => Math.min(x - t, arid[n] - 0.5)), 0, under, top + 0.012);
  });
  const ground = (u, v) => {
    const i = Math.min(w - 1, Math.max(0, Math.floor((u - s.c0) * s.sub))); const j = Math.min(h - 1, Math.max(0, Math.floor((v - s.r0) * s.sub)));
    let top = 0.28;
    for (const [t, y] of tops) if (lv[j * w + i] > t) top = y;
    return { top, ok: land[j * w + i] > (wide ? 0.4 : 0.55) };
  };
  const taken = [];
  for (const t of towns(map, s)) {
    const g = ground(t.u, t.v);
    if (taken.some((o) => Math.hypot(o.u - t.u, o.v - t.v) < 1.1)) continue;
    taken.push(t);
    house(b, t.u, t.v, g.top, t.capital || t.rank <= 2);
  }
  for (let r = s.r0; r < s.r0 + h / s.sub; r++) {
    for (let c = s.c0; c < s.c0 + w / s.sub; c++) {
      const u = c + 0.5 + (hash(c, r) - 0.5) * 0.5; const v = r + 0.5 + (hash(r, c) - 0.5) * 0.5;
      const g = ground(u, v);
      if (!g.ok || taken.some((o) => Math.hypot(o.u - u, o.v - v) < 0.9)) continue;
      const p = probe(s, u, v);
      if (p) decorate(b, s, u, v, g.top, p, 9, 0, 1.1);
    }
  }
  return { solid: b.out, flat: shore.out };
}

// ---- 圖層 ----
let shape = null;
let built = null;
let job = 0;

export function addGame(map, labels) {
  const attribution = '地形 Mapzen、USGS、NOAA 等';
  map.addSource('game-solid', { type: 'geojson', data: EMPTY, tolerance: 0, buffer: 8, maxzoom: 12, attribution });
  map.addSource('game-flat', { type: 'geojson', data: EMPTY, tolerance: 0, maxzoom: 12 });
  const hidden = { visibility: 'none' };
  map.addLayer({ id: 'game-flat', type: 'fill', source: 'game-flat', maxzoom: MAX_ZOOM, layout: hidden, paint: { 'fill-antialias': true } }, labels);
  map.addLayer({
    id: 'game-solid', type: 'fill-extrusion', source: 'game-solid', maxzoom: MAX_ZOOM, layout: hidden,
    paint: { 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'] },
  }, labels);
  map.on('moveend', () => build(map));
}

async function build(map) {
  if (!shape || map.getZoom() >= MAX_ZOOM) return;
  const f = frame(map, shape);
  const inner = (f.x1 - f.x0) * 0.08; // 還在已產生的範圍內就不用重做
  if (built && built.shape === shape && built.N === f.N && Math.abs(built.lat - f.lat) < 12
    && f.x0 >= built.x0 - inner && f.x1 <= built.x1 + inner && f.y0 >= built.y0 - inner && f.y1 <= built.y1 + inner) return;
  const mine = ++job;
  if (!map.isSourceLoaded('openmaptiles')) await new Promise((r) => { map.once('idle', r); });
  if (mine !== job) return;
  const want = shape;
  const s = await survey(map, f, want === 'terrace' ? 4 : f.z < 4.5 ? 2 : 3);
  if (mine !== job) return;
  const t0 = performance.now();
  const { solid, flat } = want === 'terrace' ? terraced(map, s) : tiled(map, s, want === 'hex');
  map.getSource('game-flat').setData({ type: 'FeatureCollection', features: flat });
  map.getSource('game-solid').setData({ type: 'FeatureCollection', features: solid });
  built = { ...f, shape: want };
  document.body.dataset.game = `${want}:${solid.length}:${Math.round(performance.now() - t0)}ms`;
}

const mix = (hex, to, amount) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + parseInt(to.slice(i, i + 2), 16) * amount).toString(16).padStart(2, '0')).join('')}`;

export function showGame(map, game) {
  const on = Boolean(game);
  for (const id of ['game-flat', 'game-solid']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  shape = game?.shape ?? null;
  if (!on) return;
  const c = { ...game.colors };
  for (const k of ['grass', 'dry', 'desert', 'tundra', 'forest', 'jungle', 'snow', 'rock', 'peak']) c[`${k}2`] ??= mix(c[k], '#ffffff', 0.13);
  const match = ['match', ['get', 'k'], ...Object.entries(c).flat(), c.grass];
  map.setPaintProperty('game-solid', 'fill-extrusion-color', match);
  map.setPaintProperty('game-flat', 'fill-color', match);
  build(map);
}
