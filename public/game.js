// 2.5D 可愛遊戲風格：把目前視野的真實高度、水域、氣候取樣後，畫成連續的手繪地表，再擺上立體的山、樹、城鎮、地標和動物。
import { blur2 } from '/contour.js';
import { paint } from '/ground.js';
import { altitude } from '/sun.js';

const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const LAND = 'https://tiles.openfreemap.org/natural_earth/ne2sr';
const MAX_ZOOM = 11.5; // 再放大就是街道與立體建築
const KINDS = ['grass', 'dry', 'desert', 'tundra', 'forest', 'jungle', 'snow'];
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
function frame(map) {
  const z = Math.max(1, Math.floor(map.getZoom() * 2) / 2);
  const b = map.getBounds();
  let x0 = (b.getWest() + 180) / 360; let x1 = (b.getEast() + 180) / 360;
  let y0 = toY(Math.min(84, b.getNorth())); let y1 = toY(Math.max(-84, b.getSouth()));
  const px = (x1 - x0) * 0.12; const py = (y1 - y0) * 0.12;
  const turns = Math.floor((x0 + x1) / 2); x0 -= px + turns; x1 += px - turns; // 畫布中心必須落在同一個世界裡
  y0 = Math.max(0.03, y0 - py); y1 = Math.min(0.97, y1 + py);
  if (x1 - x0 >= 1) { x0 = 0; x1 = 1; }
  const world = z < 4.5;
  const maxCells = world ? 19000 : 9500;
  let N = (512 * 2 ** z) / (world ? 9 : 12);
  const cells = (x1 - x0) * (y1 - y0) * N * N;
  if (cells > maxCells) N *= Math.sqrt(maxCells / cells);
  // 格子大小取固定級距，平移時地形才不會跳動
  N = Math.max(48, Math.round(2 ** (Math.floor(Math.log2(N) * 4) / 4)));
  return { z, N, x0, x1, y0, y1, lat: map.getCenter().lat };
}

/** 大致的洲別，用來替每一洲上不同底色 */
const CONTINENTS = ['namerica', 'samerica', 'europe', 'asia', 'africa', 'oceania', 'polar'];
function continent(lon, lat) {
  if (lat < -60) return 6;
  if (lon < -30 && lon > -170) return lat < 7.5 || (lat < 12.7 && lon > -77.4) ? 1 : 0;
  if (lon > 112 && lat < -10.5) return 5; if (lon > 141 && lat < 0) return 5; if (lon <= -120 && lat < 20) return 5;
  if (lon > -30 && lon < 52 && lat < (lon < -1 ? 35.95 : lon < 11.6 ? 37.4 : 33.6)) {
    const redSea = lat > 12.4 && lon > 32.6 + Math.max(0, 30 - lat) * 0.62; // 紅海以東是亞洲
    return redSea || (lat > 29.6 && lon > 34) ? 3 : 4;
  }
  if (lon < -30) return 3;
  if ((lat < 41.3 && lon > 26.2) || (lat < 43 && lon > 38) || (lat < 51 && lon > 50)) return 3;
  return lon < 60 && lat > 34 ? 2 : 3;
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
  const dry = new Float32Array(w * h); const elev = new Float32Array(w * h); const kind = new Uint8Array(w * h); const area = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) {
    for (let i = 0; i < w; i++) {
      const [x, y] = at(i, r); const n = r * w + i;
      if (i % 2) area[n] = area[n - 1]; else area[n] = continent((mod(x, 1) * 360) - 180, toLat(y));
      dry[n] = img[n * 4] / 255;
      elev[n] = metres(dem(x, y));
      if (!(i % 2) || !kind[n - 1]) kind[n] = KINDS.indexOf(biome(land(x, y), y, elev[n])); else kind[n] = kind[n - 1];
    }
  }
  return { ...f, c0, r0, w, h, sub, dry, elev, kind, area };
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

// [圖案, 經度, 緯度, 大小]，大小預設 1
const SIGHTS = [
  ['liberty', -72, 41], ['bridge', -122.5, 38], ['cntower', -79.4, 45], ['rocket', -81, 28.6, 0.8], ['maya', -89, 20], ['christ', -43.2, -21.5], ['moai', -104, -27.1], ['bigben', -3, 54, 0.9], ['eiffel', 2, 47.6], ['windmill', 6.5, 53.2, 0.7], ['colosseum', 13.5, 41.8, 0.8], ['pisa', 9.6, 44.8, 0.72], ['parthenon', 22.6, 39, 0.72], ['basil', 37.6, 56],
  ['pyramids', 29.5, 28], ['burj', 55, 24], ['taj', 78, 26.5], ['wall', 112, 40.6], ['torii', 137.5, 36], ['seoul', 127.6, 37.4, 0.75], ['taipei', 121, 23.9, 0.9], ['wat', 101, 15.4], ['twins', 102, 4, 0.8], ['opera', 149.5, -33], ['baobab', 46.5, -20], ['igloo', -42, 71], ['compass', -22, -36],
];
const PETS = [
  ['panda', 104, 30.5], ['bear', -100, 71], ['bear', 95, 74], ['brown', -127, 58], ['brown', 100, 60], ['lion', 34, -3], ['elephant', 24, -19], ['elephant', 79, 15], ['giraffe', 38, 6], ['roo', 134, -25], ['koala', 146, -22], ['camel', 8, 25], ['camel', 46, 22], ['llama', -70, -16], ['tiger', 92, 57], ['tiger', 103, -1], ['fox', 16, 62], ['cat', 34, 39], ['cow', -100, 41], ['cow', -61, -35], ['cow', 172, -42], ['monkey', 17, 1], ['monkey', 114, 0], ['toucan', -60, -5], ['rabbit', 20, 50], ['penguin', -65, -70], ['penguin', 20, -71], ['penguin', 110, -68],
  ['kimono', 141, 41], ['sombrero', -103, 24], ['sari', 73.5, 21], ['savanna', 5, 12], ['beret', -3.5, 41], ['ushanka', 60, 62], ['cowboy', -110, 36], ['poncho', -75, -8],
];

/** 依真實地形與氣候擺放立體模型：先放地標和動物，再放城鎮、山，最後把樹填進空位。 */
function models(map, s) {
  const art = []; const spots = []; const cell = (512 * 2 ** s.z) / s.N; // 一格等於螢幕上幾個像素
  const zoom = s.z < 2 ? 0.58 : s.z < 3 ? 0.72 : s.z < 4.5 ? 0.9 : 1.05; const month = new Date().getMonth();
  const free = (u, v, gap) => spots.every((o) => Math.hypot(o.u - u, (o.v - v) * 1.25) * cell > (gap + o.gap) / 2);
  const place = (u, v, gap, icon, size) => { spots.push({ u, v, gap }); const at = [Math.round(((u / s.N) * 360 - 180) * 1e4) / 1e4, Math.round(toLat(v / s.N) * 1e4) / 1e4]; art.push({ type: 'Feature', properties: { icon, size: Math.round(size * 100) / 100, dark: altitude(at[0], at[1]) < -4 ? 1 : 0 }, geometry: { type: 'Point', coordinates: at } }); };
  const inside = (u, v) => u > s.c0 && v > s.r0 && u < s.c0 + s.w / s.sub && v < s.r0 + s.h / s.sub;
  const fixed = (list, prefix, gap, scale) => {
    for (const [name, lon, lat, k = 1] of list) for (const turn of [-1, 0, 1]) {
      const u = ((lon + 180) / 360 + turn) * s.N; const v = toY(lat) * s.N;
      if (inside(u, v) && free(u, v, gap * k * zoom)) place(u, v, gap * k * zoom, prefix + name, scale * k * zoom);
    }
  };
  if (s.z < 7.5) { const k = s.z < 3 ? 1.3 : 1; fixed(SIGHTS, 'lm-', 40 * k, 1.12 * k); fixed(PETS, 'pet-', 34 * k, 0.88 * k); }
  for (const t of towns(map, s).slice(0, s.z < 3 ? 26 : 60)) {
    const big = (t.capital || t.rank <= 2) && s.z >= 3; const k = probe(s, t.u, t.v, 1.5)?.kind; const gap = (big ? 60 : 46) * zoom;
    if (free(t.u, t.v, gap)) place(t.u, t.v, gap, big ? 'castle' : k === 'desert' ? 'desert' : k === 'snow' || k === 'tundra' ? 'north' : 'village', zoom * (big ? 0.6 : 0.62));
  }
  const cells = [];
  for (let r = s.r0; r < s.r0 + s.h / s.sub; r++) {
    for (let c = s.c0; c < s.c0 + s.w / s.sub; c++) {
      const u = c + 0.5 + (hash(c, r) - 0.5) * 0.8; const v = r + 0.5 + (hash(r, c) - 0.5) * 0.8;
      const p = probe(s, u, v, 1);
      if (p && p.land > 0.85) cells.push({ u, v, p, r: hash(c * 3, r * 7), lat: toLat(v / s.N) });
    }
  }
  const T = 1500 / 2 ** (Math.max(0, s.z - 4) * 0.35);
  for (const { u, v, p, r } of cells.filter((x) => x.p.rough > T).sort((x, y) => y.p.rough - x.p.rough)) {
    const big = p.rough > T * 1.6; const size = zoom * (big ? 0.72 + Math.min(0.25, (p.rough / T - 1.6) * 0.14) : 0.78);
    const gap = (big ? 92 : 78) * size;
    const look = p.kind === 'snow' || p.kind === 'tundra' ? 'ice' : p.elev + p.rough / 2 > 2700 ? 'peak' : p.kind === 'desert' ? 'mesa' : ['forest', 'jungle', 'grass'].includes(p.kind) && p.elev < 1500 ? 'green' : 'bare';
    if (free(u, v, gap)) place(u, v, gap, `mt-${look}-${big ? Math.floor(r * 3) : 3 + Math.floor(r * 2)}`, size);
  }
  for (const { u, v, p, r, lat } of cells.sort((x, y) => x.r - y.r)) {
    const f = hash(u * 5, v * 3); const far = Math.abs(lat); const m = lat > 0 ? month : (month + 6) % 12; // 南北半球季節相反
    const winter = m === 11 || m < 2; const autumn = m >= 8 && m <= 10;
    let icon; let gap = 48;
    if (p.kind === 'forest') icon = far > 50 ? (winter && f < 0.6 ? 'snowpine' : 'pine') : autumn && far > 30 && f < 0.7 ? 'autumn' : 'wood';
    else if (p.kind === 'jungle') icon = 'jungle';
    else if (p.kind === 'grass') { icon = f < 0.5 ? 'bush' : 'wood'; gap = 60; }
    else if (p.kind === 'dry') { icon = far < 32 ? 'savanna' : f < 0.7 ? 'bush' : 'rock'; gap = 60; }
    else if (p.kind === 'desert') { icon = f < 0.6 ? 'dune' : 'rock'; gap = 84; } else if (p.kind === 'tundra') { icon = f < 0.7 ? 'snowpine' : 'rock'; gap = 66; } else { icon = f < 0.3 ? 'snowpine' : 'rock'; gap = 110; }
    if (free(u, v, gap * zoom)) place(u, v, gap * zoom, icon === 'dune' ? 'dune-0' : `${icon}-${Math.floor(r * 2.99)}`, zoom * (0.76 + f * 0.2));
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
let built = null;
let job = 0;
let look = null;
const board = document.createElement('canvas');
board.width = board.height = 4;

const sheets = new Map();
/** 讀進一套模型圖集。動態圖層也用同一張圖畫海上的小東西。 */
export function sheet(set) {
  if (!sheets.has(set)) sheets.set(set, Promise.all([fetch(`/sprites/${set}.json`).then((r) => r.json()), fetch(`/sprites/${set}.png`).then((r) => r.blob()).then(createImageBitmap)]).then(([index, image]) => ({ index, image })));
  return sheets.get(set);
}

/** 繪本風：描上深色細線，顏色收斂成幾階，像用不透明水彩畫的插圖 */
function illustrate(img, warm) {
  const { width: w, height: h, data: d } = img; const out = new ImageData(new Uint8ClampedArray(d), w, h); const o = out.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 130;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] > 130) {
      const grain = (hash(x >> 1, y >> 2) - 0.5) * 16;
      for (let c = 0; c < 3; c++) { const v = d[i + c]; o[i + c] = (v * 0.35 + Math.round(v / 26) * 26 * 0.65) * 0.9 + warm[c] * 0.1 + grain; }
      if (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1)) { o[i] *= 0.5; o[i + 1] *= 0.42; o[i + 2] *= 0.45; }
    } else o[i + 3] *= 0.35;
  }
  return out;
}

const loaded = new Set();
async function loadModels(map, set, ink) {
  const id = set + (ink ? '-ink' : '');
  if (loaded.has(id)) return;
  loaded.add(id);
  const { index, image } = await sheet(set);
  const g = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const cut = (name) => { const img = g.getImageData(...index[name]); return ink ? illustrate(img, [255, 238, 214]) : img; };
  for (const name of Object.keys(index)) {
    if (name.endsWith('-lit') || name.startsWith('toy-')) continue;
    const day = cut(name); const night = cut(index[`${name}-lit`] ? `${name}-lit` : name); const d = night.data;
    map.addImage(`${id}-${name}`, day, { pixelRatio: 2 });
    for (let i = 0; i < d.length; i += 4) { // 夜色版本；亮著的窗戶不變暗
      if (d[i] > 200 && d[i] - day.data[i] > 60) continue;
      d[i] = d[i] * 0.7 + 20; d[i + 1] = d[i + 1] * 0.72 + 22; d[i + 2] = d[i + 2] * 0.8 + 48;
    }
    map.addImage(`${id}-${name}@n`, night, { pixelRatio: 2 });
  }
}

const TITLES = [['亞洲', 'ASIA', 92, 46], ['歐洲', 'EUROPE', 24, 55], ['非洲', 'AFRICA', 18, 9], ['北美洲', 'NORTH AMERICA', -102, 50], ['南美洲', 'SOUTH AMERICA', -59, -13], ['大洋洲', 'OCEANIA', 134, -29], ['太平洋', 'PACIFIC OCEAN', -160, 12], ['太平洋', 'PACIFIC OCEAN', 163, 22], ['大西洋', 'ATLANTIC OCEAN', -36, 28], ['印度洋', 'INDIAN OCEAN', 78, -18]];

export function addGame(map, names, roads) {
  map.addSource('ground', { type: 'canvas', canvas: board, animate: false, coordinates: [[-1, 1], [1, 1], [1, -1], [-1, -1]], attribution: '地形 Mapzen、USGS、NOAA 等' });
  const hidden = { visibility: 'none' };
  map.addLayer({ id: 'ground', type: 'raster', source: 'ground', maxzoom: MAX_ZOOM, layout: hidden, paint: { 'raster-fade-duration': 0, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 10.3, 1, 11.4, 0] } }, roads);
  map.addSource('game-art', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'game-art', type: 'symbol', source: 'game-art', maxzoom: MAX_ZOOM, layout: {
      ...hidden, 'icon-size': ['get', 'size'], 'icon-anchor': 'bottom', 'icon-offset': [0, 14],
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y',
    },
  }, names);
  map.addSource('titles', { type: 'geojson', data: { type: 'FeatureCollection', features: TITLES.map(([zh, en, lon, lat]) => ({ type: 'Feature', properties: { zh, en }, geometry: { type: 'Point', coordinates: [lon, lat] } })) } });
  map.addLayer({
    id: 'titles', type: 'symbol', source: 'titles', maxzoom: 3.8, layout: {
      ...hidden, 'text-field': ['format', ['get', 'zh'], {}, '\n', {}, ['get', 'en'], { 'font-scale': 0.6 }], 'text-font': ['Noto Sans Bold'], 'text-size': 21, 'text-letter-spacing': 0.35, 'text-allow-overlap': true, 'text-ignore-placement': true,
    },
  }, names);
  map.on('moveend', () => build(map));
}

function repaint(map) {
  const { s, roads } = built; const byArea = look.ground.by === 'area';
  paint(board, s, byArea ? s.area : s.kind, byArea ? CONTINENTS : KINDS, look.ground, roads, blur2);
  const lon = (c) => ((s.c0 + c / s.sub) / s.N) * 360 - 180; const lat = (r) => toLat((s.r0 + r / s.sub) / s.N);
  const src = map.getSource('ground');
  src.setCoordinates([[lon(0), lat(0)], [lon(s.w), lat(0)], [lon(s.w), lat(s.h)], [lon(0), lat(s.h)]]);
  src.play(); src.pause();
}

async function build(map) {
  if (!look || map.getZoom() >= MAX_ZOOM) return;
  const f = frame(map);
  const inner = (f.x1 - f.x0) * 0.08; // 還在已產生的範圍內就不用重做
  if (built && built.N === f.N && built.z === f.z && Math.abs(built.lat - f.lat) < 12
    && f.x0 >= built.x0 - inner && f.x1 <= built.x1 + inner && f.y0 >= built.y0 - inner && f.y1 <= built.y1 + inner) return;
  const mine = ++job;
  // 移動剛結束時圖磚還沒開始要，先等地圖畫過一次；少了水域圖磚，整片海會變成陸地
  await new Promise((r) => { map.once('render', r); map.triggerRepaint(); });
  for (let i = 0; i < 80 && mine === job && !map.isSourceLoaded('openmaptiles'); i++) await new Promise((r) => { setTimeout(r, 100); });
  if (mine !== job) return;
  const s = await survey(map, f, f.z < 4.5 ? 7 : 9);
  if (mine !== job || !look) return;
  const t0 = performance.now();
  const art = models(map, s);
  built = { ...f, s, roads: paths(map, s) };
  repaint(map);
  map.getSource('game-art').setData({ type: 'FeatureCollection', features: art });
  document.body.dataset.game = `${art.length}:${s.w}x${s.h}:${Math.round(performance.now() - t0)}ms`;
}

export function showGame(map, game, { night = false, dusk = false } = {}) {
  const on = Boolean(game); const changed = look !== game;
  look = game ?? null;
  for (const id of ['ground', 'game-art']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  map.setLayoutProperty('titles', 'visibility', on && game.titles ? 'visible' : 'none');
  if (!on) return;
  if (game.titles) { map.setPaintProperty('titles', 'text-color', game.titles); map.setPaintProperty('titles', 'text-halo-color', night ? '#3a3f86' : '#fffaf0'); map.setPaintProperty('titles', 'text-halo-width', 1.6); }
  loadModels(map, game.set, game.ink).catch((e) => console.error('模型載入失敗', e));
  const icon = ['concat', `${game.set}${game.ink ? '-ink' : ''}-`, ['get', 'icon']];
  map.setLayoutProperty('game-art', 'icon-image', night ? ['concat', icon, '@n'] : dusk ? ['concat', icon, ['case', ['==', ['get', 'dark'], 1], '@n', '']] : icon);
  if (changed && built) repaint(map);
  build(map);
}
