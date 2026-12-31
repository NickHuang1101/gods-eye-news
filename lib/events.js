import { readFileSync } from 'node:fs';
import { deaths, hasSimplified, isStale, severity, similar, typeName, typeOf } from './classify.js';
import { COUNTRIES, toTraditional } from './geo.js';
import { googleNews, parseBing } from './news.js';
import { cache, get } from './util.js';

const CITIES = JSON.parse(readFileSync(new URL('../public/cities.json', import.meta.url)));
const TOWNS = JSON.parse(readFileSync(new URL('../data/towns.json', import.meta.url)));
const store = cache(12 * 60e3, 2);
const MAJOR = 6;
const SHORT = { HK: '香港', MO: '澳門' };

// 中文標題裡的簡稱。單字簡稱（美、日、俄…）只在固定搭配才算，避免誤判。
const ALIAS = {
  US: '美軍|美方|美國|川普|白宮|五角大廈|華府|美空襲|加州|德州|佛州|佛羅里達|夏威夷|阿拉斯加|德克薩斯', CN: '中國|大陸|陸媒|習近平|中方|山西|四川|雲南|廣東|河南|河北|山東|甘肅|青海|新疆|西藏|福建|浙江|江蘇|湖南|湖北|陝西|貴州|廣西|海南',
  JP: '日本|日媒|北海道|東北外海|能登|九州|沖繩', KR: '南韓|韓國|韓媒', KP: '北韓|朝鮮|金正恩', RU: '俄羅斯|俄國|俄軍|俄方|普丁|普亭|克里姆林', UA: '烏克蘭|烏軍|澤倫斯基|烏東|克里米亞',
  IL: '以色列|以軍|內唐亞胡|納坦雅胡|尼坦雅胡', PS: '加薩|加沙|巴勒斯坦|哈瑪斯|約旦河西岸', LB: '黎巴嫩|真主黨', IR: '伊朗|荷莫茲', IQ: '伊拉克', SY: '敘利亞', YE: '葉門|胡塞|青年運動', SA: '沙烏地|沙特', TR: '土耳其', AE: '阿聯|阿拉伯聯合大公國',
  IN: '印度(?!尼|洋)', PK: '巴基斯坦', ID: '印尼|印度尼西亞|峇里島|巴里島|爪哇|蘇門答臘|蘇拉威西', PH: '菲律賓|呂宋|民答那峨', VN: '越南', TH: '泰國', MM: '緬甸', KH: '柬埔寨', MY: '馬來西亞|大馬', NP: '尼泊爾', AF: '阿富汗|塔利班', BD: '孟加拉(?!灣)', LK: '斯里蘭卡',
  GB: '英國|英媒|蘇格蘭|威爾斯', FR: '法國|馬克宏', DE: '德國', IT: '義大利|意大利|西西里', ES: '西班牙', PT: '葡萄牙', GR: '希臘', PL: '波蘭', NL: '荷蘭', CH: '瑞士', SE: '瑞典', NO: '挪威', DK: '丹麥', GL: '格陵蘭', IS: '冰島', HU: '匈牙利', RO: '羅馬尼亞', RS: '塞爾維亞',
  CU: '古巴', VE: '委內瑞拉|馬杜洛', MX: '墨西哥', BR: '巴西(?!利亞)', AR: '阿根廷', CO: '哥倫比亞(?!號|大學|特區)', CL: '智利', PE: '秘魯|祕魯', EC: '厄瓜多', HT: '海地', CA: '加拿大', AU: '澳洲|澳大利亞|新南威爾斯|昆士蘭', NZ: '紐西蘭|新西蘭',
  EG: '埃及', SD: '(?<!南)蘇丹(?!後)', SS: '南蘇丹', ET: '衣索比亞|埃塞俄比亞', NG: '奈及利亞|尼日利亞', CD: '剛果', ZA: '南非', KE: '肯亞', SO: '索馬利亞', LY: '利比亞', MA: '摩洛哥', ML: '馬利(?!歐|蘭|斯|亞)', NE: '尼日(?!利)', TD: '查德', JO: '約旦(?!河)', TW: '台灣|臺灣|全台|宜蘭|花蓮|台東|屏東|嘉義|南投|苗栗|彰化|雲林|基隆|澎湖|金門|馬祖',
};
// 太短或另有常見意思的地名不拿來比對
const SKIP = new Set('北海 長灘 科隆 波多 里昂 阿巴 瓦里 占西 歐文 錦溪 沙加 達曼 新山 利馬 科塔 羅茲 里茲 那牙 聖荷西 聖母 大學 中山 太陽 和平 長安 平安 自由 安順 吉安 高原 永康'.split(' '));
// 首都常代稱政府，和大城市一樣可用；國名比對用完整名稱加簡稱
const TEAM = '(?!隊|球|足|俱樂部|主場|客場|.{0,4}(?:門將|教練|前鋒|後衛|中場))'; // 「桑托斯門將」是球隊，不是地點
const toPlace = ([n, cc, lon, lat, pop]) => ({ re: new RegExp(n.replace(/[市區縣]$/u, (m) => (n.length > 2 ? `${m}?` : m)).replace(/[.*+()[\]\\]/g, '') + TEAM), name: n, cc, lon, lat, level: 'city', rank: n.length * 1000 + pop });
const usable = ([n]) => n.length >= 2 && !SKIP.has(n);
const PLACES = CITIES.filter(usable).map(toPlace).sort((a, b) => b.rank - a.rank);
const LOCAL = [...CITIES, ...TOWNS].filter(usable).map(toPlace);

const CAPITAL = JSON.parse(readFileSync(new URL('../data/capitals.json', import.meta.url)));

/** 已知是哪一國，再從標題與摘要找出最先提到的城市；首都常只是代稱政府或發稿地，不算 */
export function townIn(cc, text) {
  const capital = CAPITAL[cc];
  const towns = LOCAL.filter((p) => p.cc === cc && p.name !== capital);
  const hit = towns.map((p) => ({ p, at: text.search(p.re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at || b.p.name.length - a.p.name.length)[0]?.p;
  // 譯名常差一個字（艾爾祖魯姆、埃爾祖魯姆），四個字以上的地名容許一字不同
  return hit ?? towns.filter((p) => p.name.length >= 4).find((p) => Array.from({ length: Math.max(0, text.length - p.name.length + 1) }, (_, i) => i).some((i) => [...p.name].filter((c, k) => c !== text[i + k]).length === 1)) ?? null;
}
const NATIONS = Object.entries(COUNTRIES).map(([cc, c]) => ({ cc, name: c.zh, lat: c.latlng[0], lon: c.latlng[1], level: 'country', re: new RegExp(ALIAS[cc] ?? c.zh.replace(/[.*+()[\]\\]/g, '')) })).filter((n) => n.name.length >= 2);

/** 從標題找出事件發生地：「在、襲、位於」後面的地名優先，其次是城市，再來是最先提到的國家。 */
export function locateTitle(title) {
  const nations = NATIONS.map((n) => ({ ...n, at: title.search(n.re) })).filter((n) => n.at >= 0).sort((a, b) => a.at - b.at);
  const struck = nations.find((n) => /(空襲|突襲|轟炸|攻擊|襲擊|入侵|制裁|打擊|砲擊|炮擊)$/.test(title.slice(0, n.at)));
  const city = PLACES.find((p) => p.re.test(title) && (!nations.length || nations.some((n) => n.cc === p.cc)));
  if (city && (!struck || struck.cc === city.cc)) return city;
  return struck ?? nations[0] ?? null;
}

const nearest = (lon, lat) => CITIES.map(([name, cc, x, y]) => ({ name, cc, d: Math.hypot((((x - lon + 540) % 360) - 180) * Math.cos((lat * Math.PI) / 180), y - lat) * 111 })).sort((a, b) => a.d - b.d)[0];

async function quakes() {
  const { features } = await get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson', { timeout: 9000 });
  return features.filter((f) => f.properties.mag >= 5.5 || f.properties.sig >= 600).slice(0, 8).map((f) => {
    const [lon, lat, depth] = f.geometry.coordinates; const near = nearest(lon, lat); const mag = f.properties.mag.toFixed(1);
    const where = near.d < 1500 ? `${COUNTRIES[near.cc]?.zh ?? ''}${near.name}外約 ${Math.round(near.d / 10) * 10} 公里` : '外海';
    const title = `規模 ${mag} 地震，${where}，深度 ${Math.round(depth)} 公里`;
    return { type: 'quake', title, cc: near.cc, name: near.d < 1500 ? near.name : '外海', lon, lat, level: 'state', score: 3 + (f.properties.mag - 5) * 2.4 + (f.properties.tsunami ? 0.8 : 0), time: f.properties.time, sources: 1, articles: [{ title, source: 'USGS 美國地質調查所', url: f.properties.url, time: f.properties.time }] };
  });
}

const BING = ['罹難', '強震 地震', '空襲 飛彈', '洪水 災情', '颱風 颶風 暴雪', '爆炸 死亡', '國際 大火', '國際 槍擊', '總統 國際 緊急', '國際 抗議'];
async function headlines() {
  const jobs = [
    googleNews('https://news.google.com/rss/headlines/section/topic/WORLD?hl=zh-TW&gl=TW&ceid=TW:zh-Hant'),
    ...BING.map((q) => get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=zh-TW&qft=${encodeURIComponent('interval="7"')}`, { type: 'text' }).then(parseBing)),
  ];
  const res = await Promise.allSettled(jobs);
  res.forEach((r) => r.status === 'rejected' && console.error('世界快報來源失敗：', r.reason.message));
  return res.flatMap((r) => r.value ?? []);
}

const REGIONS = [{ cc: 'US', re: /東岸|東北部/, name: '東岸', lon: -76, lat: 39.5, level: 'country' }, { cc: 'US', re: /西岸/, name: '西岸', lon: -121, lat: 38, level: 'country' }];

/** 把同一地點、同一類型或標題相近的報導歸成一件事 */
export function group(articles, now = Date.now()) {
  const out = [];
  for (const raw of articles.filter((a) => a.title && a.url && a.time > now - 36 * 3600e3 && a.time < now + 3600e3).sort((a, b) => b.time - a.time)) {
    const a = { ...raw, title: hasSimplified(raw.title) ? toTraditional(raw.title, 'CN') : raw.title };
    const dead = deaths(a.title);
    if (isStale(a.title)) continue;
    const at = locateTitle(a.title);
    if (!at) continue;
    const type = typeOf(a.title);
    const same = out.find((e) => e.cc === at.cc && ((e.type === type && type !== 'news' && type !== 'politics') || e.articles.some((o) => similar(o.title, a.title) > 0.32 || (dead >= 3 && deaths(o.title) === dead))));
    if (same) {
      if (!same.articles.some((o) => similar(o.title, a.title) > 0.85)) same.articles.push(a);
      if (at.level === 'city' && same.level === 'country') Object.assign(same, { name: at.name, lon: at.lon, lat: at.lat, level: at.level });
    } else out.push({ type, cc: at.cc, name: at.name, lon: at.lon, lat: at.lat, level: at.level, articles: [a] });
  }
  return out.map((e) => {
    const sources = new Set(e.articles.map((a) => a.source)).size;
    // 代表標題取最嚴重的那則
    const common = (a) => e.articles.reduce((n, o) => n + similar(a.title, o.title), 0) / e.articles.length; // 同分時取最能代表整件事的
    const best = e.articles.map((a) => ({ a, s: severity(a.title, sources), c: common(a) })).sort((x, y) => y.s - x.s || y.c - x.c)[0];
    const physical = !['politics', 'news', 'health'].includes(typeOf(best.a.title));
    const summary = (a) => (hasSimplified(a.summary ?? '') ? toTraditional(a.summary, 'CN') : a.summary ?? '');
    const area = REGIONS.find((r) => r.cc === e.cc && r.re.test(best.a.title));
    // 標題寫的地點比摘要可靠；摘要常先提到出發地或發稿地
    const town = area && physical ? area : physical && e.level === 'country' ? townIn(e.cc, best.a.title) ?? townIn(e.cc, e.articles.map((a) => a.title).join('　')) ?? townIn(e.cc, e.articles.map(summary).join('　')) : null;
    if (town) Object.assign(e, { name: town.name, lon: town.lon, lat: town.lat, level: town.level });
    return { ...e, type: typeOf(best.a.title), title: best.a.title, score: best.s, time: e.articles[0].time, sources };
  });
}

export function worldEvents() {
  return store('all', async () => {
    const now = Date.now();
    const [news, shakes] = await Promise.all([headlines(), quakes().catch((e) => { console.error('地震資料失敗：', e.message); return []; })]);
    if (!news.length && !shakes.length) throw new Error('世界快報目前連不上，請稍後再試');
    const grouped = group(news, now);
    // 新聞已經報導的地震，改用 USGS 的精確位置
    for (const q of shakes) {
      const hit = grouped.find((e) => e.type === 'quake' && e.cc === q.cc);
      if (hit) Object.assign(hit, { lon: q.lon, lat: q.lat, score: Math.max(hit.score, q.score), articles: [...hit.articles, ...q.articles] }); else grouped.push(q);
    }
    const events = grouped.sort((a, b) => b.score - a.score).slice(0, 32).map((e, i) => ({
      id: `${e.cc}-${e.type}-${e.name}`, type: e.type, typeName: typeName(e.type), title: e.title, cc: e.cc, country: SHORT[e.cc] ?? COUNTRIES[e.cc]?.zh ?? '', name: e.name, level: e.level,
      lon: e.lon, lat: e.lat, time: e.time, sources: e.sources, major: e.score >= MAJOR && i < 12, score: Math.round(e.score * 10) / 10,
      articles: e.articles.slice(0, 5).map(({ title, source, url, time, image, summary }) => ({ title, source, url, time, image, summary })),
    }));
    return { updated: now, events };
  }, (v) => (v.events.length ? 12 * 60e3 : 60e3));
}
