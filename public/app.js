import * as maplibregl from '/vendor/maplibre-gl.mjs';
import { addGame } from '/game.js';
import { addRelief, legend } from '/relief.js';
import { resume, watchVersion } from '/update.js';
import { addLife } from '/life.js';
import { addSun, altitude, drawSun, showSun } from '/sun.js';
import { addWorld, eventCard } from '/world.js';
import { THEMES, applyTheme } from '/themes.js';

const $ = (id) => document.getElementById(id);
const LEVEL_ZH = { country: '國家', state: '省／州', city: '城市', district: '行政區' };
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const ZH_NAME = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name:latin'], ['get', 'name']];

const FALLBACK = {
  version: 8, sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#fdf0d2' } }],
};

async function loadStyle() {
  try {
    const r = await fetch(STYLE_URL, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch {
    toast('街道底圖載入失敗，目前只能點選國家。請檢查網路後重新整理。');
    return FALLBACK;
  }
}

const levelAt = (z) => (z < 4 ? 'country' : z < 6.5 ? 'state' : z < 10.5 ? 'city' : 'district');

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

const style = await loadStyle();
const map = new maplibregl.Map({
  container: 'map', style, center: [112, 22], zoom: 2.4, pitch: 48, ...resume?.view, maxPitch: 70, minZoom: 1.2,
  attributionControl: { compact: true, customAttribution: '地名 © OpenStreetMap 貢獻者' },
});
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
const marker = new maplibregl.Marker({ color: '#e23b2e' });
let picked = '';

// 風格與日夜
const saved = (k, ok, or) => { const v = localStorage.getItem(k); return ok(v) ? v : or; };
let theme = saved('theme', (v) => Object.hasOwn(THEMES, v ?? ''), 'realm');
let light = saved('light', (v) => ['day', 'night', 'auto'].includes(v), 'auto');
let ready = false;

function refresh() {
  // 「即時晝夜」：看世界時疊上真正的日夜分界；拉近後依畫面中央現在天亮還是天黑
  const c = map.getCenter().wrap();
  const live = light === 'auto' && Boolean(THEMES[theme].day.dusk) && map.getZoom() < 4.6;
  const mode = light !== 'auto' ? light : live || altitude(c.lng, c.lat) > -2 ? 'day' : 'night';
  const key = [theme, mode, live].join();
  if (key === shown) return;
  if (ready) shown = key;
  const look = { ...THEMES[theme][mode], night: mode === 'night', dusk: live };
  if (ready) { applyTheme(map, look); showSun(map, look); life.night(look.night); world?.mini(); }
  $('legend').innerHTML = legend(look);
  for (const b of document.querySelectorAll('#look button')) b.setAttribute('aria-pressed', String([theme, light].includes(b.value)));
}
let shown = '';
const life = addLife(map);
let world;
const choice = (value, textContent) => Object.assign(document.createElement('button'), {
  type: 'button', value, textContent,
  onclick: () => {
    if (value in THEMES) theme = value; else light = value;
    localStorage.setItem('theme', theme);
    localStorage.setItem('light', light);
    refresh();
  },
});
$('styles').append(...Object.entries(THEMES).map(([k, t]) => choice(k, t.name)));
$('lights').append(choice('day', '白天'), choice('night', '夜晚'), choice('auto', '即時晝夜'));
refresh();
$('theme').onclick = () => { const open = $('look').hidden; $('look').hidden = !open; $('theme').setAttribute('aria-expanded', String(open)); };
let moving = localStorage.getItem('motion') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
function setMotion(v) {
  moving = v; localStorage.setItem('motion', v); life.set(v === 'on');
  document.body.classList.toggle('still', v !== 'on');
  $('motion').setAttribute('aria-pressed', String(v === 'on')); $('motion').lastChild.textContent = `動態：${v === 'on' ? '開' : '關'}`;
}
$('motion').onclick = () => setMotion(moving === 'on' ? 'off' : 'on');
setMotion(moving);
setInterval(() => { if (light === 'auto') refresh(); if (ready) drawSun(map); }, 2 * 60e3);
map.on('moveend', () => light === 'auto' && refresh());

map.on('load', () => {
  // 立體圖層要蓋住道路和路名，只讓地名浮在最上面
  const places = map.getStyle().layers.filter((l) => l.type === 'symbol' && l['source-layer'] === 'place');
  for (const l of places) {
    map.moveLayer(l.id);
    map.setLayoutProperty(l.id, 'text-field', ZH_NAME);
    map.setLayoutProperty(l.id, 'icon-image', undefined);
  }
  for (const l of map.getStyle().layers) {
    if (l.type === 'symbol' && l['source-layer'] === 'water_name') map.setLayoutProperty(l.id, 'text-field', ZH_NAME);
  }
  const labels = places[0]?.id;

  map.addSource('countries', { type: 'geojson', data: '/countries.geojson', generateId: true });
  map.addSource('borders', { type: 'geojson', data: '/borders.geojson' });
  map.addLayer({
    id: 'borders', type: 'line', source: 'borders',
    paint: { 'line-width': 1, 'line-opacity': 0.75 },
  }, labels);

  const src = Object.entries(map.getStyle().sources).find(([, s]) => s.type === 'vector')?.[0];
  if (src) {
    for (const l of map.getStyle().layers) {
      if (l['source-layer'] === 'building') map.setLayoutProperty(l.id, 'visibility', 'none');
    }
    map.addLayer({
      id: 'buildings', type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 13,
      paint: {
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 5]],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
      },
    }, labels);
  }
  // 世界與區域視野不畫公路，免得和河流、山脈混在一起
  for (const l of map.getStyle().layers) {
    if (l['source-layer'] === 'transportation') map.setLayerZoomRange(l.id, Math.max(7, l.minzoom ?? 0), Math.max(7.01, l.maxzoom ?? 24));
  }
  for (const l of map.getStyle().layers) if (/glacier|ice_shelf/.test(l.id)) map.setLayerZoomRange(l.id, 0, 24);
  for (const l of map.getStyle().layers) if (l['source-layer'] === 'water_name') map.moveLayer(l.id, labels);
  // 河流和道路要畫在手繪地表上面
  const road = map.getStyle().layers.find((l) => l['source-layer'] === 'transportation')?.id ?? 'borders';
  const rivers = map.getStyle().layers.filter((l) => l['source-layer'] === 'waterway' && l.type === 'line').map((l) => l.id);
  for (const id of rivers) map.moveLayer(id, road);
  addGame(map, 'borders', map.getStyle().layers.find((l) => l['source-layer'] === 'water_name')?.id ?? labels, rivers[0] ?? road);
  addSun(map, 'borders');
  addRelief(maplibregl, map, labels);
  ready = true;
  refresh();
  world = addWorld({ map, Marker: maplibregl.Marker, life, openEvent: (e) => (e.level === 'city' && e.type !== 'quake' ? open({ lat: e.lat, lon: e.lon, level: 'city' }, null, e) : open({ cc: e.cc }, { lng: e.lon, lat: e.lat }, e)) });
  document.body.dataset.ready = '1';
  if (resume?.place) open(...resume.place);
});

/** 低縮放時點到的是整個國家。 */
const countryAt = (pt) => (ready && map.getZoom() < 4 ? map.queryRenderedFeatures(pt, { layers: ['land'] })[0] : undefined);

/** 點在城市名稱附近時，直接選那個城市。 */
function labelAt({ x, y }) {
  if (map.getZoom() < 3) return null;
  const hit = map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]])
    .find((f) => f.sourceLayer === 'place' && ['city', 'town'].includes(f.properties.class));
  return hit ? hit.geometry.coordinates : null;
}

let hover = null;
map.on('mousemove', (e) => {
  const id = countryAt(e.point)?.id ?? null;
  map.getCanvas().style.cursor = 'pointer';
  if (id === hover) return;
  if (hover !== null) map.setFeatureState({ source: 'countries', id: hover }, { hover: false });
  if (id !== null) map.setFeatureState({ source: 'countries', id }, { hover: true });
  hover = id;
});

const showMode = () => { $('mode').innerHTML = `點一下看<b>${LEVEL_ZH[levelAt(map.getZoom())]}</b>新聞，放大可以選更小的範圍`; };
map.on('zoom', showMode);
showMode();

map.on('click', (e) => {
  const pt = e.lngLat.wrap();
  const level = levelAt(map.getZoom());
  const city = level === 'district' ? null : labelAt(e.point);
  if (city) return open({ lon: city[0], lat: city[1], level: 'city' });
  const country = countryAt(e.point);
  if (country?.properties.cc) return open({ cc: country.properties.cc }, pt);
  return open({ lat: pt.lat, lon: pt.lng, level });
});

function highlight(cc) {
  picked = cc;
  if (!map.getSource('countries')) return;
  map.removeFeatureState({ source: 'countries' });
  hover = null;
  for (const f of map.querySourceFeatures('countries', { filter: ['==', ['get', 'cc'], cc] })) {
    map.setFeatureState({ source: 'countries', id: f.id }, { picked: true });
  }
}
map.on('moveend', () => picked && highlight(picked));

async function api(path, params, signal) {
  const r = await fetch(`/api/${path}?${new URLSearchParams(params)}`, { signal });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? '發生錯誤');
  return data;
}

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null));
  return n;
};

let current;
let opened = null;
let pinned = null;
const fill = (...nodes) => $('list').replaceChildren(...(pinned ? [eventCard(pinned)] : []), ...nodes);
async function open(params, at = null, event = null) {
  opened = [params, at && { lng: at.lng, lat: at.lat }, event];
  pinned = event;
  current?.abort();
  const ctl = current = new AbortController();
  $('panel').hidden = false;
  document.body.classList.add('panel-open');
  $('crumbs').replaceChildren();
  $('title').textContent = '定位中…';
  $('when').textContent = '';
  fill(...Array.from({ length: 6 }, () => el('div', { className: 'wait' })));
  const spot = at ?? (params.lat !== undefined ? { lng: params.lon, lat: params.lat } : null);
  if (spot) marker.setLngLat(spot).addTo(map); else marker.remove();
  try {
    const { place } = await api('place', params, ctl.signal);
    if (!place) {
      $('title').textContent = '這裡沒有地名';
      fill(el('p', { className: 'msg', textContent: '可能是海上或無人區，請點陸地上的地點。' }));
      return;
    }
    renderPlace(place, params);
    const news = await api('news', params, ctl.signal);
    renderNews(news, place);
    retranslate(news, place, params, ctl);
  } catch (e) {
    if (ctl.signal.aborted) return;
    if ($('title').textContent === '定位中…') $('title').textContent = '無法讀取';
    fill(
      el('p', { className: 'msg', textContent: `讀取失敗：${e.message}` }),
      el('button', { type: 'button', textContent: '再試一次', style: 'background:var(--line);border:0;border-radius:6px;padding:8px 16px;cursor:pointer', onclick: () => open(params, at) }),
    );
  }
}

/** 還有沒翻好的，就在背景再要幾次，翻好直接換上 */
async function retranslate(news, place, params, ctl) {
  for (const pause of [6, 12, 30, 65]) {
    if (!news.untranslated) return;
    await new Promise((r) => { setTimeout(r, pause * 1000); });
    if (ctl.signal.aborted || current !== ctl) return;
    const next = await api('news', params, ctl.signal).catch(() => null);
    if (!next || next.untranslated >= news.untranslated) continue;
    news = next; const at = $('list').scrollTop; renderNews(news, place); $('list').scrollTop = at;
  }
}

function renderPlace(place, params) {
  const now = place.chain.at(-1);
  $('title').textContent = now.zh;
  $('when').textContent = `${now.native !== now.zh ? `${now.native}　` : ''}當地時間 ${new Intl.DateTimeFormat('zh-TW', { timeZone: place.tz, dateStyle: 'long', timeStyle: 'short' }).format(Date.now())}`;
  highlight(place.cc);
  if (params.cc) return;
  $('crumbs').replaceChildren(...place.full.flatMap((c, i) => {
    const b = el('button', { type: 'button', textContent: c.zh, onclick: () => open({ ...params, level: c.level }) });
    if (c === now || c.level === now.level) b.setAttribute('aria-current', 'true');
    return i ? [el('i', { textContent: '›' }), b] : [b];
  }));
}

function renderNews(news, place) {
  const time = new Intl.DateTimeFormat('zh-TW', { timeZone: place.tz, hour: '2-digit', minute: '2-digit', hour12: false });
  const card = (a, kind) => {
    const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener noreferrer' });
    const same = a.titleZh === a.title;
    const full = a.direct && !same ? `https://translate.google.com/translate?sl=auto&tl=zh-TW&u=${encodeURIComponent(a.url)}` : a.url;
    const img = a.image && kind !== 'brief' && el('img', { src: a.image.replace(/&(w|h|c)=\d+/g, '') + (a.image.includes('bing.') ? `&w=${kind === 'lead' ? 800 : 240}&h=${kind === 'lead' ? 400 : 180}&c=14` : ''), alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
    if (img) img.onerror = () => img.remove();
    return el('article', { className: kind },
      img || null,
      el('h4', {}, link(full, a.titleZh ?? a.title)),
      a.summary ? el('p', { textContent: a.summaryZh ?? a.summary }) : null,
      a.titleZh && a.titleZh !== a.title && kind !== 'brief' ? el('p', { className: 'orig', textContent: `原標題：${a.title}` }) : null,
      el('p', { className: 'meta' }, el('b', { textContent: a.topic }), `　${a.source || '來源不明'}${a.also?.length ? `等 ${a.also.length + 1} 家` : ''}　${time.format(a.time)}${a.titleZh ? '' : '　翻譯中'}`,
        a.direct && !same ? link(full, '全文中譯') : null, link(a.url, '原文')),
    );
  };
  const counts = new Map();
  for (const a of news.articles) counts.set(a.topic, (counts.get(a.topic) ?? 0) + 1);
  const topics = [...counts].sort((a, b) => (a[0] === '其他') - (b[0] === '其他') || b[1] - a[1]);
  if (!counts.has(topic)) topic = '';
  const out = [];
  if (news.articles.length) {
    out.push(el('div', { id: 'stats', role: 'group', ariaLabel: '新聞類別' }, ...[['', news.articles.length], ...topics].map(([k, n]) => {
      const b = el('button', { type: 'button', textContent: `${k || '全部'} ${n}`, onclick: () => { topic = k; renderNews(news, place); } });
      b.setAttribute('aria-pressed', String(k === topic));
      return b;
    })));
  }
  if (news.untranslated) out.push(el('p', { className: 'warn', textContent: `還有 ${news.untranslated} 則正在翻譯，好了會自動換成中文。` }));
  if (news.failed.length) out.push(el('p', { className: 'warn', textContent: `${news.failed.join('、')}暫時連不上，結果可能不完整。` }));
  const pickTopic = news.articles.filter((a) => !topic || a.topic === topic);
  const section = (list, title) => {
    // 有圖或摘要的放前面，第一則有圖的當頭條；只有標題的排成精簡清單
    const rich = list.filter((a) => a.summary || a.image); const brief = list.filter((a) => !a.summary && !a.image);
    const lead = rich.find((a) => a.image);
    const order = lead ? [lead, ...rich.filter((a) => a !== lead)] : rich;
    out.push(el('h3', { textContent: `${title}，${list.length} 則` }), ...order.map((a) => card(a, a === lead ? 'lead' : 'rich')));
    if (brief.length && rich.length) out.push(el('h3', { textContent: '更多快訊' }));
    out.push(...brief.map((a) => card(a, 'brief')));
  };
  const today = pickTopic.filter((a) => a.today);
  const before = pickTopic.filter((a) => !a.today);
  if (today.length) section(today, '今天');
  else if (!topic) out.push(el('p', { className: 'msg', textContent: `${place.chain.at(-1).zh}今天還沒有找到新聞。${place.chain.length > 1 ? '可以點上方的地名，看範圍更大的新聞。' : ''}` }));
  if (before.length) section(before, '昨天，過去 24 小時內');
  fill(...out);
  $('list').scrollTop = 0;
}
let topic = '';

$('close').onclick = () => {
  opened = null;
  current?.abort();
  $('panel').hidden = true;
  document.body.classList.remove('panel-open');
  marker.remove();
  highlight('');
};

const ZOOM = { country: 4, state: 6, city: 10, district: 13.5 };
$('search').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q) return;
  const box = $('results');
  const note = (textContent) => box.replaceChildren(el('li', { className: 'note', textContent }));
  box.hidden = false;
  note('搜尋中…');
  try {
    const { results } = await api('search', { q });
    if (!results.length) return note('找不到這個地點，換個寫法試試。');
    box.replaceChildren(...results.map((r) => el('li', {}, el('button', {
      type: 'button', textContent: r.name,
      onclick: () => {
        box.hidden = true;
        map.flyTo({ center: [r.lon, r.lat], zoom: ZOOM[r.level], pitch: 55 });
        open({ lat: r.lat, lon: r.lon, level: r.level });
      },
    }))));
  } catch (err) { note(`搜尋失敗：${err.message}`); }
});
document.addEventListener('click', (e) => { if (!$('search').contains(e.target)) $('results').hidden = true; });

if (location.hash === '#debug') window.__map = map;

watchVersion($('update'), () => ({
  view: { center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() },
  place: opened,
}));
