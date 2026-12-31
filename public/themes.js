import { showGame } from '/game.js';
import { showNames, showRelief } from '/relief.js';

// 每種風格都有 day 與 night。blocks 用在建築；relief 是寫實地形，game 是遊戲地形。
export const THEMES = {
  realm: {
    name: '王國沙盤',
    day: {
      sea: '#4fb0d0', ground: '#c9d99a', green: '#a9cb80', road: '#f6e3b4', line: '#fff7dc',
      blocks: ['#e9b98c', '#f6e2ba', '#d5dcc4', '#d98d6c', '#fbeed2'],
      hover: '#fff6cf', picked: '#ffe08a', text: '#3d2c18', halo: '#fff4d6', sky: '#cfeaf2',
      card: '#f7e8c4', ink: '#4a3219', edge: '#cfa96a', dim: '#6f5430', accent: '#a3351c', light: 0.3, dusk: true,
      game: { shape: 'realm', ground: {
        deep: '#2f86b8', sea: '#3f9fca', shallow: '#6fd6d8', foam: '#e9fbf3', sand: '#f2deaa',
        grass: '#b9cf7a', dry: '#d3cd86', desert: '#ecd096', tundra: '#dfe6e2', forest: '#94bd69', jungle: '#6fae5e', snow: '#f7fafd', rock: '#b8aa92', road: '#d9b77c',
      } },
    },
    night: {
      sea: '#35599f', ground: '#6f8bb0', green: '#6585ae', road: '#ffe2a0', line: '#eadfff',
      blocks: ['#ffd98f', '#ffeabb', '#b7c4ee', '#ffb98f', '#ffe6b0'],
      hover: '#fff6cf', picked: '#ffe27a', text: '#fff6dc', halo: '#26346b', sky: '#7f8fd8',
      card: '#3b3f7d', ink: '#fff3d3', edge: '#8a7fc0', dim: '#d9d5f7', accent: '#ffd27a', light: 0.25,
      game: { shape: 'realm', ground: {
        deep: '#2b4a92', sea: '#345aa6', shallow: '#5a9bd0', foam: '#cfe6ff', sand: '#a9acc8',
        grass: '#6f90a8', dry: '#8492ae', desert: '#9d9dba', tundra: '#a9b9dc', forest: '#587fa0', jungle: '#497594', snow: '#d5e0f8', rock: '#8a8cb4', road: '#c9bcae',
      } },
    },
  },
  chart: {
    name: '航海古圖',
    day: {
      sea: '#a9d3cd', ground: '#f1e1b6', green: '#dcd9a0', road: '#c79a63', line: '#a8713f',
      blocks: ['#e7bf8c', '#f8e6c0', '#dcd3b0', '#d79a72', '#fbf0d6'],
      hover: '#fffbe6', picked: '#f7c868', text: '#4d2f16', halo: '#fdf2d2', sky: '#ddeee6',
      card: '#fbedca', ink: '#4d2f16', edge: '#d3ab6c', dim: '#73532f', accent: '#a03a1a', light: 0.3, dusk: true,
      game: { shape: 'chart', ground: {
        deep: '#8cc1c2', sea: '#a3d0ca', shallow: '#cfe6d2', foam: '#f6f1d6', sand: '#f6e8c0', ink: '#7a4a24',
        grass: '#ebdfae', dry: '#eedaa4', desert: '#f3d594', tundra: '#eee9d4', forest: '#d8d79c', jungle: '#c4cf90', snow: '#fbf8ec', rock: '#d6bd90', road: '#a8663a',
      } },
    },
    night: {
      sea: '#4c6fa8', ground: '#a8a6c4', green: '#959dc0', road: '#ffe2a0', line: '#fff0cf',
      blocks: ['#ffd98f', '#ffeabb', '#c3cdf0', '#ffc49a', '#ffe6b0'],
      hover: '#fff6cf', picked: '#ffe27a', text: '#fff7e0', halo: '#323868', sky: '#9a98d8',
      card: '#4a4683', ink: '#fff3d3', edge: '#988cc8', dim: '#dfdaf7', accent: '#ffd68a', light: 0.25,
      game: { shape: 'chart', ground: {
        deep: '#41629f', sea: '#4f74ae', shallow: '#7d9fcb', foam: '#dbe2f4', sand: '#bcb8cf', ink: '#2f2f63',
        grass: '#a5a5c4', dry: '#aca6c2', desert: '#b9aec2', tundra: '#b9bfdc', forest: '#8f9abf', jungle: '#8191ba', snow: '#dfe4f6', rock: '#9a94b8', road: '#ffe0a8',
      } },
    },
  },
  clay: {
    name: '黏土世界',
    day: {
      sea: '#9ccfe6', ground: '#c6dfa4', green: '#aed492', road: '#fffaf0', line: '#ffffff',
      blocks: ['#f6c6ad', '#fae3c0', '#cfe2d4', '#e9b3a4', '#fff1dc'],
      hover: '#ffffff', picked: '#ffd97a', text: '#3f4a4c', halo: '#ffffff', sky: '#dff2fa',
      card: '#fdfcf8', ink: '#35474b', edge: '#cfdcd8', dim: '#5b6d70', accent: '#b0452f', light: 0.25,
      relief: { clay: true, shadow: '#7d6f86', shine: '#ffffff' },
      game: { shape: 'clay', colors: {
        grass: '#c3dfa0', dry: '#dfdfa6', desert: '#f2dcae', tundra: '#d3dfd0', forest: '#a9d192', jungle: '#93c88f', snow: '#ffffff',
        hill0: '#d3dca0', hill1: '#e0d5a4', hill2: '#e3c8a0', hill3: '#dcb799', hill4: '#d8b7a8', hill5: '#ece2e0', shallow: '#bfe3ee', sea2: '#acd8ea',
      } },
    },
    night: {
      sea: '#5b7cc0', ground: '#86a5bb', green: '#7a9fb4', road: '#ffe9b8', line: '#eef0ff',
      blocks: ['#ffd996', '#ffeabf', '#bccbf0', '#ffc6a0', '#ffe7b5'],
      hover: '#fff6cf', picked: '#ffe082', text: '#ffffff', halo: '#39508c', sky: '#a7a5e6',
      card: '#42589b', ink: '#ffffff', edge: '#7389cc', dim: '#dbe3fb', accent: '#ffdf94', light: 0.25,
      relief: { clay: true, shadow: '#2f3f7c', shine: '#e8efff' },
      game: { shape: 'clay', colors: {
        grass: '#86aab8', dry: '#9aaeba', desert: '#b4b5c0', tundra: '#a3b8cc', forest: '#7599ae', jungle: '#6a92aa', snow: '#e6edfb',
        hill0: '#90abbb', hill1: '#9aaabd', hill2: '#a2a6bf', hill3: '#a7a4c2', hill4: '#b0aecb', hill5: '#d0d3ea', shallow: '#7797d2', sea2: '#698ac9',
      } },
    },
  },
  paper: {
    name: '剪紙層疊',
    day: {
      sea: '#86bccb', ground: '#e9efd2', green: '#cfe3b8', road: '#ffffff', line: '#7d9a86',
      blocks: ['#f4d9bd', '#fdf3e0', '#d8e6dc', '#eec3ab', '#fff8ea'],
      hover: '#ffffff', picked: '#ffcf66', text: '#31483f', halo: '#fbfdf3', sky: '#dcecef',
      card: '#fcfdf6', ink: '#2c443b', edge: '#c8d8c4', dim: '#536a5f', accent: '#a5442a', light: 0.45,
      game: { shape: 'paper', colors: {
        grass: '#dcebc0', dry: '#ebe9c2', desert: '#f6e6c0', tundra: '#e2eadf', forest: '#c6dfad', jungle: '#b3d5a3', snow: '#ffffff',
        hill0: '#c3d79f', hill2: '#e0c993', hill4: '#cf9f74', shallow: '#b7dbe2', sea2: '#9ccad6',
      } },
    },
    night: {
      sea: '#4f66ad', ground: '#8d9dcf', green: '#8198c8', road: '#ffeabf', line: '#eef0ff',
      blocks: ['#ffdc9c', '#fff0cc', '#c5cef2', '#ffcba8', '#ffe9bd'],
      hover: '#fff6cf', picked: '#ffdc7d', text: '#ffffff', halo: '#36458a', sky: '#a99fe0',
      card: '#3d4d96', ink: '#ffffff', edge: '#7080c8', dim: '#dce1fb', accent: '#ffdb8c', light: 0.4,
      game: { shape: 'paper', colors: {
        grass: '#8fa9d0', dry: '#a0acd0', desert: '#b7b2d2', tundra: '#acb9de', forest: '#7f9dc8', jungle: '#7393c2', snow: '#e4eafc',
        hill0: '#9d9fd6', hill2: '#b79fd2', hill4: '#dbaec8', shallow: '#7189cb', sea2: '#6077bc',
      } },
    },
  },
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
};

const pick = (value, colors) => ['match', value, ...colors.slice(0, -1).flatMap((c, i) => [i, c]), colors.at(-1)];
const state = (name) => ['boolean', ['feature-state', name], false];

export function applyTheme(map, t) {
  showRelief(map, t.relief);
  showGame(map, t.game, t);
  showNames(map, t);
  for (const l of map.getStyle().layers) {
    if (['land', 'landforms', 'peaks', 'game-flat', 'game-solid', 'game-art', 'clay-shade'].includes(l.id)) continue;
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
  const css = { land: t.ground, ink: t.ink ?? t.text, dim: t.dim, sea: t.sea, card: t.card, line: t.edge, accent: t.accent, halo: t.halo };
  for (const [k, v] of Object.entries(css)) document.documentElement.style.setProperty(`--${k}`, v);
}
