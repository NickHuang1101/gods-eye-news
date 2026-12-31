import * as maplibregl from '/vendor/maplibre-gl.mjs';
import { addGame } from '/game.js';
import { addRelief, legend } from '/relief.js';
import { resume, watchVersion } from '/update.js';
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

// 風格與日夜。「當地時間」會看目前選的地點現在是白天還是晚上，沒選地點時看這台電腦的時間。
const saved = (k, ok, or) => { const v = localStorage.getItem(k); return ok(v) ? v : or; };
let theme = saved('theme', (v) => Object.hasOwn(THEMES, v ?? ''), 'quest');
let light = saved('light', (v) => ['day', 'night', 'auto'].includes(v), 'auto');
let placeTz;
let ready = false;

function refresh() {
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: placeTz, hour: '2-digit', hourCycle: 'h23' }).format(Date.now());
  const mode = light === 'auto' ? (hour >= 6 && hour < 18 ? 'day' : 'night') : light;
  const look = THEMES[theme][mode];
  if (ready) applyTheme(map, { ...look, night: mode === 'night' });
  $('legend').innerHTML = legend({ ...look, night: mode === 'night' });
  for (const b of document.querySelectorAll('#look button')) b.setAttribute('aria-pressed', String([theme, light].includes(b.value)));
}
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
$('lights').append(choice('day', '白天'), choice('night', '夜晚'), choice('auto', '當地時間'));
refresh();
setInterval(() => light === 'auto' && refresh(), 5 * 60e3);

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
  addGame(map, 'borders');
  addRelief(maplibregl, map, labels);
  ready = true;
  refresh();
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
async function open(params, at = null) {
  opened = [params, at && { lng: at.lng, lat: at.lat }];
  current?.abort();
  const ctl = current = new AbortController();
  $('panel').hidden = false;
  document.body.classList.add('panel-open');
  $('crumbs').replaceChildren();
  $('title').textContent = '定位中…';
  $('when').textContent = '';
  $('list').replaceChildren(...Array.from({ length: 6 }, () => el('div', { className: 'wait' })));
  const spot = at ?? (params.lat !== undefined ? { lng: params.lon, lat: params.lat } : null);
  if (spot) marker.setLngLat(spot).addTo(map); else marker.remove();
  try {
    const { place } = await api('place', params, ctl.signal);
    if (!place) {
      $('title').textContent = '這裡沒有地名';
      $('list').replaceChildren(el('p', { className: 'msg', textContent: '可能是海上或無人區，請點陸地上的地點。' }));
      return;
    }
    renderPlace(place, params);
    const news = await api('news', params, ctl.signal);
    renderNews(news, place);
  } catch (e) {
    if (ctl.signal.aborted) return;
    if ($('title').textContent === '定位中…') $('title').textContent = '無法讀取';
    $('list').replaceChildren(
      el('p', { className: 'msg', textContent: `讀取失敗：${e.message}` }),
      el('button', { type: 'button', textContent: '再試一次', style: 'background:var(--line);border:0;border-radius:6px;padding:8px 16px;cursor:pointer', onclick: () => open(params, at) }),
    );
  }
}

function renderPlace(place, params) {
  const now = place.chain.at(-1);
  $('title').textContent = now.zh;
  $('when').textContent = `${now.native !== now.zh ? `${now.native}　` : ''}當地時間 ${new Intl.DateTimeFormat('zh-TW', { timeZone: place.tz, dateStyle: 'long', timeStyle: 'short' }).format(Date.now())}`;
  placeTz = place.tz;
  refresh();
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
  const card = (a) => {
    const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener noreferrer' });
    const same = a.titleZh === a.title;
    const full = a.direct && !same ? `https://translate.google.com/translate?sl=auto&tl=zh-TW&u=${encodeURIComponent(a.url)}` : a.url;
    const img = a.image && el('img', { src: a.image, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
    img?.addEventListener('error', () => img.remove());
    return el('article', {},
      img,
      el('h4', {}, link(full, a.titleZh ?? a.title)),
      a.summary ? el('p', { textContent: a.summaryZh ?? a.summary }) : null,
      a.titleZh && a.titleZh !== a.title ? el('p', { className: 'orig', textContent: `原標題：${a.title}` }) : null,
      el('p', { className: 'meta' }, `${a.source || '來源不明'}　${time.format(a.time)}${a.titleZh ? '' : '　未翻譯'}`,
        a.direct && !same ? link(full, '全文中譯') : null, link(a.url, '原文')),
    );
  };
  const today = news.articles.filter((a) => a.today);
  const before = news.articles.filter((a) => !a.today);
  const out = [];
  if (news.untranslated) out.push(el('p', { className: 'warn', textContent: `翻譯服務暫時沒有回應，有 ${news.untranslated} 則先顯示原文。` }));
  if (news.failed.length) out.push(el('p', { className: 'warn', textContent: `${news.failed.join('、')}暫時連不上，結果可能不完整。` }));
  if (today.length) out.push(el('h3', { textContent: `今天，${today.length} 則` }), ...today.map(card));
  else out.push(el('p', { className: 'msg', textContent: `${place.chain.at(-1).zh}今天還沒有找到新聞。${place.chain.length > 1 ? '可以點上方的地名，看範圍更大的新聞。' : ''}` }));
  if (before.length) out.push(el('h3', { textContent: `昨天，過去 24 小時內，${before.length} 則` }), ...before.map(card));
  $('list').replaceChildren(...out);
  $('list').scrollTop = 0;
}

$('close').onclick = () => {
  opened = null;
  current?.abort();
  $('panel').hidden = true;
  document.body.classList.remove('panel-open');
  marker.remove();
  placeTz = undefined;
  refresh();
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
