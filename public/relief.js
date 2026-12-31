// 自然地圖集專用：真實高度的立體地形、陰影、自然地表顏色，以及地貌名稱
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const KINDS = { range: '山脈', plateau: '高原', plain: '平原', basin: '盆地', desert: '沙漠', lake: '湖泊' };
const RELIEF = ['relief-tint', 'relief-land', 'relief-shade'];
let on = false;
let source = 'dem';

/** 原始高度資料包含海底；把海平面以下壓成 0，海面才是平的。 */
async function landOnly({ url }, { signal }) {
  const res = await fetch(url.replace('dem://', 'https://'), { signal });
  if (!res.ok) throw new Error(`地形資料回應 ${res.status}`);
  const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, img.width, img.height);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 128) { d[i] = 128; d[i + 1] = 0; d[i + 2] = 0; }
  ctx.putImageData(px, 0, 0);
  return { data: await (await ctx.canvas.convertToBlob({ type: 'image/png' })).arrayBuffer() };
}

/** 看全世界時高度要大幅誇張才看得出起伏，靠近後逐漸回到接近真實比例。 */
const boost = (z) => Math.max(1.2, 42 * 2 ** (-(z - 2) * 0.7));
let applied = 0;
function setHeight(map, force) {
  if (!on) return;
  const want = boost(map.getZoom());
  if (!force && Math.abs(want / applied - 1) < 0.12) return;
  applied = want;
  map.setTerrain({ source, exaggeration: want });
}

function triangle(color) {
  const c = new OffscreenCanvas(28, 24);
  const g = c.getContext('2d');
  g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(14, 3); g.lineTo(25, 21); g.lineTo(3, 21); g.closePath(); g.stroke(); g.fill();
  return g.getImageData(0, 0, 28, 24);
}

export function addRelief(maplibregl, map, labels) {
  maplibregl.addProtocol('dem', landOnly);
  const dem = { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12, tiles: [DEM.replace('https://', 'dem://')], attribution: '地形 Mapzen、USGS、NOAA 等' };
  map.addSource('dem', dem);
  map.addSource('dem-shade', dem);
  // 黏土風格刻意用較粗的高度資料，山形才會圓潤
  map.addSource('dem-soft', { ...dem, tileSize: 1024, maxzoom: 9 });
  map.addLayer({ id: 'clay-shade', type: 'hillshade', source: 'dem-soft', maxzoom: 11.5, layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.38 } }, 'borders');
  map.addSource('landforms', { type: 'geojson', data: '/landforms.geojson' });
  const first = map.getStyle().layers.find((l) => l.type !== 'background')?.id;
  const hidden = { visibility: 'none' };
  map.addLayer({ id: 'relief-tint', type: 'color-relief', source: 'dem-shade', layout: hidden, paint: {} }, first);
  if (map.getSource('ne2_shaded')) {
    map.addLayer({
      id: 'relief-land', type: 'raster', source: 'ne2_shaded', layout: hidden,
      paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5, 1, 9, 0.6, 13, 0.35] },
    }, first);
  }
  map.addLayer({ id: 'relief-shade', type: 'hillshade', source: 'dem-shade', layout: hidden, paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.55, 8, 0.4, 13, 0.25] } }, first);
  map.addLayer({
    id: 'land', type: 'fill', source: 'countries', maxzoom: 5.5,
    paint: { 'fill-opacity': ['case', ['boolean', ['feature-state', 'picked'], false], 0.45, ['boolean', ['feature-state', 'hover'], false], 0.3, 0.01] },
  }, labels);

  const zoomIn = ['any', ...[[1.5, 1], [2.4, 2], [3, 3], [3.8, 4], [4.8, 5], [5.6, 6]].map(([z, r]) => ['all', ['>=', ['zoom'], z], ['<=', ['get', 'rank'], r]])];
  const font = ['Noto Sans Italic'];
  map.addLayer({
    id: 'landforms', type: 'symbol', source: 'landforms', maxzoom: 10,
    filter: ['all', ['!=', ['get', 'kind'], 'peak'], zoomIn],
    layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['get', 'rank'], 1, 15, 6, 12], 'text-letter-spacing': 0.12, 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] },
  }, labels);
  map.addImage('peak', triangle('#8a4b2a'), { pixelRatio: 2 });
  map.addLayer({
    id: 'peaks', type: 'symbol', source: 'landforms', maxzoom: 12,
    filter: ['all', ['==', ['get', 'kind'], 'peak'], zoomIn],
    layout: { 'icon-image': 'peak', 'text-field': ['concat', ['get', 'name'], '\n', ['to-string', ['get', 'ele']], ' m'], 'text-font': font, 'text-size': 11.5, 'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-optional': true, 'symbol-sort-key': ['get', 'rank'] },
  }, labels);
  map.on('zoom', () => setHeight(map));
}

/** relief 是寫實地形的配色；沒有的話就關掉。 */
export function showRelief(map, relief) {
  const was = on && source;
  on = Boolean(relief);
  const clay = Boolean(relief?.clay);
  source = clay ? 'dem-soft' : 'dem';
  for (const id of RELIEF) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on && !clay ? 'visible' : 'none');
  map.setLayoutProperty('clay-shade', 'visibility', clay ? 'visible' : 'none');
  if (!on) { if (was) map.setTerrain(null); return; }
  setHeight(map, was !== source);
  const shade = clay ? 'clay-shade' : 'relief-shade';
  map.setPaintProperty(shade, 'hillshade-shadow-color', relief.shadow);
  map.setPaintProperty(shade, 'hillshade-highlight-color', relief.shine);
  map.setPaintProperty(shade, 'hillshade-accent-color', relief.shadow);
  if (clay) return;
  map.setPaintProperty('relief-tint', 'color-relief-color', ['interpolate', ['linear'], ['elevation'], ...relief.tint.flat()]);
  if (map.getLayer('relief-land')) for (const [k, v] of Object.entries(relief.raster)) map.setPaintProperty('relief-land', `raster-${k}`, v);
}

/** 地貌名稱與國家選取的顏色 */
export function showNames(map, t) {
  map.setPaintProperty('land', 'fill-color', ['case', ['boolean', ['feature-state', 'picked'], false], t.picked, t.hover]);
  const c = names(t);
  map.setPaintProperty('landforms', 'text-color', ['match', ['get', 'kind'], ['range', 'plateau'], c.high, ['plain', 'wetland'], c.low, 'lake', c.lake, c.dry]);
  map.setPaintProperty('peaks', 'text-color', c.high);
  for (const id of ['landforms', 'peaks']) {
    map.setPaintProperty(id, 'text-halo-color', c.halo);
    map.setPaintProperty(id, 'text-halo-width', 1.4);
  }
}

const DAY = { high: '#7a3f1d', low: '#2f6b2a', dry: '#8a5a00', lake: '#135e8c', halo: '#fffbe9' };
const names = (t) => ({ ...(t.relief?.names ?? (t.night ? NIGHT : DAY)), ...(t.relief?.names ? { halo: t.halo } : {}) });
const NIGHT = { high: '#ffe0b8', low: '#d8ffc2', dry: '#ffe89a', lake: '#bfeaff', halo: '#2a2f70' };

export const legend = (t) => [['range', 'high'], ['plateau', 'high'], ['plain', 'low'], ['desert', 'dry'], ['basin', 'dry'], ['lake', 'lake']]
  .map(([kind, c]) => `<b style="color:${names(t)[c]}">${KINDS[kind]}</b>`).join('');
