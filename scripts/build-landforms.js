// 由 Natural Earth 產生 public/landforms.geojson（山脈、平原、沙漠、湖泊等的中文名稱與位置）
// 用法：node scripts/build-landforms.js <資料夾>，資料夾內放三個 ne_10m_*.json（來源見 README）
import { readFileSync, writeFileSync } from 'node:fs';
import * as OpenCC from 'opencc-js/cn2t';

const dir = process.argv[2];
const read = (n) => JSON.parse(readFileSync(`${dir}/ne_10m_${n}.json`)).features;
const s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });
const KIND = {
  'Range/mtn': 'range', Foothills: 'range', Plain: 'plain', Lowland: 'plain', Delta: 'plain', Valley: 'plain', Tundra: 'plain',
  Desert: 'desert', Plateau: 'plateau', Basin: 'basin', Depression: 'basin', Wetlands: 'wetland', Gorge: 'range',
};

const inside = ([x, y], rings) => rings.reduce((odd, r) => {
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
  }
  return odd;
}, false);
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

/** 最大那塊多邊形裡離邊界最遠的格點，標籤放這裡才不會落在外面。 */
function anchor(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const poly = polys.reduce((a, b) => (area(b[0]) > area(a[0]) ? b : a));
  const xs = poly[0].map((p) => p[0]); const ys = poly[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pts = poly.flat().filter((_, i, a) => a.length < 400 || i % Math.ceil(a.length / 400) === 0);
  let best = [(x0 + x1) / 2, (y0 + y1) / 2]; let far = -1;
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const p = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24];
    if (!inside(p, poly)) continue;
    const d = Math.min(...pts.map((q) => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2));
    if (d > far) { far = d; best = p; }
  }
  return best;
}

const out = [];
const seen = new Set();
const add = (kind, name, rank, at, ele) => {
  if (!name || !/\p{Script=Han}/u.test(name)) return;
  const zh = s2t(name.split(';')[0]).replace(/[（(].*$/, '').replace('珠穆朗瑪峰', '聖母峰').replace('裡海', '裏海').trim();
  if (seen.has(kind + zh)) return;
  seen.add(kind + zh);
  out.push({ type: 'Feature', properties: { kind, name: zh, rank, ...(ele ? { ele } : {}) }, geometry: { type: 'Point', coordinates: at.map((v) => Math.round(v * 100) / 100) } });
};
add('lake', '裏海', 0, [50.6, 41.9]); // Natural Earth 把裏海歸在海洋
const byRank = (k) => (a, b) => a.properties[k] - b.properties[k];

for (const f of read('geography_regions_polys').sort(byRank('SCALERANK'))) {
  const p = f.properties;
  if (KIND[p.FEATURECLA] && p.SCALERANK <= 6) add(KIND[p.FEATURECLA], p.NAME_ZHT || p.NAME_ZH || p.name_zht || p.name_zh, p.SCALERANK, anchor(f.geometry));
}
for (const f of read('lakes').sort(byRank('scalerank'))) {
  const p = f.properties;
  if (p.scalerank <= 6) add('lake', p.name_zht || p.name_zh, p.scalerank, anchor(f.geometry));
}
for (const f of read('geography_regions_elevation_points').sort(byRank('scalerank'))) {
  const p = f.properties;
  if (p.featurecla === 'mountain') add('peak', p.name_zht || p.name_zh, p.scalerank, [p.long_x, p.lat_y], p.elevation);
}
writeFileSync(new URL('../public/landforms.geojson', import.meta.url), JSON.stringify({ type: 'FeatureCollection', features: out }));
const count = {};
for (const f of out) count[f.properties.kind] = (count[f.properties.kind] ?? 0) + 1;
console.log(count);
