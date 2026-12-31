// 讓世界活起來：雲、船、飛機，以及重大事件的現場效果。畫在地圖上方的透明畫布，不擋點擊。
import { sheet } from '/game.js';

const ROUTES = [ // 主要航線的轉折點（經度, 緯度）
  [[121.9, 31], [122.5, 26], [118, 21], [110, 9], [104.5, 1.3], [97, 6], [80, 5.3], [60, 12], [50, 12.5], [43.3, 12.5], [38, 20], [32.6, 29.5]],
  [[32.3, 31.6], [20, 35], [10, 37.6], [-5.6, 35.9], [-10, 38], [-9.6, 44], [-5, 48.8], [2, 51.2], [4, 52]],
  [[140, 34.8], [160, 41], [180, 45], [200, 46], [220, 42], [237.5, 37.7]], [[122.2, 30.5], [135, 30], [160, 33], [200, 30], [241.5, 33.6]],
  [[-74, 40.4], [-60, 41.5], [-40, 45], [-20, 48.5], [-6, 49.3], [1.5, 50.9]], [[-79.9, 9.4], [-75, 17], [-74, 25], [-74.5, 35], [-74, 40.3]],
  [[-43, -23.3], [-35, -15], [-28, 5], [-20, 25], [-11, 40], [-6, 48.6]], [[18, -34.5], [5, -20], [-15, 5], [-19, 20], [-11, 37]],
  [[151.6, -34], [155, -25], [155, -12], [150, 5], [138, 25], [139.8, 34.5]], [[56.8, 25.5], [62, 20], [72, 10], [80, 5.2], [96, 5.8]], [[-71.8, -33], [-82, -15], [-83, 0], [-79.7, 8.5]],
];
const HUBS = { tpe: [121.2, 25.1], nrt: [140.4, 35.8], sin: [104, 1.4], dxb: [55.4, 25.3], lhr: [-0.5, 51.5], jfk: [-73.8, 40.6], lax: [-118.4, 33.9], syd: [151.2, -33.9], fra: [8.6, 50], gru: [-46.5, -23.4], jnb: [28.2, -26.1], del: [77.1, 28.6], sfo: [-122.4, 37.6], pek: [116.6, 40], mex: [-99, 19.4], cai: [31.4, 30.1] };
const FLIGHTS = 'tpe-nrt tpe-sin nrt-sfo lhr-jfk dxb-lhr sin-syd pek-fra jfk-gru del-dxb lax-jfk jnb-dxb fra-cai mex-lax gru-lhr nrt-sin syd-lax tpe-lax'.split(' ').map((s) => s.split('-').map((k) => HUBS[k]));

const rand = (n) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };
/** 蓬鬆的卡通雲：先畫一層淡藍陰影，再疊白色圓球 */
const puff = Object.assign(document.createElement('canvas'), { width: 360, height: 200 });
function drawPuff(white, shade) {
  const g = puff.getContext('2d'); g.clearRect(0, 0, 360, 200);
  const balls = [[70, 130, 42], [120, 98, 54], [185, 78, 64], [248, 104, 52], [296, 134, 38], [150, 136, 46], [215, 138, 48]];
  for (const [dy, c] of [[9, shade], [0, white]]) { g.fillStyle = c; for (const [x, y, r] of balls) { g.beginPath(); g.arc(x, y + dy, r, 0, 6.3); g.fill(); } }
  g.fillStyle = shade; g.globalAlpha = 0.45; for (const [x, y, r] of [[150, 118, 18], [232, 122, 16], [98, 136, 13]]) { g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.6, 0, 0, 6.3); g.fill(); } g.globalAlpha = 1;
}
// 海上與天空的小東西：[圖案, 經度, 緯度, 漂動範圍]
const SEA = [['duck', 153, 24, 3], ['serpent', -38, 12, 4], ['whale', -45, 47, 4], ['whale', 88, -28, 4], ['turtle', -125, -8, 4], ['turtle', 170, 3, 3], ['duck', -30, -18, 3], ['serpent', 170, -45, 4], ['berg', -50, -61, 1], ['berg', 60, -62, 1], ['berg', 150, -60, 1], ['berg', -10, 74, 1], ['whale', -150, 38, 4]];
const SKY = [['balloon', -48, 28, 9], ['balloon', 65, 8, 9], ['balloon', 10, -32, 9], ['balloon', 160, 44, 9], ['balloon', -95, -20, 9]];

export function addLife(map) {
  const canvas = Object.assign(document.createElement('canvas'), { id: 'life' });
  map.getCanvas().after(canvas);
  const g = canvas.getContext('2d');
  let on = true; let events = []; let raf = 0; let last = 0; let tone = ''; let art = null; let set = '';
  const clouds = Array.from({ length: 13 }, (_, i) => ({ lon: rand(i) * 360 - 180, lat: (rand(i + 50) - 0.42) * 120, v: 0.35 + rand(i + 9) * 0.3, s: 0.45 + rand(i + 20) * 0.45 }));
  const ships = ROUTES.flatMap((r, i) => [0, 0.5].map((o) => ({ r, o: (rand(i) + o) % 1, back: (i + o * 2) % 2 })));

  const near = (lon) => { const c = map.getCenter().lng; return c + ((((lon - c + 180) % 360) + 360) % 360) - 180; };
  const put = (lon, lat) => map.project([lon, Math.max(-85, Math.min(85, lat))]);
  const at = (lon, lat) => put(near(lon), lat);
  const inside = (p, m = 80) => p.x > -m && p.y > -m && p.x < canvas.clientWidth + m && p.y < canvas.clientHeight + m;
  const along = (r, t) => { const x = t * (r.length - 1); const i = Math.min(r.length - 2, Math.floor(x)); const f = x - i; return [r[i][0] + (r[i + 1][0] - r[i][0]) * f, r[i][1] + (r[i + 1][1] - r[i][1]) * f]; };

  function toy(name, x, y, k, flip = 1, tilt = 0) {
    const r = art?.index[`toy-${name}`]; if (!r) return;
    const w = (r[2] / 2) * k; const h = (r[3] / 2) * k; g.save(); g.translate(x, y); g.scale(flip, 1); g.rotate(tilt); g.drawImage(art.image, ...r, -w / 2, -h * 0.8, w, h); g.restore();
  }
  const ripple = (x, y, now, k) => { const q = (((now / 2600) % 1) + 1) % 1; g.strokeStyle = `rgba(255,255,255,${0.8 * (1 - q)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + 2, (12 + q * 14) * k, (4 + q * 5) * k, 0, 0, 6.3); g.stroke(); };
  function plane(p, angle, k) {
    g.save(); g.fillStyle = 'rgba(20,40,60,.2)'; g.translate(p.x + 6, p.y + 24 * k); g.rotate(angle); g.scale(k, k * 0.8); body(); g.restore();
    g.save(); g.translate(p.x, p.y); g.rotate(angle); g.scale(k, k);
    const t = g.createLinearGradient(-60, 0, -6, 0); t.addColorStop(0, 'rgba(255,255,255,0)'); t.addColorStop(1, 'rgba(255,255,255,.8)'); g.fillStyle = t; g.fillRect(-60, -1, 54, 2);
    g.fillStyle = '#fff'; g.strokeStyle = '#4b6580'; g.lineWidth = 0.8; body(true); g.restore();
  }
  function body(line) {
    g.beginPath(); g.moveTo(11, 0); g.quadraticCurveTo(8, -2, 3, -2); g.lineTo(-3, -11); g.lineTo(-6, -11); g.lineTo(-3, -2); g.lineTo(-8, -1.6); g.lineTo(-10.5, -5); g.lineTo(-12, -5); g.lineTo(-10.5, 0);
    g.lineTo(-12, 5); g.lineTo(-10.5, 5); g.lineTo(-8, 1.6); g.lineTo(-3, 2); g.lineTo(-6, 11); g.lineTo(-3, 11); g.lineTo(3, 2); g.quadraticCurveTo(8, 2, 11, 0); g.closePath(); g.fill(); if (line) g.stroke();
  }
  const ring = (p, r, color, w = 2) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.62, 0, 0, 6.3); g.stroke(); };
  const smoke = (p, now, seed, dark, hot) => {
    for (let i = 0; i < 7; i++) {
      const t = (now / 3800 + i / 7 + seed) % 1; const r = 3 + t * 13; const x = p.x + Math.sin(i * 2 + t * 3) * 5 + t * 16; const y = p.y - t * 52;
      g.fillStyle = `rgba(${dark},${0.42 * (1 - t) * Math.min(1, t * 6)})`; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    if (hot) for (let i = 0; i < 5; i++) { const f = Math.sin(now / 90 + i * 2 + seed) * 2; g.fillStyle = ['#ff7a2e', '#ffb23e', '#ffe07a'][i % 3]; g.beginPath(); g.ellipse(p.x - 8 + i * 4, p.y - 4 - f, 3, 6 + f, 0, 0, 6.3); g.fill(); }
  };
  function scene(e, p, now, i) {
    const t = (now / 2400 + i * 0.37) % 1; const seed = rand(i);
    if (e.type === 'quake') { const j = Math.sin(now / 45) * 2 * (1 - t); for (const o of [0, 0.33, 0.66]) { const q = (t + o) % 1; ring({ x: p.x + j, y: p.y }, 6 + q * 52, `rgba(196,74,30,${0.8 * (1 - q)})`, 3); } }
    else if (e.type === 'storm') { g.save(); g.translate(p.x, p.y); g.scale(1, 0.62); g.rotate(now / 700); for (let a = 0; a < 3; a++) { g.rotate(2.094); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < 16; k++) { const r = 6 + k * 2.1; const b = k * 0.17; g.lineTo(Math.cos(b) * r, Math.sin(b) * r); } g.stroke(); } g.restore(); }
    else if (e.type === 'flood') for (const o of [0, 0.5]) { const q = (t + o) % 1; ring(p, 8 + q * 36, `rgba(45,130,215,${0.85 * (1 - q)})`, 4); }
    else if (e.type === 'fire' || e.type === 'volcano') smoke(p, now, seed, '90,84,90', true);
    else if (e.type === 'war' || e.type === 'attack') {
      smoke({ x: p.x + 12, y: p.y }, now, seed, '96,90,96', false);
      for (let k = 0; k < 3; k++) { const q = (now / 1500 + k * 0.33 + seed) % 1; if (q > 0.35) continue; const x = p.x + (rand(k + Math.floor(now / 1500 + k * 0.33 + seed)) - 0.5) * 56; const y = p.y + (rand(k * 7) - 0.5) * 22; const r = 5 + q * 32; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(255,240,170,${1 - q * 2.6})`); f.addColorStop(0.5, `rgba(255,140,50,${0.8 - q * 2})`); f.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    } else ring(p, 8 + t * 34, `rgba(214,60,34,${0.75 * (1 - t)})`, 3);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    last = now;
    const dpr = Math.min(1.5, devicePixelRatio); const w = map.getContainer().clientWidth; const h = map.getContainer().clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const z = map.getZoom(); const s = now / 1000;
    events.forEach((e, i) => { const p = at(e.lon, e.lat); if (inside(p)) scene(e, p, now, i); });
    if (z < 7) {
      const k = 0.62 + z * 0.09;
      g.lineCap = 'round'; g.lineWidth = 3.2 * k; g.strokeStyle = 'rgba(255,255,255,.95)'; g.setLineDash([9 * k, 10 * k]); g.lineDashOffset = -s * 7;
      const planes = FLIGHTS.map(([a, b], i) => {
        const from = near(a[0]); let to = b[0]; while (to - from > 180) to -= 360; while (to - from < -180) to += 360;
        const lift = Math.min(16, Math.abs(to - from) * 0.16); const pos = (x) => put(from + (to - from) * x, a[1] + (b[1] - a[1]) * x + Math.sin(x * Math.PI) * lift);
        if (i < 9) { g.beginPath(); for (let j = 0; j <= 26; j++) { const p = pos(j / 26); if (j) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); } g.stroke(); } // 旅行路線
        return pos;
      });
      g.setLineDash([]);
      for (const [name, lon, lat, d] of SEA) { const p = at(lon + Math.sin(s / 14 + lat) * d, lat + Math.cos(s / 19 + lon) * d * 0.3); if (inside(p)) { ripple(p.x, p.y, now + lon * 90, k); toy(name, p.x, p.y + Math.sin(s * 1.7 + lon) * 2.5, k * 0.95, Math.cos(s / 14 + lat) > 0 ? 1 : -1, name === 'berg' ? 0 : Math.sin(s * 1.3 + lat) * 0.06); } }
      ships.forEach(({ r, o, back }, i) => { if (i % 2 && z < 2.6) return; let t = (o + s * 0.0016) % 1; if (back) t = 1 - t; const p = at(...along(r, t)); if (!inside(p)) return; const q = at(...along(r, Math.min(1, t + 0.004))); ripple(p.x, p.y, now + i * 400, k * 0.8); toy(i % 3 ? 'boat' : 'cargo', p.x, p.y + Math.sin(now / 500 + i) * 1.5, k * 0.72, (q.x >= p.x) === !back ? 1 : -1, Math.sin(now / 700 + i) * 0.05); });
      planes.forEach((pos, i) => { if (i % 2 && z < 2.6) return; const t = (rand(i) + s * 0.007) % 2; const f = t < 1 ? t : 2 - t; const p = pos(f); if (!inside(p)) return; const q = pos(f + (t < 1 ? 0.01 : -0.01)); plane(p, Math.atan2(q.y - p.y, q.x - p.x), k); });
      for (const [name, lon, lat, d] of SKY) { const p = at(lon + Math.sin(s / 30 + lon) * d, lat + Math.cos(s / 24 + lat) * d * 0.4); if (!inside(p, 120)) continue; g.fillStyle = 'rgba(20,50,90,.16)'; g.beginPath(); g.ellipse(p.x + 8, p.y + 34 * k, 13 * k, 5 * k, 0, 0, 6.3); g.fill(); toy(name, p.x, p.y + Math.sin(s + lon) * 4, k * 1.15); }
    }
    const cloud = (x, y, W, a) => { g.globalAlpha = a; g.drawImage(puff, x - W / 2, y - W * 0.28, W, W * 0.556); g.globalAlpha = 1; };
    if (z < 6) for (const q of clouds) { const p = at(q.lon + s * q.v, q.lat); if (inside(p, 160)) { const W = 84 * q.s * (0.7 + z * 0.16); g.globalAlpha = 0.1; g.fillStyle = '#123a6a'; g.beginPath(); g.ellipse(p.x + 10, p.y + W * 0.42, W * 0.36, W * 0.1, 0, 0, 6.3); g.fill(); cloud(p.x, p.y, W, 0.92 * Math.min(1, (6 - z) / 2)); } }
    if (z < 5) { // 看世界時，畫面四周圍一圈雲
      const fade = Math.min(1, (5 - z) / 1.4); const slide = (1 - fade) * 90; const n = Math.ceil(w / 150); const m = Math.ceil(h / 130);
      for (let i = 0; i <= n; i++) { const wob = Math.sin(s / 5 + i * 1.7) * 7; const W = 210 + rand(i) * 110; cloud(i * (w / n) + wob, -34 + rand(i + 4) * 26 - slide, W, fade); cloud(i * (w / n) - wob, h + 34 - rand(i + 14) * 26 + slide, W, fade); }
      for (let i = 1; i < m; i++) { const wob = Math.sin(s / 6 + i * 2.1) * 6; const W = 190 + rand(i + 30) * 90; cloud(-46 + rand(i + 5) * 26 - slide, i * (h / m) + wob, W, fade); cloud(w + 46 - rand(i + 25) * 26 + slide, i * (h / m) - wob, W, fade); }
    }
  }
  const run = () => { cancelAnimationFrame(raf); raf = 0; if (on && !document.hidden) raf = requestAnimationFrame(frame); else if (!document.hidden) { last = -1e9; frame(still); cancelAnimationFrame(raf); } };
  const still = 40000; // 動態關閉時停在同一個畫面，只跟著地圖移動
  map.on('move', () => { if (!on) run(); });
  addEventListener('resize', () => { if (!on) run(); });
  document.addEventListener('visibilitychange', run);
  return {
    set(next) { on = next; run(); },
    events(list) { events = list; },
    look({ night, game }) {
      const next = game?.set ?? 'travel'; if (next !== set) { set = next; sheet(next).then((x) => { art = x; if (!on) run(); }, () => {}); }
      if (tone !== String(night)) { tone = String(night); drawPuff(night ? '#dfe3ff' : '#ffffff', night ? '#aab4ee' : '#cfe8fb'); if (!on) run(); }
    },
  };
}
