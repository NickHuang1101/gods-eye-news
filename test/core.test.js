import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChain, locateCountry } from '../lib/geo.js';
import { edition, localChinese, localDay, merge, parseBing, parseGoogle, queryFor, variants } from '../lib/news.js';
import { batches, translateAll } from '../lib/translate.js';

test('東京澀谷：地名分層，查詢帶上一層地名', () => {
  const r = buildChain({ country_code: 'jp', province: '東京都', city: '渋谷区', suburb: '神南' }, { province: '東京都', city: '澀谷區', suburb: '神南' });
  assert.deepEqual(r.chain.map((c) => c.zh), ['日本', '東京都', '澀谷區', '神南']);
  assert.equal(queryFor(r.chain.slice(0, 3)), '("渋谷区" OR "渋谷") ("東京都" OR "東京")');
});
test('台北信義區帶臺北市', () => {
  const r = buildChain({ country_code: 'tw', city: '臺北市', suburb: '信義區' });
  assert.equal(queryFor(r.chain), '("信義區" OR "信義") ("台北市" OR "台北")');
});
test('紐約市與紐約州同名但保留兩層；柏林只留一層', () => {
  const ny = buildChain({ country_code: 'us', state: 'New York', city: 'New York', county: 'New York County', suburb: 'Manhattan' }, { state: '紐約州', city: '紐約', suburb: '曼哈頓' });
  assert.deepEqual(ny.chain.map((c) => c.zh), ['美國', '紐約州', '紐約', '曼哈頓']);
  assert.equal(buildChain({ country_code: 'de', state: 'Berlin', city: 'Berlin' }).chain.length, 2);
});
test('中文新聞不經過翻譯服務', () => {
  assert.equal(localChinese('台北跨年晚會', 'TW'), '台北跨年晚會');
  assert.equal(localChinese('Taipei party', 'TW'), null);
  assert.equal(localChinese('商务部公布措施', 'CN'), '商務部公佈措施');
  assert.equal(localChinese('日本代表', 'JP'), null);
});
test('簡體地名轉繁體', () => {
  assert.equal(buildChain({ country_code: 'cn', state: '广东省', city: '广州市' }).chain[2].zh, '廣州市');
});
test('雙語地名拆開', () => assert.deepEqual(variants('Bruxelles - Brussel'), ['Bruxelles', 'Brussel']));
test('版面', () => {
  assert.equal(edition('TW').ceid, 'TW:zh-Hant');
  assert.equal(edition('BR').ceid, 'BR:pt-419');
  assert.equal(edition('US').hl, 'en-US');
});
test('不存在的國碼', () => assert.equal(locateCountry('ZZ'), null));
test('RSS 解析、拒絕危險連結、同則合併', () => {
  const g = parseGoogle('<rss><channel><item><title>A &amp; B hit - Paper</title><link>https://g/1</link><pubDate>Thu, 31 Dec 2026 01:00:00 GMT</pubDate><source url="x">Paper</source></item><item><title>x</title><link>javascript:alert(1)</link><pubDate>Thu, 31 Dec 2026 01:00:00 GMT</pubDate></item></channel></rss>');
  assert.equal(g[0].title, 'A & B hit');
  const b = parseBing('<rss xmlns:News="n"><channel><item><title>A &amp; B hit</title><link>http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fp.com%2f1&amp;c=2</link><description>sum</description><pubDate>Thu, 31 Dec 2026 01:00:00 GMT</pubDate><News:Source>Paper</News:Source></item></channel></rss>');
  const m = merge([...g, ...b], Date.parse('2026-12-31T05:00:00Z'));
  assert.equal(m.length, 1);
  assert.equal(m[0].url, 'https://p.com/1');
});
test('「今天」以當地時區計算', () => {
  const t = Date.parse('2026-12-31T05:00:00Z');
  assert.equal(localDay(t, 'America/Los_Angeles'), '2026-12-30');
  assert.equal(localDay(t, 'Asia/Tokyo'), '2026-12-31');
});
test('翻譯行數對不上時逐句重翻，不會錯位', async () => {
  const fn = async (s) => (s.includes('\n') ? '只有一行' : `譯${s}`);
  assert.deepEqual(await translateAll(['a', '', 'b'], fn), ['譯a', null, '譯b']);
});
test('翻譯掛掉時回傳 null', async () => {
  assert.deepEqual(await translateAll(['zz'], async () => { throw new Error('x'); }), [null]);
});
test('分批', () => assert.equal(batches(['aaaa', 'bbbb', 'cc'], 8).length, 2));
