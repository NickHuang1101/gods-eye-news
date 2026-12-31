// 產生 public/cities.json 與 data/towns.json：[中文名, 國碼, 經度, 緯度, 人口（萬）]，用來從新聞標題認出地點，也是夜晚的城市燈火。
// 用法：node scripts/build-cities.js <ne_10m_populated_places.geojson>（Natural Earth，公有領域）
import { readFileSync, writeFileSync } from 'node:fs';
import { toTraditional } from '../lib/geo.js';

const all = JSON.parse(readFileSync(process.argv[2])).features.map((f) => f.properties)
  .filter((p) => p.POP_MAX > 7e4 || /Admin-0 capital/.test(p.FEATURECLA))
  .filter((p) => p.NAME_ZHT && /^[A-Z]{2}$/.test(p.ISO_A2))
  .sort((a, b) => b.POP_MAX - a.POP_MAX)
  .map((p) => ({ big: p.POP_MAX > 7e5 || /Admin-0 capital/.test(p.FEATURECLA) || (p.POP_MAX > 2.5e5 && ['TW', 'JP', 'KR', 'UA', 'IL', 'PS', 'LB', 'SY'].includes(p.ISO_A2)), row: [toTraditional(p.NAME_ZHT, 'CN').replaceAll('臺', '台').replaceAll('裏', '里'), p.ISO_A2, +p.LONGITUDE.toFixed(2), +p.LATITUDE.toFixed(2), Math.max(1, Math.round(p.POP_MAX / 1e4))] }));
const rows = all.filter((x) => x.big).map((x) => x.row);
// 較小的城市名稱容易撞名，只在已經知道是哪一國時才用
writeFileSync('data/towns.json', JSON.stringify(all.filter((x) => !x.big && x.row[0].length > 1).map((x) => x.row)));
writeFileSync('public/cities.json', JSON.stringify(rows));
console.log(rows.length, '個城市');
const capitals = JSON.parse(readFileSync(process.argv[2])).features.map((f) => f.properties).filter((p) => p.FEATURECLA === 'Admin-0 capital' && p.NAME_ZHT);
writeFileSync('data/capitals.json', JSON.stringify(Object.fromEntries(capitals.map((p) => [p.ISO_A2, toTraditional(p.NAME_ZHT, 'CN').replaceAll('臺', '台').replaceAll('裏', '里')]))));
