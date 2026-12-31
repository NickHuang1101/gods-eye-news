// 每種風格都有 day 與 night。lands 用在國家板塊（鄰國不同色），blocks 用在建築。
export const THEMES = {
  toy: {
    name: '繽紛積木',
    day: {
      sea: '#8ed4ef', ground: '#fdf0d2', green: '#a9dd9c', road: '#ffffff', line: '#ffffff',
      lands: ['#ff9c87', '#ffd05c', '#86d08c', '#b59cf0', '#ff9fc6'],
      blocks: ['#ffb09d', '#ffdd85', '#9fdcae', '#c6b3f6', '#9ad4f0'],
      hover: '#ffffff', picked: '#e23b2e', text: '#3a2f5c', halo: '#ffffff', sky: '#d9f2fc',
      card: '#ffffff', edge: '#d9e3f0', dim: '#625a7c', accent: '#b72a1f', light: 0.35,
    },
    night: {
      sea: '#4457b5', ground: '#6a6cc4', green: '#4f9fa0', road: '#ffe09a', line: '#d9d6ff',
      lands: ['#f08fb4', '#f5b862', '#5fc2a4', '#a58ff0', '#6cb6f0'],
      blocks: ['#ffc37d', '#ff9fb8', '#8fd8c8', '#b9a6ff', '#ffe08a'],
      hover: '#ffffff', picked: '#fff06b', text: '#ffffff', halo: '#2d3a8c', sky: '#8a7be0',
      card: '#34408f', edge: '#5d6bc0', dim: '#cfd4ff', accent: '#ffe27a', light: 0.3,
    },
  },
  atlas: {
    name: '自然地圖集',
    day: {
      sea: '#9fd0e0', ground: '#eef0d5', green: '#b4d696', road: '#ffffff', line: '#8f9d6a',
      lands: ['#a9cc86', '#d8d58d', '#8dbd84', '#e6c98a', '#c1d79b'],
      blocks: ['#f2e3c4', '#e9b892', '#f6eedb', '#dfa27f', '#ead6ac'],
      hover: '#f7f3c4', picked: '#e2662f', text: '#24402f', halo: '#fbfbe9', sky: '#dcf0f5',
      card: '#fbfbf1', edge: '#d3dabd', dim: '#55684f', accent: '#a5400f', light: 0.4,
    },
    night: {
      sea: '#2f7f9e', ground: '#4c9088', green: '#5fab84', road: '#ffe3a1', line: '#cdeedd',
      lands: ['#6db58f', '#94c48c', '#549f8c', '#b3bf85', '#7cbcaa'],
      blocks: ['#ffd68a', '#f6b978', '#ffe8b5', '#e9a874', '#fbcf95'],
      hover: '#e4f5c0', picked: '#ffb347', text: '#ffffff', halo: '#1d5468', sky: '#6db7c9',
      card: '#1f5a6e', edge: '#3f8197', dim: '#c9e4e6', accent: '#ffd58a', light: 0.35,
    },
  },
  model: {
    name: '白色模型',
    day: {
      sea: '#b9d0e0', ground: '#f4f7f9', green: '#dcebdd', road: '#c9d6e1', line: '#a9bccb',
      lands: ['#ffffff', '#e3ebf1', '#d6e1e9', '#f4ede3', '#dfeae4'],
      blocks: ['#ffffff', '#f3f6f9', '#e9eff4', '#fbf8f4', '#eef3f1'],
      hover: '#ffd9cc', picked: '#ff6a47', text: '#2c4257', halo: '#ffffff', sky: '#eaf2f7',
      card: '#ffffff', edge: '#d8e2ea', dim: '#566b7e', accent: '#b9371a', light: 0.5,
    },
    night: {
      sea: '#6279b3', ground: '#8396c8', green: '#7fa9b8', road: '#ffe7b0', line: '#e6ebfa',
      lands: ['#b4c1e6', '#a3b3dd', '#c3cdec', '#abb4e0', '#b7cbe6'],
      blocks: ['#ffe2a0', '#fff0c9', '#ffd48a', '#f4e6d8', '#ffeab8'],
      hover: '#fff0c9', picked: '#ffcf5e', text: '#ffffff', halo: '#3f5490', sky: '#b9a9d9',
      card: '#445a97', edge: '#7086c0', dim: '#dde4f8', accent: '#ffe09a', light: 0.35,
    },
  },
};

const pick = (value, colors) => ['match', value, ...colors.slice(0, -1).flatMap((c, i) => [i, c]), colors.at(-1)];
const state = (name) => ['boolean', ['feature-state', name], false];

export function applyTheme(map, t) {
  for (const l of map.getStyle().layers) {
    const src = l['source-layer'];
    const set = (prop, v) => map.setPaintProperty(l.id, prop, v);
    if (l.type === 'background') set('background-color', t.ground);
    else if (l.id === 'slabs') set('fill-extrusion-color', ['case', state('picked'), t.picked, state('hover'), t.hover, pick(['get', 'shade'], t.lands)]);
    else if (l.id === 'borders') set('line-color', t.line);
    else if (l.id === 'buildings') set('fill-extrusion-color', pick(['%', ['round', ['*', 1.7, ['coalesce', ['get', 'render_height'], 5]]], t.blocks.length], t.blocks));
    else if (l.type === 'fill') {
      if (src === 'water') set('fill-color', t.sea);
      else if (src === 'park' || /wood/.test(l.id)) { set('fill-color', t.green); set('fill-opacity', 0.75); }
      else if (/glacier|ice/.test(l.id)) set('fill-color', '#ffffff');
      else set('fill-color', t.ground);
    } else if (l.type === 'line') {
      if (src === 'waterway') set('line-color', t.sea);
      else if (src === 'boundary') set('line-color', t.dim);
      else if (/casing/.test(l.id)) set('line-color', t.ground);
      else set('line-color', t.road);
    } else if (l.type === 'symbol') {
      set('text-color', t.text);
      set('text-halo-color', t.halo);
      set('text-halo-width', 1.4);
    }
  }
  map.setLight({ anchor: 'viewport', color: '#ffffff', intensity: t.light, position: [1.3, 210, 35] });
  map.setSky({ 'sky-color': t.sky, 'horizon-color': t.sky, 'fog-color': t.sky, 'fog-ground-blend': 0.85, 'sky-horizon-blend': 0.6 });
  const css = { ink: t.text, dim: t.dim, sea: t.sea, card: t.card, line: t.edge, accent: t.accent, halo: t.halo };
  for (const [k, v] of Object.entries(css)) document.documentElement.style.setProperty(`--${k}`, v);
}
