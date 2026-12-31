import { showGame } from '/game.js';
import { showNames, showRelief } from '/relief.js';

// 每種風格都有 day 與 night。blocks 用在建築；relief 是寫實地形，game 是遊戲地形。
export const THEMES = {
  travel: {
    name: '環遊世界',
    day: {
      sea: '#1f9fe8', ground: '#8fd94f', green: '#72c93f', road: '#fff3c9', line: '#ffffff',
      blocks: ['#ffb27a', '#ffe3a8', '#9fe0d0', '#ff9a86', '#fff4d8'],
      hover: '#ffffff', picked: '#ffe14d', text: '#1f4a6b', halo: '#ffffff', sky: '#c4ecff',
      card: '#ffffff', ink: '#1d4566', edge: '#8fd3f7', dim: '#4c708c', accent: '#d63b1f', light: 0.25, dusk: true,
      game: { set: 'travel', ground: {
        thick: 6, relief: 0.7, texture: 'tuft', bits: ['#ffffff', '#ffe14d', '#ff9cc2'], deep: '#1588d8', sea: '#1f9fe8', shallow: '#5ad0f7', foam: '#ffffff', rim: '#c9f07a', cliff: '#b9783c', road: '#fff0bd',
        grass: '#92da4c', dry: '#c3d94f', desert: '#ffcb4f', tundra: '#f1f8ff', forest: '#74cb42', jungle: '#4cbb4a', snow: '#ffffff',
      } },
    },
    night: {
      sea: '#3b62c9', ground: '#6fa9b8', green: '#5f9bb4', road: '#ffe7a8', line: '#ffffff',
      blocks: ['#ffd98f', '#fff0c0', '#b7c8ff', '#ffbd9a', '#ffe9b8'],
      hover: '#ffffff', picked: '#ffe14d', text: '#ffffff', halo: '#2b3f94', sky: '#8f9df0',
      card: '#4453b8', ink: '#ffffff', edge: '#8fa2ff', dim: '#dfe5ff', accent: '#ffe07a', light: 0.25,
      game: { set: 'travel', ground: {
        thick: 6, relief: 0.6, texture: 'tuft', bits: ['#ffffff', '#ffe89a', '#ffc0dc'], deep: '#3355b8', sea: '#3d66cc', shallow: '#6f9df0', foam: '#e3ecff', rim: '#a8dcc4', cliff: '#6a5a9c', road: '#ffeeb8',
        grass: '#6fb5a8', dry: '#93b8a0', desert: '#d8b98f', tundra: '#d5defa', forest: '#58a09c', jungle: '#469296', snow: '#eef2ff',
      } },
    },
  },
  book: {
    name: '繪本世界',
    day: {
      sea: '#86a9e4', ground: '#f8e6b8', green: '#cfe3b0', road: '#fffaf0', line: '#d98f6a',
      blocks: ['#f7c9a8', '#fff0cf', '#cbe5d8', '#f3b09a', '#fff8e6'],
      hover: '#ffffff', picked: '#ffd45e', text: '#5a3d4a', halo: '#fffaf0', sky: '#e3ebff',
      card: '#fffaf0', ink: '#5a3d4a', edge: '#f2b8a0', dim: '#7d6270', accent: '#c23f4a', light: 0.25, dusk: true,
      game: { set: 'travel', ink: true, titles: '#c25a5f', ground: {
        by: 'area', thick: 3, relief: 0.25, texture: 'brush', deep: '#7a9fe0', sea: '#89ace8', shallow: '#a9c6f3', foam: '#e9f1ff', rim: '#fffaf0', rimAlpha: 0.6, cliff: '#c99a8a',
        namerica: '#ffd3c4', samerica: '#bfe8cf', europe: '#b5e2dc', asia: '#fdeaa8', africa: '#ffcfae', oceania: '#ffbf94', polar: '#ffffff',
      } },
    },
    night: {
      sea: '#5a6fc4', ground: '#b6acd8', green: '#9fb0d4', road: '#ffeab8', line: '#ffe0d0',
      blocks: ['#ffd9a0', '#fff0cc', '#c5cef8', '#ffc4b0', '#ffe9c4'],
      hover: '#ffffff', picked: '#ffe07a', text: '#ffffff', halo: '#4a4690', sky: '#a99fe8',
      card: '#5c57ab', ink: '#ffffff', edge: '#a79cf0', dim: '#e9e5ff', accent: '#ffd98a', light: 0.25,
      game: { set: 'travel', ink: true, titles: '#ffe2a8', ground: {
        by: 'area', thick: 3, relief: 0.25, texture: 'brush', deep: '#5063ba', sea: '#5f75ca', shallow: '#8296e0', foam: '#dfe4ff', rim: '#e6e0ff', rimAlpha: 0.5, cliff: '#6b5fa8',
        namerica: '#cfa6cc', samerica: '#8dbac4', europe: '#88b4d0', asia: '#d9cdb4', africa: '#d0a8b8', oceania: '#cd9cb0', polar: '#eceeff',
      } },
    },
  },
  candy: {
    name: '糖果樂園',
    day: {
      sea: '#7fdcf5', ground: '#ffd0e2', green: '#c2f0cf', road: '#ffffff', line: '#ff8fb8',
      blocks: ['#ffb3cf', '#fff0b8', '#b8f0dc', '#d4c0ff', '#ffffff'],
      hover: '#ffffff', picked: '#ffe35c', text: '#7a3358', halo: '#ffffff', sky: '#ffe6f3',
      card: '#fffafd', ink: '#75305a', edge: '#ffb3d1', dim: '#8d5676', accent: '#cf2f6f', light: 0.25, dusk: true,
      game: { set: 'candy', ground: {
        thick: 6, relief: 0.2, texture: 'sprinkle', bits: ['#ff5d8f', '#4cc9f0', '#ffd23f', '#6fdc8c', '#b388ff', '#ffffff'], deep: '#6fd2f2', sea: '#86e0f7', shallow: '#b9f1fb', foam: '#ffffff', rim: '#fff6fb', cliff: '#d9975c', road: '#fff6fb',
        grass: '#c9f3c4', dry: '#fff0ad', desert: '#ffdc9c', tundra: '#ecf6ff', forest: '#b2efcf', jungle: '#9fe9c4', snow: '#ffffff',
      } },
    },
    night: {
      sea: '#6f7be0', ground: '#c79ae0', green: '#9aa9e8', road: '#fff0c0', line: '#ffd3f0',
      blocks: ['#ffc2e0', '#fff0b8', '#c0d8ff', '#dcc4ff', '#ffeac0'],
      hover: '#ffffff', picked: '#ffe35c', text: '#ffffff', halo: '#5b3f9c', sky: '#c3a0f5',
      card: '#7650bd', ink: '#ffffff', edge: '#c9a0f5', dim: '#f3e6ff', accent: '#ffe07a', light: 0.25,
      game: { set: 'candy', ground: {
        thick: 6, relief: 0.2, texture: 'sprinkle', bits: ['#ff9cc4', '#9be4ff', '#ffe58a', '#b0f0c0', '#d8c0ff', '#ffffff'], deep: '#6470d8', sea: '#7582e6', shallow: '#a0acf5', foam: '#f3e9ff', rim: '#f3dcff', cliff: '#8a5aa8', road: '#ffeefa',
        grass: '#9cb4e6', dry: '#c8b4e0', desert: '#dcb4d4', tundra: '#dcdcff', forest: '#8fa6e4', jungle: '#839ae0', snow: '#f4f0ff',
      } },
    },
  },
  party: {
    name: '氣球派對',
    day: {
      sea: '#3cc8f0', ground: '#fff0a8', green: '#b5ec8a', road: '#ffffff', line: '#ff7fae',
      blocks: ['#ff9cb4', '#ffe27a', '#8ce0c8', '#b9a0ff', '#ffffff'],
      hover: '#ffffff', picked: '#ff9ccf', text: '#3d3a7c', halo: '#ffffff', sky: '#d8f4ff',
      card: '#ffffff', ink: '#38357a', edge: '#ffc93c', dim: '#625f99', accent: '#d42a5b', light: 0.25, dusk: true,
      game: { set: 'party', ground: {
        thick: 7, relief: 0.2, texture: 'confetti', bits: ['#ff5f7e', '#3fb8ff', '#ffb02e', '#4fd18b', '#a07bff', '#ffffff'], deep: '#29b6ea', sea: '#42cbf2', shallow: '#92e8fa', foam: '#ffffff', rim: '#ffffff', cliff: '#ff8fb0', road: '#ffffff',
        grass: '#c4f08a', dry: '#fff08a', desert: '#ffd873', tundra: '#e6efff', forest: '#9fe67c', jungle: '#7edc86', snow: '#ffffff',
      } },
    },
    night: {
      sea: '#4f5cd6', ground: '#9f8ae6', green: '#8198e8', road: '#fff0b0', line: '#ffc4e4',
      blocks: ['#ffb4d0', '#ffe88a', '#a8dcff', '#cdb4ff', '#fff0c0'],
      hover: '#ffffff', picked: '#ffe35c', text: '#ffffff', halo: '#3f3a94', sky: '#a38df5',
      card: '#5a4cc0', ink: '#ffffff', edge: '#ffc93c', dim: '#e8e3ff', accent: '#ffe07a', light: 0.25,
      game: { set: 'party', ground: {
        thick: 7, relief: 0.2, texture: 'confetti', bits: ['#ff9cb4', '#9bdcff', '#ffd88a', '#a8f0c4', '#d4c0ff', '#ffffff'], deep: '#4450cc', sea: '#5563de', shallow: '#8c9af5', foam: '#f0ecff', rim: '#e8dcff', cliff: '#b05aa8', road: '#ffffff',
        grass: '#8fa6ea', dry: '#b8aee6', desert: '#d8b0dc', tundra: '#d4daff', forest: '#7f98e6', jungle: '#748ee0', snow: '#f0eeff',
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
};

const pick = (value, colors) => ['match', value, ...colors.slice(0, -1).flatMap((c, i) => [i, c]), colors.at(-1)];
const state = (name) => ['boolean', ['feature-state', name], false];

export function applyTheme(map, t) {
  showRelief(map, t.relief);
  showGame(map, t.game, t);
  showNames(map, t);
  for (const l of map.getStyle().layers) {
    if (['land', 'landforms', 'peaks', 'game-art', 'titles', 'ground'].includes(l.id)) continue;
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
