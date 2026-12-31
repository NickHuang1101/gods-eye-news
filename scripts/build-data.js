// 產生 data/countries.json（國名、語言）與 public/countries.geojson（可點擊的國家板塊）
import { readFileSync, writeFileSync } from 'node:fs';
import { feature, neighbors } from 'topojson-client';

const load = (p) => JSON.parse(readFileSync(new URL(`../node_modules/${p}`, import.meta.url)));
const countries = load('world-countries/countries.json');
const topo = load('world-atlas/countries-50m.json');

const ISO3 = { zho: 'zh', eng: 'en', jpn: 'ja', kor: 'ko', fra: 'fr', deu: 'de', gsw: 'de', bar: 'de', spa: 'es', por: 'pt', ita: 'it', nld: 'nl', rus: 'ru', ukr: 'uk', ara: 'ar', tur: 'tr', vie: 'vi', tha: 'th', ind: 'id', msa: 'ms', hin: 'hi', ben: 'bn', pol: 'pl', ces: 'cs', slk: 'sk', slv: 'sl', hun: 'hu', ron: 'ro', bul: 'bg', ell: 'el', heb: 'he', swe: 'sv', nor: 'no', nob: 'no', nno: 'no', dan: 'da', fin: 'fi', lit: 'lt', lav: 'lv', est: 'et', srp: 'sr', hrv: 'hr', bos: 'bs', sqi: 'sq', mkd: 'mk', fas: 'fa', urd: 'ur', nep: 'ne', sin: 'si', mya: 'my', khm: 'km', lao: 'lo', mon: 'mn', kat: 'ka', hye: 'hy', aze: 'az', kaz: 'kk', uzb: 'uz', isl: 'is', amh: 'am', swa: 'sw' };
// 多語國家裡新聞量最大的語言，未列出者取第一個能對應的官方語言
const MAIN = { CH: 'de', BE: 'nl', CA: 'en', SG: 'en', IN: 'en', ZA: 'en', PH: 'en', IE: 'en', NZ: 'en', HK: 'zh', MO: 'zh', IL: 'he', FI: 'fi', NO: 'no', LK: 'en', PK: 'en', KE: 'en', KZ: 'ru', BY: 'ru', LU: 'fr', MT: 'en', AF: 'fa', BO: 'es', PE: 'es', PY: 'es', RS: 'sr', CY: 'el', BA: 'bs' };

const zh = new Intl.DisplayNames(['zh-Hant-TW'], { type: 'region' });
const out = {};
const byNum = {};
for (const c of countries) {
  const cc = c.cca2;
  const lang = MAIN[cc] ?? Object.keys(c.languages ?? {}).map((l) => ISO3[l]).find(Boolean) ?? 'en';
  out[cc] = {
    zh: zh.of(cc),
    en: c.name.common,
    native: new Intl.DisplayNames([lang === 'zh' ? (cc === 'CN' ? 'zh-Hans' : 'zh-Hant') : lang], { type: 'region' }).of(cc),
    lang,
    latlng: c.latlng,
  };
  if (c.ccn3) byNum[c.ccn3] = cc;
}
out.XK ??= { zh: '科索沃', en: 'Kosovo', native: 'Kosovë', lang: 'sq', latlng: [42.6, 20.9] };

/** 把跨越 180 度經線的外框切成兩塊，否則平面地圖上會出現橫貫全圖的長條。 */
function clip(ring, edge, keepLess) {
  const inside = ([x]) => (keepLess ? x <= edge : x >= edge);
  const res = [];
  ring.forEach((b, i) => {
    const a = ring[(i || ring.length) - 1];
    if (inside(a) !== inside(b)) res.push([edge, a[1] + ((b[1] - a[1]) * (edge - a[0])) / (b[0] - a[0])]);
    if (inside(b)) res.push(b);
  });
  if (res.length) res.push(res[0]);
  return res;
}
function splitPolygon(poly) {
  const flat = poly.map((ring) => {
    let shift = 0;
    return ring.slice(0, -1).map(([x, y], i, r) => {
      if (i) { const d = x - r[i - 1][0]; if (d > 180) shift -= 360; else if (d < -180) shift += 360; }
      return [x + shift, y];
    });
  });
  const xs = flat[0].map(([x]) => x);
  const out = [];
  for (const k of [-1, 0, 1]) {
    if (Math.max(...xs) <= -180 + 360 * k || Math.min(...xs) >= 180 + 360 * k) continue;
    const part = flat.map((r) => clip(r, 180 + 360 * k, true)).map((r) => (r.length ? clip(r.slice(0, -1), -180 + 360 * k, false) : r))
      .filter((r) => r.length > 3).map((r) => r.map(([x, y]) => [x - 360 * k, y]));
    if (part.length) out.push(part);
  }
  return out;
}

// 相鄰的國家分到不同色號（0 到 4）
const shapes = topo.objects.countries.geometries;
const near = neighbors(shapes);
const shades = [];
shapes.map((_, i) => i).sort((a, b) => near[b].length - near[a].length).forEach((i) => {
  const taken = near[i].map((n) => shades[n]);
  const free = [0, 1, 2, 3, 4].filter((s) => !taken.includes(s));
  shades[i] = free.length ? free[i % free.length] : 0;
});
shapes.forEach((g, i) => { g.properties.shade = shades[i]; });

const geo = feature(topo, topo.objects.countries);
geo.features = geo.features.filter((f) => f.properties.name !== 'Antarctica').map((f) => {
  const cc = byNum[f.id] ?? (f.properties.name === 'Kosovo' ? 'XK' : '');
  return { type: 'Feature', properties: { cc, name: out[cc]?.zh ?? '', shade: f.properties.shade },
    geometry: { type: 'MultiPolygon', coordinates: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap(splitPolygon) } };
});
const round = (x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x.map(round));
for (const f of geo.features) f.geometry.coordinates = round(f.geometry.coordinates);

writeFileSync(new URL('../data/countries.json', import.meta.url), JSON.stringify(out));
writeFileSync(new URL('../public/countries.geojson', import.meta.url), JSON.stringify(geo));
console.log(Object.keys(out).length, 'countries;', geo.features.length, 'shapes; no code:', geo.features.filter((f) => !f.properties.cc).length);
