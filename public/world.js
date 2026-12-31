// 世界快報：把正在發生的事插在地圖上，重大新聞用驚嘆號提醒，並提供快報清單、自動巡視與小地圖。
const ICONS = { // 24x24 的單色圖示
  quake: 'M2 13h4l2-7 3 13 3-10 2 6 1-2h5', volcano: 'M3 20l6-10h6l6 10zM10 6c0-2 2-2 2-4M14 7c0-1 2-1 2-3', war: 'M5 4l12 12M19 4L7 16M4 17l3 3M20 17l-3 3', attack: 'M12 3l2 5 5-2-2 5 5 2-5 2 1 5-5-2-3 4-2-5-5 1 2-5-4-3 5-1-1-5 5 3z',
  storm: 'M12 12a3 3 0 1 1 3-3M12 12a3 3 0 1 0-3 3M15 9c0-4-5-6-9-4M9 15c0 4 5 6 9 4', flood: 'M2 9c3-3 5 3 8 0s5 3 8 0 3 0 4 0M2 16c3-3 5 3 8 0s5 3 8 0 3 0 4 0', fire: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3 3 1-3 0-5 0-8z',
  crash: 'M3 17l5-9 4 5 3-7 6 11M5 21h14', health: 'M12 4v16M4 12h16', politics: 'M4 20h16M6 20v-9M10 20v-9M14 20v-9M18 20v-9M3 10l9-6 9 6z', news: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
};
const COLORS = { quake: '#b4552a', volcano: '#c2402a', war: '#a5281f', attack: '#a5281f', storm: '#3d6fa8', flood: '#2b7fb5', fire: '#d2601c', crash: '#7a4a8c', health: '#2f8a63', politics: '#3f5f9a', news: '#8a6a2c' };
const icon = (type) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', ICONS[type] ?? ICONS.news); s.append(p); return s; };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };
const $ = (id) => document.getElementById(id);
const ago = (t) => { const m = Math.max(1, Math.round((Date.now() - t) / 60e3)); return m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.round(m / 60)} 小時前` : '昨天'; };
const where = (e) => (e.name === e.country || !e.country ? e.name : `${e.country}${e.name}`);

/** 事件摘要卡，放在新聞面板最上面 */
export function eventCard(e) {
  const box = el('section', { className: `pin${e.major ? ' major' : ''}` },
    el('p', { className: 'tag' }, icon(e.type), `${e.major ? '重大新聞' : '世界快報'}　${e.typeName}　${where(e)}`),
    el('h3', { textContent: e.title }));
  const list = el('ul');
  for (const a of e.articles) list.append(el('li', {}, el('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', textContent: a.title }), el('span', { textContent: `${a.source || '來源不明'}　${ago(a.time)}` })));
  box.append(list);
  return box;
}

export function addWorld({ map, Marker, life, openEvent }) {
  let events = []; let markers = []; let tour = 0; let turn = -1; let strip = 0; let known = null;

  function go(e, { read = true, zoom } = {}) {
    map.flyTo({ center: [e.lon, e.lat], zoom: zoom ?? Math.max(map.getZoom(), e.level === 'city' ? 5.6 : 4.4), pitch: 52, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2200, padding: { right: read && innerWidth > 900 ? 420 : 0 } });
    if (read) openEvent(e);
  }

  function pinFor(e) {
    const b = el('button', { type: 'button', className: `ev${e.major ? ' major' : ''}`, title: e.title, onclick: (x) => { x.stopPropagation(); stopTour(); if (e.more && map.getZoom() < 4.5) go(e, { zoom: map.getZoom() + 2 }); else go(e); } });
    b.setAttribute('aria-label', `${e.major ? '重大新聞，' : ''}${where(e)}：${e.title}`);
    b.style.setProperty('--c', COLORS[e.type] ?? COLORS.news);
    if (e.major) b.append(el('i', { className: 'pulse' }), el('i', { className: 'pulse late' }));
    b.append(el('i', { className: 'pole' }), el('span', { className: 'flag' }, icon(e.type)));
    if (e.major) b.append(el('strong'));
    if (e.more) b.append(el('em', { textContent: `+${e.more}` }));
    b.append(el('span', { className: 'tip' }, el('b', { textContent: where(e) }), e.title));
    return b;
  }

  /** 擠在一起的事件只留最重要的一個，其餘用「+數字」表示 */
  function draw() {
    markers.forEach((m) => m.remove());
    const kept = [];
    for (const e of events) {
      const p = map.project([e.lon, e.lat]);
      const hit = kept.find((k) => Math.abs(k.p.x - p.x) < (e.major && k.e.major ? 30 : 42) && Math.abs(k.p.y - p.y) < 40);
      if (hit) hit.more++; else kept.push({ e, p, more: 0 });
    }
    // 南邊的蓋在北邊前面，重大的最上層
    markers = kept.sort((a, b) => a.e.major - b.e.major || a.p.y - b.p.y).map(({ e, more }) => new Marker({ element: pinFor({ ...e, more }), anchor: 'bottom' }).setLngLat([e.lon, e.lat]).addTo(map));
  }
  let from = map.getZoom();
  map.on('moveend', () => { if (Math.abs(map.getZoom() - from) > 0.35) { from = map.getZoom(); draw(); } });

  function say(e) {
    $('strip').hidden = !e;
    if (!e) return;
    $('strip').classList.toggle('major', e.major);
    $('strip').replaceChildren(icon(e.type), el('span', {}, el('b', { textContent: where(e) }), e.title), el('button', { type: 'button', textContent: '去看', onclick: () => { stopTour(); go(e); } }));
  }

  function next() {
    const list = tourList(); if (!list.length) return;
    turn = (turn + 1) % list.length; say(list[turn]);
    if (tour) go(list[turn], { read: false, zoom: list[turn].level === 'city' ? 5 : 3.9 });
  }
  const tourList = () => { const m = events.filter((e) => e.major); return m.length >= 4 ? m : events.slice(0, 10); };
  function beat() { clearInterval(strip); strip = setInterval(() => { if (!document.hidden) next(); }, tour ? 9000 : 7000); }
  function stopTour() { if (!tour) return; tour = 0; showTour(); beat(); }
  function showTour() { $('tour').setAttribute('aria-pressed', String(Boolean(tour))); $('tour').lastChild.textContent = tour ? '巡視中' : '自動巡視'; }
  $('tour').onclick = () => { tour = tour ? 0 : 1; showTour(); if (tour) { $('close').click(); next(); } beat(); };
  for (const type of ['mousedown', 'wheel', 'touchstart']) map.getCanvasContainer().addEventListener(type, stopTour, { passive: true });

  const showFeed = (open) => { $('feed').hidden = !open; $('news').setAttribute('aria-pressed', String(open)); document.body.classList.toggle('feed-open', open); };
  $('news').onclick = () => { const open = $('feed').hidden || !$('panel').hidden; if (!$('panel').hidden) $('close').click(); showFeed(open); };
  $('feed-close').onclick = () => showFeed(false);
  $('home').onclick = () => { stopTour(); $('close').click(); map.flyTo({ center: [112, 22], zoom: 2, pitch: 40, bearing: 0, padding: { right: 0 } }); };

  function renderFeed(updated) {
    const row = (e) => { const b = el('button', { type: 'button', className: e.major ? 'major' : '', onclick: () => { stopTour(); go(e); } }, icon(e.type), el('span', {}, el('b', { textContent: where(e) }), el('small', { textContent: `${e.typeName}　${ago(e.time)}${e.sources > 1 ? `　${e.sources} 家媒體` : ''}` }), e.title)); b.style.setProperty('--c', COLORS[e.type] ?? COLORS.news); return el('li', {}, b); };
    const major = events.filter((e) => e.major); const rest = events.filter((e) => !e.major).sort((a, b) => b.time - a.time);
    $('feed-time').textContent = `更新時間 ${new Intl.DateTimeFormat('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }).format(updated)}，點一則就飛過去看`;
    $('feed-list').replaceChildren(...major.map(row), ...rest.map(row));
    $('count').textContent = major.length; $('count').hidden = !major.length;
  }

  async function load() {
    try {
      const r = await fetch('/api/events'); const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      events = data.events;
      const fresh = known && events.find((e) => e.major && !known.has(e.id));
      known = new Set(events.map((e) => e.id));
      life.events(events.filter((e) => e.major));
      draw(); renderFeed(data.updated); mini();
      if (fresh) { turn = tourList().indexOf(fresh); say(fresh); } else if ($('strip').hidden) next();
    } catch (e) {
      if (!events.length) $('feed-list').replaceChildren(el('li', { className: 'msg', textContent: `世界快報讀取失敗：${e.message}。一分鐘後會再試一次。` }));
      setTimeout(load, 60e3);
    }
  }

  // ---- 小地圖 ----
  const m = $('mini'); const g = m.getContext('2d'); const W = m.width; const H = m.height; const TOP = 0.09; const TALL = 0.62;
  const X = (lon) => ((lon + 180) / 360) * W; const Y = (lat) => (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 - TOP) / TALL) * H;
  const land = new Path2D();
  fetch('/countries.geojson').then((r) => r.json()).then(({ features }) => {
    for (const f of features) for (const poly of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) poly[0].forEach(([lon, lat], i) => (i ? land.lineTo(X(lon), Y(Math.max(-84, Math.min(84, lat)))) : land.moveTo(X(lon), Y(Math.max(-84, Math.min(84, lat))))));
    mini();
  }, () => {});
  function mini() {
    const css = getComputedStyle(document.documentElement); const c = (k) => css.getPropertyValue(k);
    g.fillStyle = c('--sea'); g.fillRect(0, 0, W, H); g.fillStyle = c('--land'); g.fill(land);
    for (const e of [...events].reverse()) { g.fillStyle = e.major ? '#e0341f' : '#c98a1e'; g.beginPath(); g.arc(X(e.lon), Y(e.lat), e.major ? 5 : 3, 0, 6.3); g.fill(); if (e.major) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } }
    const { clientWidth: w, clientHeight: h } = map.getContainer(); const pts = [[0, h * 0.06], [w, h * 0.06], [w, h], [0, h]].map((p) => map.unproject(p));
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.shadowColor = '#0008'; g.shadowBlur = 4;
    for (const o of [-W, 0, W]) { g.beginPath(); pts.forEach((p) => g.lineTo(X(p.lng) + o, Y(Math.max(-84, Math.min(84, p.lat))))); g.closePath(); g.stroke(); }
    g.shadowBlur = 0;
  }
  let wait = 0;
  map.on('move', () => { wait ||= requestAnimationFrame(() => { wait = 0; mini(); }); });
  m.onclick = (e) => { const r = m.getBoundingClientRect(); const y = ((e.clientY - r.top) / r.height) * TALL + TOP; stopTour(); map.flyTo({ center: [((e.clientX - r.left) / r.width) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI] }); };

  setTimeout(() => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 6000); // 先完整顯示資料來源，再收成圖示
  showFeed(innerWidth > 1100 && $('panel').hidden);
  beat(); load(); setInterval(load, 5 * 60e3);
  return { mini };
}
