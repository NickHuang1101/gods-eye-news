// 產生 public/cities.json：[中文名, 國碼, 經度, 緯度, 人口（萬）]，用來從新聞標題認出地點，也是夜晚的城市燈火。
// 用法：node scripts/build-cities.js <ne_10m_populated_places.geojson>（Natural Earth，公有領域）
import { readFileSync, writeFileSync } from 'node:fs';
import { toTraditional } from '../lib/geo.js';

const rows = JSON.parse(readFileSync(process.argv[2])).features.map((f) => f.properties)
  .filter((p) => p.POP_MAX > 7e5 || /Admin-0 capital/.test(p.FEATURECLA) || (p.POP_MAX > 2.5e5 && ['TW', 'JP', 'KR', 'UA', 'IL', 'PS', 'LB', 'SY'].includes(p.ISO_A2)))
  .filter((p) => p.NAME_ZHT && /^[A-Z]{2}$/.test(p.ISO_A2))
  .sort((a, b) => b.POP_MAX - a.POP_MAX)
  .map((p) => [toTraditional(p.NAME_ZHT, 'CN').replaceAll('臺', '台').replaceAll('裏', '里'), p.ISO_A2, +p.LONGITUDE.toFixed(2), +p.LATITUDE.toFixed(2), Math.max(1, Math.round(p.POP_MAX / 1e4))]);
writeFileSync('public/cities.json', JSON.stringify(rows));
console.log(rows.length, '個城市');
