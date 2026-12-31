import { readFileSync } from 'node:fs';
import tzLookup from 'tz-lookup';
import * as OpenCC from 'opencc-js/cn2t';
import { toEnglish } from './translate.js';
import { cache, get, throttle } from './util.js';

export const COUNTRIES = JSON.parse(readFileSync(new URL('../data/countries.json', import.meta.url)));
export const LEVELS = ['country', 'state', 'city', 'district'];

const BASE = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org';
const slow = throttle(1100);
const geoCache = cache(24 * 3600e3, 2000);
const s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });

// OSM 各國行政層級命名不一，依序取第一個有值的欄位
const FIELDS = {
  state: ['state', 'province', 'region', 'state_district'],
  city: ['city', 'town', 'municipality', 'county', 'village'],
  district: ['city_district', 'borough', 'suburb', 'town', 'village', 'quarter'],
};

export function toTraditional(text, cc) {
  return ['TW', 'HK', 'MO', 'JP', 'KR'].includes(cc) ? text : s2t(text);
}

export function buildChain(native, zh) {
  const cc = (native.country_code ?? '').toUpperCase();
  const info = COUNTRIES[cc];
  if (!info) return null;
  const chain = [{ level: 'country', native: info.native, en: info.en, zh: info.zh }];
  const used = new Set();
  for (const level of LEVELS.slice(1)) {
    // 紐約市與紐約州原文同名，但仍是兩層；其他同名欄位只是重複資料
    const key = FIELDS[level].find((k) => native[k] && (k === 'city' || !used.has(native[k])));
    if (!key) continue;
    used.add(native[key]);
    const name = toTraditional(zh?.[key] ?? native[key], cc).split(';')[0].trim();
    if (native[key] === chain.at(-1).native && name === chain.at(-1).zh) continue;
    chain.push({ level, native: native[key], zh: name });
  }
  return { cc, chain };
}

/** Nominatim 是免費公共服務，忙碌時會直接拒絕；隔一秒再試，最多四次。 */
async function nominatim(path) {
  for (let i = 1; ; i++) {
    try { return await slow(() => get(BASE + path)); } catch (e) {
      if (i === 4) throw new Error('地名服務目前忙碌，請稍後再試', { cause: e });
    }
  }
}

const reverse = (lat, lon, lang) => nominatim(
  `/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lon}${lang ? `&accept-language=${lang}` : ''}`,
);

/** 座標 → 國家／省州／城市／行政區。level 是使用者想看的層級，沒有那一層就退到上一層。 */
export async function locate(lat, lon, level) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const place = await geoCache(key, async () => {
    const native = await reverse(lat, lon);
    if (!native.address) return null;
    const zh = await reverse(lat, lon, 'zh-TW,zh-Hant,zh,en').catch(() => null);
    return buildChain(native.address, zh?.address);
  });
  if (!place) return null;
  const want = LEVELS.indexOf(level);
  const chain = place.chain.filter((c) => LEVELS.indexOf(c.level) <= want);
  return { cc: place.cc, chain, full: place.chain, tz: tzLookup(lat, lon), lat, lon };
}

export function locateCountry(cc, lat, lon) {
  const info = COUNTRIES[cc];
  if (!info) return null;
  const [la, lo] = Number.isFinite(lat) && Number.isFinite(lon) ? [lat, lon] : info.latlng;
  const chain = [{ level: 'country', native: info.native, en: info.en, zh: info.zh }];
  return { cc, chain, full: chain, tz: tzLookup(la, lo), lat: la, lon: lo };
}

export const levelOfRank = (rank) => (rank <= 4 ? 'country' : rank <= 9 ? 'state' : rank <= 16 ? 'city' : 'district');

export function search(q) {
  return geoCache(`q:${q}`, async () => {
    const find = (text) => nominatim(`/search?format=jsonv2&addressdetails=1&limit=5&accept-language=zh-TW,zh-Hant,zh,en&q=${encodeURIComponent(text)}`);
    // 很多外國地名在 OSM 沒有中文，所以中文關鍵字也用英文再查一次，並依知名度排序
    const en = /\p{Script=Han}/u.test(q) ? await toEnglish(q).catch(() => null) : null;
    const rows = await find(q);
    if (en && en.toLowerCase() !== q.toLowerCase()) rows.push(...await find(en).catch(() => []));
    const uniq = [...new Map(rows.map((r) => [`${r.osm_type}${r.osm_id}`, r])).values()];
    return uniq.sort((a, b) => b.importance - a.importance).slice(0, 7).map((r) => ({
      name: toTraditional(r.display_name, r.address?.country_code?.toUpperCase()), lat: +r.lat, lon: +r.lon, level: levelOfRank(r.place_rank),
    }));
  });
}
