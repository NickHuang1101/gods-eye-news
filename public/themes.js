import { showGame } from '/game.js';
import { showNames, showRelief } from '/relief.js';

// 每種風格都有 day 與 night。blocks 用在建築；relief 是寫實地形，game 是遊戲地形。
export const THEMES = {
  atlas: {
    name: '自然地圖集',
    day: {
      sea: '#9fd0e0', ground: '#eef0d5', green: '#b4d696', road: '#ffffff', line: '#8f9d6a',
      blocks: ['#f2e3c4', '#e9b892', '#f6eedb', '#dfa27f', '#ead6ac'],
      hover: '#f7f3c4', picked: '#e2662f', text: '#24402f', halo: '#fbfbe9', sky: '#dcf0f5',
      card: '#fbfbf1', edge: '#d3dabd', dim: '#55684f', accent: '#a5400f', light: 0.4,
      relief: {
        tint: [[0, '#a9cf8c'], [200, '#c3d998'], [600, '#e4dba0'], [1500, '#d9b57c'], [3000, '#b98a62'], [4500, '#c9b3a2'], [5800, '#ffffff']],
        raster: { 'brightness-min': 0, 'brightness-max': 1, saturation: 0.35, contrast: 0.1, 'hue-rotate': 0 },
        shadow: '#5b4a3a', shine: '#fffbe8',
        names: { high: '#7a3f1d', low: '#2f6b2a', dry: '#8a5a00', lake: '#135e8c' },
      },
    },
    night: {
      sea: '#2f7f9e', ground: '#4c9088', green: '#5fab84', road: '#ffe3a1', line: '#cdeedd',
      blocks: ['#ffd68a', '#f6b978', '#ffe8b5', '#e9a874', '#fbcf95'],
      hover: '#e4f5c0', picked: '#ffb347', text: '#ffffff', halo: '#1d5468', sky: '#6db7c9',
      card: '#1f5a6e', edge: '#3f8197', dim: '#c9e4e6', accent: '#ffd58a', light: 0.35,
      relief: {
        tint: [[0, '#4f9a80'], [200, '#66a887'], [600, '#8fb58a'], [1500, '#a9a583'], [3000, '#9c8f8a'], [4500, '#b5b3c2'], [5800, '#eef3ff']],
        raster: { 'brightness-min': 0.16, 'brightness-max': 0.86, saturation: 0.4, contrast: 0.05, 'hue-rotate': 25 },
        shadow: '#173b55', shine: '#d5f0ff',
        names: { high: '#ffe0b8', low: '#d8ffc2', dry: '#ffe89a', lake: '#bfeaff' },
      },
    },
  },
  voxel: {
    name: '方塊世界',
    day: {
      sea: '#3f9be8', ground: '#8fcf5a', green: '#6fbf4a', road: '#e9dcb8', line: '#ffffff',
      blocks: ['#d98c5f', '#e8c98a', '#b9c2c9', '#c96f5a', '#f0e2c0'],
      hover: '#ffffff', picked: '#ffd23e', text: '#ffffff', halo: '#27401f', sky: '#a9dcff',
      card: '#fff8e4', ink: '#3b2a1a', edge: '#c9a877', dim: '#6d543a', accent: '#a8431a', light: 0.45,
      game: { shape: 'voxel', colors: {
        grass: '#7ecb4b', dry: '#c3cc5c', desert: '#f0d583', tundra: '#a9bfa0', forest: '#56ad45', jungle: '#38983f', snow: '#f4fbff', rock: '#a39c95',
        dirt: '#9a6a42', peak: '#8b8680', cap: '#ffffff', trunk: '#7b4f2c', leaf: '#3c8f3a', leaf2: '#23762f', cactus: '#4d9c3f',
        wall: '#f3dfb5', roof: '#d8472f', shallow: '#66b9f2', sea2: '#4aa4ec',
      } },
    },
    night: {
      sea: '#2f5fc0', ground: '#4f9a86', green: '#3f8f7c', road: '#ffe3a1', line: '#dfe9ff',
      blocks: ['#ffd27a', '#f2a76b', '#9fb4e6', '#ffbe8a', '#ffe7a8'],
      hover: '#ffffff', picked: '#ffe14d', text: '#ffffff', halo: '#1c2f6b', sky: '#6f86e0',
      card: '#2b3f8a', ink: '#ffffff', edge: '#5a74cf', dim: '#cddaff', accent: '#ffd95e', light: 0.4,
      game: { shape: 'voxel', colors: {
        grass: '#5fae8c', dry: '#8fae86', desert: '#c9b78f', tundra: '#8fa8bd', forest: '#46967f', jungle: '#358577', snow: '#dfeaff', rock: '#8d90b3',
        dirt: '#7a6a8f', peak: '#8488b0', cap: '#f4f8ff', trunk: '#6a5480', leaf: '#3b8a78', leaf2: '#2c7a70', cactus: '#4a9a80',
        wall: '#ffd866', roof: '#ff7a5c', shallow: '#4c80da', sea2: '#386acb',
      } },
    },
  },
  hex: {
    name: '六角戰棋',
    day: {
      sea: '#5cc3d6', ground: '#e9dfae', green: '#b9d48a', road: '#ffffff', line: '#7a4b2a',
      blocks: ['#f2b56b', '#f7dfa8', '#e58a6a', '#cfe0c0', '#f4ecd2'],
      hover: '#ffffff', picked: '#ff7a3d', text: '#4a2d17', halo: '#fff6da', sky: '#c9f0f2',
      card: '#fff4d6', ink: '#4a2d17', edge: '#d9b57a', dim: '#75583a', accent: '#a83c16', light: 0.4,
      game: { shape: 'hex', colors: {
        grass: '#b5d66b', dry: '#dcd277', desert: '#f6d491', tundra: '#c9d3bd', forest: '#86bf62', jungle: '#5dab62', snow: '#ffffff', rock: '#c7ab8d',
        base: '#b98552', peak: '#b08a6c', cap: '#ffffff', trunk: '#8a5a36', leaf: '#4f9a52', leaf2: '#35854a', cactus: '#6aa84f',
        wall: '#fff1cf', roof: '#e2563b', shallow: '#93dde0', sea2: '#69cbdb',
      } },
    },
    night: {
      sea: '#3a5fae', ground: '#7a7fc0', green: '#6a94b0', road: '#ffe7b0', line: '#ffe9b8',
      blocks: ['#ffcf7a', '#ffe6ad', '#ff9f80', '#a9b8f0', '#ffdca0'],
      hover: '#ffffff', picked: '#ffd84a', text: '#ffffff', halo: '#33306e', sky: '#8f7fd6',
      card: '#403c88', ink: '#ffffff', edge: '#746fc4', dim: '#dcd8ff', accent: '#ffd97a', light: 0.35,
      game: { shape: 'hex', colors: {
        grass: '#7fb79c', dry: '#a9b58f', desert: '#d9b99a', tundra: '#a3aed0', forest: '#5f9f95', jungle: '#4a8f8d', snow: '#eef1ff', rock: '#a595b8',
        base: '#6d5a9c', peak: '#9285b5', cap: '#ffffff', trunk: '#6b538a', leaf: '#458c88', leaf2: '#377d80', cactus: '#5fa58c',
        wall: '#ffdf73', roof: '#ff8468', shallow: '#5b86d0', sea2: '#4469b8',
      } },
    },
  },
  quest: {
    name: '冒險王國',
    day: {
      sea: '#35b6d9', ground: '#9ddb6a', green: '#7fcb5c', road: '#fff0c2', line: '#ffffff',
      blocks: ['#ff9d76', '#ffe1a3', '#8fd3c8', '#ffc2a8', '#fff3d9'],
      hover: '#ffffff', picked: '#fff04d', text: '#ffffff', halo: '#1d5a4a', sky: '#c4f3ff',
      card: '#fffdf2', ink: '#1f4a48', edge: '#8fd0b4', dim: '#47696a', accent: '#c02a5c', light: 0.35,
      game: { shape: 'terrace', colors: {
        grass: '#9be05f', dry: '#d3dc6a', desert: '#fbdc86', tundra: '#bcdcc0', forest: '#6fcc5a', jungle: '#4bb95c', snow: '#ffffff', rock: '#c9a77c', sand: '#ffeab0',
        hill0: '#84d158', hill1: '#6cbd57', hill2: '#d0ac72', hill3: '#b98d5f', hill4: '#a3a3b0', mesa0: '#f0bf6c', mesa1: '#dd9c58',
        peak: '#a9907c', cap: '#ffffff', trunk: '#94633d', leaf: '#2f9e57', leaf2: '#1f8a54', cactus: '#55b257',
        wall: '#fff3d6', roof: '#ff6b57', shallow: '#8ceae6', sea2: '#57cbe3',
      } },
    },
    night: {
      sea: '#3557c4', ground: '#5aa79a', green: '#4f9f96', road: '#ffe9b0', line: '#e6e4ff',
      blocks: ['#ffcf73', '#ffe9b5', '#ff9fb0', '#a7b6ff', '#ffdba0'],
      hover: '#ffffff', picked: '#ffe95e', text: '#ffffff', halo: '#27357f', sky: '#a58bea',
      card: '#36459e', ink: '#ffffff', edge: '#6b7fe0', dim: '#d9deff', accent: '#ffd76b', light: 0.35,
      game: { shape: 'terrace', colors: {
        grass: '#66b8a0', dry: '#97b896', desert: '#d6bb9c', tundra: '#9db4d2', forest: '#4ea593', jungle: '#3c958c', snow: '#f1f4ff', rock: '#a294c0', sand: '#d9c9c4',
        hill0: '#59aa9a', hill1: '#4d9a96', hill2: '#a78fb4', hill3: '#9280b0', hill4: '#a3a6d0', mesa0: '#cba18f', mesa1: '#b98b90',
        peak: '#9a8cc0', cap: '#ffffff', trunk: '#6f5790', leaf: '#33877f', leaf2: '#2a7a7b', cactus: '#4fa08a',
        wall: '#ffe07a', roof: '#ff7d85', shallow: '#5f8cf0', sea2: '#4470da',
      } },
    },
  },
};

const pick = (value, colors) => ['match', value, ...colors.slice(0, -1).flatMap((c, i) => [i, c]), colors.at(-1)];
const state = (name) => ['boolean', ['feature-state', name], false];

export function applyTheme(map, t) {
  showRelief(map, t.relief);
  showGame(map, t.game);
  showNames(map, t);
  for (const l of map.getStyle().layers) {
    if (['land', 'landforms', 'peaks', 'game-flat', 'game-solid'].includes(l.id)) continue;
    const src = l['source-layer'];
    const set = (prop, v) => map.setPaintProperty(l.id, prop, v);
    if (l.type === 'background') set('background-color', t.ground);
    else if (l.id === 'borders') set('line-color', t.line);
    else if (l.id === 'buildings') set('fill-extrusion-color', pick(['%', ['round', ['*', 1.7, ['coalesce', ['get', 'render_height'], 5]]], t.blocks.length], t.blocks));
    else if (l.type === 'fill') {
      if (src === 'water') set('fill-color', t.sea);
      else if (src === 'park' || /wood/.test(l.id)) { set('fill-color', t.green); set('fill-opacity', t.relief ? 0.25 : 0.75); }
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
  document.documentElement.dataset.look = t.game ? 'game' : 'plain';
  const css = { ink: t.ink ?? t.text, dim: t.dim, sea: t.sea, card: t.card, line: t.edge, accent: t.accent, halo: t.halo };
  for (const [k, v] of Object.entries(css)) document.documentElement.style.setProperty(`--${k}`, v);
}
