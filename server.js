import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { worldEvents } from './lib/events.js';
import { LEVELS, locate, locateCountry, search } from './lib/geo.js';
import { newsFor } from './lib/news.js';

const PORT = Number(process.env.PORT ?? 5178);
const HOST = process.env.HOST ?? '127.0.0.1';
const dir = (p) => fileURLToPath(new URL(p, import.meta.url));
const ROOTS = { '/vendor/': dir('./node_modules/maplibre-gl/dist/'), '/': dir('./public/') };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.geojson': 'application/json', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

// 版本由程式內容算出；內容一變，已開啟的網頁就會知道要重新整理
const VERSION = ['./server.js', './package-lock.json', ...['./lib/', './public/', './public/sprites/', './data/'].flatMap((d) => readdirSync(dir(d), { withFileTypes: true }).filter((f) => f.isFile()).map((f) => d + f.name).sort())]
  .reduce((h, f) => h.update(f).update(readFileSync(dir(f))), createHash('sha256')).digest('hex').slice(0, 12);

class BadRequest extends Error {}

function coords(p) {
  const lat = Number(p.get('lat') || NaN);
  const lon = Number(p.get('lon') || NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new BadRequest('座標不正確');
  return [lat, lon];
}

const api = {
  '/api/version': async () => ({ version: VERSION }),
  '/api/place': async (p) => {
    if (p.has('cc')) return { place: locateCountry(p.get('cc')) };
    const level = p.get('level');
    if (!LEVELS.includes(level)) throw new BadRequest('層級不正確');
    return { place: await locate(...coords(p), level) };
  },
  '/api/news': async (p) => {
    const { place } = await api['/api/place'](p);
    if (!place) throw new BadRequest('這裡找不到地名');
    return newsFor(place);
  },
  '/api/events': () => worldEvents(),
  '/api/search': async (p) => {
    const q = (p.get('q') ?? '').trim().slice(0, 100);
    return { results: q ? await search(q) : [] };
  },
};

async function file(path) {
  const prefix = path.startsWith('/vendor/') ? '/vendor/' : '/';
  const root = ROOTS[prefix];
  const full = normalize(root + (path === '/' ? 'index.html' : decodeURIComponent(path.slice(prefix.length))));
  if (!full.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  return readFile(full).then((body) => ({ body, type: TYPES[extname(full)] ?? 'application/octet-stream' }), () => null);
}

createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    const route = Object.hasOwn(api, url.pathname) ? api[url.pathname] : null;
    if (route) return send(200, await route(url.searchParams));
    const f = await file(url.pathname);
    return f ? send(200, f.body, f.type) : send(404, { error: '找不到頁面' });
  } catch (e) {
    if (!(e instanceof BadRequest)) console.error(e.message);
    return send(e instanceof BadRequest ? 400 : 502, { error: e.message });
  }
}).listen(PORT, HOST, () => console.log(`上帝之眼已啟動： http://localhost:${PORT}`));
