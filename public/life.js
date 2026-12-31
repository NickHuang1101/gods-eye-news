// 讓世界活起來：雲、船、飛機，以及重大事件的現場效果。畫在地圖上方的透明畫布，不擋點擊。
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
const puff = Object.assign(document.createElement('canvas'), { width: 300, height: 150 });
const drawPuff = (tone) => {
  const g = puff.getContext('2d'); g.clearRect(0, 0, 300, 150);
  for (let i = 0; i < 26; i++) {
    const a = rand(i) * 6.28; const d = Math.sqrt(rand(i + 40)); const x = 150 + Math.cos(a) * d * 95; const y = 78 + Math.sin(a) * d * 32; const r = 20 + rand(i + 80) * 28;
    const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${tone},.3)`); f.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

export function addLife(map) {
  const canvas = Object.assign(document.createElement('canvas'), { id: 'life' });
  map.getCanvas().after(canvas);
  const g = canvas.getContext('2d');
  let on = true; let events = []; let raf = 0; let last = 0; let tone = '';
  const clouds = Array.from({ length: 34 }, (_, i) => ({ lon: rand(i) * 360 - 180, lat: (rand(i + 50) - 0.45) * 125, v: 0.12 + rand(i + 9) * 0.16, s: 0.7 + rand(i + 20) * 0.9, a: 0.35 + rand(i + 31) * 0.4 }));
  const ships = ROUTES.flatMap((r, i) => [0, 0.5].map((o) => ({ r, o: (rand(i) + o) % 1, back: (i + o * 2) % 2 })));

  const near = (lon) => { const c = map.getCenter().lng; return c + ((((lon - c + 180) % 360) + 360) % 360) - 180; };
  const put = (lon, lat) => map.project([lon, Math.max(-85, Math.min(85, lat))]);
  const at = (lon, lat) => put(near(lon), lat);
  const inside = (p, m = 80) => p.x > -m && p.y > -m && p.x < canvas.clientWidth + m && p.y < canvas.clientHeight + m;
  const along = (r, t) => { const x = t * (r.length - 1); const i = Math.min(r.length - 2, Math.floor(x)); const f = x - i; return [r[i][0] + (r[i + 1][0] - r[i][0]) * f, r[i][1] + (r[i + 1][1] - r[i][1]) * f]; };

  function ship(p, dir, now, k) {
    const bob = Math.sin(now / 500 + p.x) * 0.8;
    g.save(); g.translate(p.x, p.y + bob); g.scale(dir * k, k);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-9, 3.5); g.lineTo(-20 - Math.sin(now / 300) * 2, 5.5); g.moveTo(-8, 5); g.lineTo(-15, 8); g.stroke();
    g.fillStyle = '#7b4a2a'; g.beginPath(); g.moveTo(-9, 0); g.lineTo(10, 0); g.lineTo(6.5, 5); g.lineTo(-7, 5); g.closePath(); g.fill();
    g.fillStyle = '#fff6df'; g.strokeStyle = '#7b4a2a'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(0.5, -13); g.quadraticCurveTo(10, -7, 8, -1.5); g.lineTo(0.5, -1.5); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-1, -10); g.quadraticCurveTo(-8, -5, -7.5, -1.5); g.lineTo(-1, -1.5); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#d8452e'; g.fillRect(-0.5, -16, 5, 3); g.restore();
  }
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
      const k = 0.75 + z * 0.09;
      ships.forEach(({ r, o, back }) => { let t = (o + s * 0.0016) % 1; if (back) t = 1 - t; const a = along(r, t); const p = at(...a); if (!inside(p)) return; const q = at(...along(r, Math.min(1, t + 0.004))); ship(p, (q.x >= p.x) === !back ? 1 : -1, now, k); });
      FLIGHTS.forEach(([a, b], i) => {
        const t = (rand(i) + s * 0.007) % 2; const f = t < 1 ? t : 2 - t; const from = near(a[0]); let to = b[0]; while (to - from > 180) to -= 360; while (to - from < -180) to += 360;
        const lift = Math.min(18, Math.abs(to - from) * 0.16); const pos = (x) => put(from + (to - from) * x, a[1] + (b[1] - a[1]) * x + Math.sin(x * Math.PI) * lift);
        const p = pos(f); if (!inside(p)) return; const q = pos(f + (t < 1 ? 0.01 : -0.01));
        plane(p, Math.atan2(q.y - p.y, q.x - p.x), k * 0.85);
      });
    }
    if (z < 9.5) { // 雲霧：拉近時變淡，不遮住地名
      const fade = Math.min(1, Math.max(0, (9.5 - z) / 4)) * 0.85; const grow = 0.8 + z * 0.28; const span = z < 4 ? 360 : 360 / 2 ** (z - 4); const c = map.getCenter();
      for (const q of clouds) {
        const lon = q.lon + s * q.v * (span / 360); const lat = z < 4 ? q.lat : c.lat + q.lat * (span / 360);
        const p = z < 4 ? at(lon, lat) : put(c.lng + ((((lon * (span / 360) - c.lng) % span) + span * 1.5) % span) - span / 2, lat);
        if (!inside(p, 260)) continue;
        const W = 210 * q.s * grow * 0.62; g.globalAlpha = q.a * fade; g.drawImage(puff, p.x - W / 2, p.y - W / 4, W, W / 2);
      }
      g.globalAlpha = 1;
    }
  }
  const run = () => { cancelAnimationFrame(raf); raf = 0; if (on && !document.hidden) raf = requestAnimationFrame(frame); else g.clearRect(0, 0, canvas.width, canvas.height); };
  document.addEventListener('visibilitychange', run);
  return {
    set(next) { on = next; run(); },
    events(list) { events = list; },
    night(dark) { const t = dark ? '190,202,240' : '255,255,255'; if (t !== tone) { tone = t; drawPuff(t); } },
  };
}
