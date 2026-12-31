import { XMLParser } from 'fast-xml-parser';
import { COUNTRIES, toTraditional } from './geo.js';
import { translateAll } from './translate.js';
import { cache, get } from './util.js';

const xml = new XMLParser({ ignoreAttributes: false, processEntities: true, htmlEntities: true });
const newsCache = cache(10 * 60e3, 300);
const LIMIT = 30;

// Google 新聞有獨立版面的國家（才有「全國頭條」可抓）
const EDITIONS = new Set('AR AT AU BD BE BR BW CA CH CL CN CO CU CZ DE EG ES ET FR GB GH GR HK HU ID IE IL IN IT JP KE KR LB LT LV MA MX MY NA NG NL NO NZ PE PH PK PL PT RO RS RU SA SE SG SI SK SN TH TR TW TZ UA UG US VE VN ZA ZW'.split(' '));

export function edition(cc) {
  const lang = COUNTRIES[cc]?.lang ?? 'en';
  if (lang === 'zh') {
    const hl = { CN: 'zh-CN', HK: 'zh-HK', MO: 'zh-HK' }[cc] ?? 'zh-TW';
    const gl = cc === 'MO' ? 'HK' : cc;
    return { hl, gl, ceid: `${gl}:${cc === 'CN' ? 'zh-Hans' : 'zh-Hant'}` };
  }
  if (!EDITIONS.has(cc)) return { hl: lang, gl: 'US', ceid: `US:${lang}` };
  const hl = lang === 'es' && !['ES'].includes(cc) ? 'es-419' : lang === 'pt' ? (cc === 'BR' ? 'pt-BR' : 'pt-PT') : lang === 'en' ? `en-${cc}` : lang;
  return { hl, gl: cc, ceid: `${cc}:${hl === 'pt-BR' ? 'pt-419' : hl === 'pt-PT' ? 'pt-150' : lang === 'es' ? hl : lang}` };
}

/** 地名的常見寫法，例如「渋谷区」也查「渋谷」、「Bruxelles - Brussel」拆成兩個。 */
export function variants(name) {
  const out = new Set();
  for (const part of name.split(/\s+[-–/]\s+|\s*\/\s*|;/).map((s) => s.trim()).filter(Boolean)) {
    out.add(part.replaceAll('臺', '台')); // 新聞多半寫「台」
    const short = part.replaceAll('臺', '台')
      .replace(/^(London Borough of|Royal Borough of|City of|Greater|Municipality of|Arrondissement de)\s+/i, '')
      .replace(/^([\p{Script=Han}\p{Script=Hangul}]{2,})(特別市|直轄市|特别行政区|特別行政區|自治区|自治區|특별시|광역시|[市區区縣县鄉乡鎮镇省都府県구시군])$/u, '$1');
    if (short.length >= 2) out.add(short);
  }
  return [...out].slice(0, 4);
}

const any = (names) => {
  const v = [...new Set(names.filter(Boolean).flatMap(variants))].slice(0, 5);
  return v.length > 1 ? `(${v.map((s) => `"${s}"`).join(' OR ')})` : `"${v[0]}"`;
};

/** 行政區名稱常重複（各地都有中正區、Centro），所以必須連同上一層地名一起查。 */
export function queryFor(chain) {
  const at = chain.at(-1);
  if (at.level === 'country') return any([at.native, at.en]);
  const parent = chain.at(-2);
  if (at.level === 'state') return any([at.native]);
  if (at.level === 'city' && parent.level === 'country') return any([at.native]);
  return `${any([at.native])} ${any([parent.native])}`;
}

/** Bing 對引號與 OR 的支援不穩，只用最短的地名查。 */
export const bingQuery = (chain) => chain.slice(chain.length > 2 ? -2 : -1).reverse().map((c) => variants(c.native).at(-1)).join(' ');

/** 中文新聞不必經過翻譯服務：繁體照用，中國的簡體直接轉繁體。其他回傳 null。 */
export function localChinese(s, cc) {
  if (!/\p{Script=Han}/u.test(s)) return null;
  if (cc === 'CN') return toTraditional(s, cc);
  return isTraditional(s, cc) ? s : null;
}

const isTraditional = (s, cc) => ['TW', 'HK', 'MO'].includes(cc) && /\p{Script=Han}/u.test(s) && toTraditional(s, 'CN').replaceAll('臺', '台') === s.replaceAll('臺', '台');

const text = (v) => (typeof v === 'object' ? v?.['#text'] ?? '' : v ?? '').toString();
const clean = (s) => text(s).replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const items = (raw) => [xml.parse(raw)?.rss?.channel?.item ?? []].flat();
const web = (u) => (/^https?:\/\//i.test(u) ? u : null);

export function parseGoogle(raw) {
  return items(raw).map((i) => {
    const source = clean(i.source);
    const full = clean(i.title);
    const title = source && full.endsWith(` - ${source}`) ? full.slice(0, -source.length - 3) : full;
    return { title, source, url: web(text(i.link)), time: Date.parse(i.pubDate), summary: '' };
  });
}

export function parseBing(raw) {
  return items(raw).map((i) => {
    let url = text(i.link);
    try { url = new URL(url).searchParams.get('url') ?? url; } catch { /* 保留原連結 */ }
    return {
      title: clean(i.title), source: clean(i['News:Source']), url: web(url), direct: true,
      time: Date.parse(i.pubDate), summary: clean(i.description), image: web(text(i['News:Image']).replace(/^http:/, 'https:')) ?? undefined,
    };
  });
}

export function merge(list, now = Date.now()) {
  const seen = new Map();
  for (const a of list) {
    if (/\bobituar(y|ies)\b/i.test(a.title)) continue; // 英語城市的結果常被訃聞洗版
    if (!a.title || !a.url || !Number.isFinite(a.time) || a.time > now + 3600e3) continue;
    const key = a.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 60);
    const old = seen.get(key);
    // 同一則新聞優先保留有摘要、可直達原站的版本
    if (!old || (!old.summary && a.summary)) seen.set(key, a);
  }
  return [...seen.values()].sort((a, b) => b.time - a.time);
}

export const localDay = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short' }).format(ms);

async function collect(place) {
  const { cc, chain } = place;
  const e = edition(cc);
  const loc = `hl=${e.hl}&gl=${e.gl}&ceid=${encodeURIComponent(e.ceid)}`;
  const q = queryFor(chain);
  const jobs = [
    ['Google 新聞', `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:1d`)}&${loc}`, parseGoogle],
    ['Bing 新聞', `https://www.bing.com/news/search?q=${encodeURIComponent(bingQuery(chain))}&format=rss&mkt=${e.hl.split('-')[0]}-${cc}&qft=${encodeURIComponent('interval="7"')}`, parseBing],
  ];
  if (chain.length === 1 && EDITIONS.has(cc)) {
    jobs.unshift(['Google 新聞頭條', `https://news.google.com/rss/headlines/section/topic/NATION?${loc}`, parseGoogle]);
  }
  const res = await Promise.allSettled(jobs.map(async ([, url, parse]) => parse(await get(url, { type: 'text' }))));
  const failed = jobs.filter((_, i) => res[i].status === 'rejected').map(([n]) => n);
  res.forEach((r) => r.status === 'rejected' && console.error('新聞來源失敗：', r.reason.message));
  if (failed.length === jobs.length) throw new Error('新聞來源目前都連不上，請稍後再試');
  let list = merge(res.flatMap((r) => r.value ?? []));
  // 報導常只寫城市不寫省州，結果太少時放寬成只查城市名
  if (chain.at(-1).level === 'city' && chain.length > 2 && list.length < 10) {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${any([chain.at(-1).native])} when:1d`)}&${loc}`;
    list = merge([...list, ...await get(url, { type: 'text' }).then(parseGoogle, () => [])]);
  }
  return { list, failed };
}

export function newsFor(place) {
  const key = `${place.cc}|${place.chain.map((c) => c.native).join('|')}|${localDay(Date.now(), place.tz)}`;
  return newsCache(key, async () => {
    const now = Date.now();
    const { list, failed } = await collect(place);
    const today = localDay(now, place.tz);
    const recent = list.filter((a) => localDay(a.time, place.tz) === today || a.time > now - 24 * 3600e3).slice(0, LIMIT);
    const texts = [...recent.map((a) => a.title), ...recent.map((a) => a.summary)];
    const zh = texts.map((t) => localChinese(t, place.cc));
    const tr = (await translateAll(texts.map((t, i) => (zh[i] ? '' : t)))).map((t, i) => zh[i] ?? t);
    const articles = recent.map((a, i) => ({
      ...a,
      titleZh: tr[i],
      summaryZh: tr[i + recent.length],
      today: localDay(a.time, place.tz) === today,
    }));
    return { today, articles, failed, untranslated: articles.filter((a) => !a.titleZh).length };
  }, (v) => (v.failed.length || v.untranslated ? 60e3 : 10 * 60e3));
}
