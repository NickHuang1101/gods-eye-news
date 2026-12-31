// 產生 public/sprites/atlas.png 與 atlas.json。需要 playwright-core 和本機的 Chrome：
//   CHROME=/usr/bin/google-chrome NODE_PATH=<playwright-core 所在的 node_modules> node scripts/build-sprites.js
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright-core');
const js = buildSync({ entryPoints: ['scripts/sprites/render.js'], bundle: true, write: false, format: 'iife' }).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.setContent('<body></body>');
await page.addScriptTag({ content: js });
const { png, index } = await page.evaluate(() => window.renderAll());
await browser.close();
writeFileSync('public/sprites/atlas.png', Buffer.from(png.split(',')[1], 'base64'));
writeFileSync('public/sprites/atlas.json', JSON.stringify(index));
console.log(Object.keys(index).length, 'sprites');
