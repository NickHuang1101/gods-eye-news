// 即時的太陽位置：晝夜分界、城市燈火都由此決定
const RAD = Math.PI / 180;

export function sun(now = Date.now()) {
  const d = now / 86400e3 - 10957.5; // 自 J2000 起的天數
  const g = (357.529 + 0.98560028 * d) * RAD;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / RAD;
  const sidereal = (280.46061837 + 360.98564736629 * d) % 360;
  return { dec: Math.asin(Math.sin(tilt) * Math.sin(l)) / RAD, lon: ((((ra - sidereal) % 360) + 540) % 360) - 180 };
}

/** 太陽仰角（度），負的代表天黑 */
export function altitude(lon, lat, at = sun()) {
  return Math.asin(Math.sin(lat * RAD) * Math.sin(at.dec * RAD) + Math.cos(lat * RAD) * Math.cos(at.dec * RAD) * Math.cos((lon - at.lon) * RAD)) / RAD;
}

const shade = Object.assign(document.createElement('canvas'), { width: 360, height: 360 });
let lights = [];

export function addSun(map, below) {
  const top = 85.05;
  map.addSource('dusk', { type: 'canvas', canvas: shade, animate: false, coordinates: [[-180, top], [180, top], [180, -top], [-180, -top]] });
  map.addLayer({ id: 'dusk', type: 'raster', source: 'dusk', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } }, below);
  map.addSource('lights', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  for (const [id, r, color, blur, opacity] of [['lights-glow', 5, '#ffb648', 1, 0.75], ['lights', 1.3, '#fff0b8', 0.4, 0.95]]) {
    map.addLayer({ id, type: 'circle', source: 'lights', maxzoom: 8, layout: { visibility: 'none' }, paint: { 'circle-color': color, 'circle-blur': blur, 'circle-opacity': opacity, 'circle-radius': ['*', r, ['interpolate', ['linear'], ['get', 'pop'], 50, 0.7, 3000, 2.2]], 'circle-pitch-alignment': 'map' } }, below);
  }
  fetch('/cities.json').then((r) => r.json()).then((c) => { lights = c; drawSun(map); }, () => {});
}

let mode = {};
/** dusk：白天的地圖上疊即時晝夜；night：整張都是夜晚 */
export function showSun(map, next) {
  mode = next;
  map.setLayoutProperty('dusk', 'visibility', next.dusk ? 'visible' : 'none');
  for (const id of ['lights', 'lights-glow']) map.setLayoutProperty(id, 'visibility', next.dusk || next.night ? 'visible' : 'none');
  drawSun(map);
}

export function drawSun(map) {
  if (!mode.dusk && !mode.night) return;
  const at = sun();
  const W = shade.width; const g = shade.getContext('2d'); const img = g.createImageData(W, W);
  for (let y = 0; y < W; y++) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / W))) / RAD;
    for (let x = 0; x < W; x++) {
      const t = Math.min(1, Math.max(0, (3 - altitude(((x + 0.5) / W) * 360 - 180, lat, at)) / 16));
      const i = (y * W + x) * 4; img.data[i] = 52 + 60 * (1 - t); img.data[i + 1] = 50 + 20 * (1 - t); img.data[i + 2] = 160; img.data[i + 3] = 118 * t * t * (3 - 2 * t);
    }
  }
  g.putImageData(img, 0, 0);
  const s = map.getSource('dusk'); s.play(); s.pause();
  map.getSource('lights').setData({ type: 'FeatureCollection', features: lights.filter(([, , lon, lat]) => mode.night || altitude(lon, lat, at) < -3).map(([, , lon, lat, pop]) => ({ type: 'Feature', properties: { pop }, geometry: { type: 'Point', coordinates: [lon, lat] } })) });
}
