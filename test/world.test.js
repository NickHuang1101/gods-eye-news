import test from 'node:test';
import assert from 'node:assert/strict';
import { deaths, isStale, severity, similar, typeOf } from '../lib/classify.js';
import { group, locateTitle, townIn } from '../lib/events.js';
import { bingQuery, merge } from '../lib/news.js';
import { retry } from '../lib/translate.js';

const now = Date.parse('2026-12-31T05:00:00Z');
const item = (title, source = '甲報', ago = 1) => ({ title, source, url: 'https://e.com/1', time: now - ago * 3600e3 });

test('死亡人數不會把年齡、天數、死刑算進去', () => {
  assert.equal(deaths('德國公寓爆炸倒塌釀8死'), 8);
  assert.equal(deaths('巴西25歲足球門將喪生'), 0);
  assert.equal(deaths('大學生失蹤6天罹難'), 0);
  assert.equal(deaths('洪水增至1,200人罹難'), 1200);
  assert.equal(deaths('數百人死亡'), 100);
});
test('類型與嚴重程度', () => {
  assert.equal(typeOf('美軍空襲古巴'), 'war');
  assert.ok(severity('印尼外海規模7.1強震 發布海嘯警報') >= 6);
  assert.ok(severity('宜蘭近海規模4.2地震') < 6);
  assert.ok(severity('德國公寓爆炸倒塌釀8死', 3) >= 6);
});
test('紀念、模擬、評論不算正在發生', () => {
  assert.ok(isStale('緬懷0102事件罹難者')); assert.ok(isStale('台海曾爆規模8.1強震！模擬錯動')); assert.ok(!isStale('印尼規模6.0強震'));
});
test('從標題找地點：被攻擊的一方優先，城市優先於國家', () => {
  assert.equal(locateTitle('川普下令空襲古巴')?.cc, 'CU');
  assert.equal(locateTitle('印尼爪哇島外海規模6.0強震')?.cc, 'ID');
  assert.equal(locateTitle('東京大火 多人送醫')?.name, '東京');
  assert.equal(locateTitle('印度洋氣旋'), null);
  assert.equal(locateTitle('今天天氣晴'), null);
});
test('同一件事的報導歸成一則，媒體數會累計', () => {
  const e = group([item('德國公寓爆炸倒塌釀8死'), item('德國住宅大樓突炸成瓦礫堆釀8死', '乙報', 2), item('東京大火', '丙報')], now);
  assert.equal(e.length, 2);
  assert.equal(e.find((x) => x.cc === 'DE').sources, 2);
});
test('只差媒體尾綴的新聞合併，內容不同的保留', () => {
  const m = merge([item('大阪で火災、2人けが（東スポWEB）'), item('大阪で火災、2人けが', '乙報'), item('大阪の桜が満開')], now);
  assert.equal(m.length, 2);
  assert.ok(similar('大阪で火災、2人けが', '大阪の桜が満開') < 0.72);
});
test('翻譯短暫出錯會重試，限流則停下來', async () => {
  let n = 0;
  assert.equal(await retry(async () => { if (++n < 3) throw new Error('x 回應 502'); return '好'; }, [1, 1, 1]), '好');
  n = 0;
  await assert.rejects(retry(async () => { n++; throw new Error('x 回應 429'); }, [1, 1]));
  assert.equal(n, 1);
});
test('球隊名不當成地點；城市可從摘要補上', () => {
  assert.notEqual(locateTitle('巴西桑托斯門將翻船罹難')?.name, '桑托斯');
  assert.notEqual(locateTitle('桑托斯25歲門將罹難 巴西足協哀悼')?.name, '桑托斯');
  assert.equal(townIn('DE', '德國漢堡一棟公寓爆炸，柏林派員支援')?.name, '漢堡');
  assert.equal(townIn('DE', '柏林表示關切'), null);
});
test('Bing 查詢不重複同一個地名', () => {
  assert.equal(bingQuery([{ native: '日本' }, { native: '大阪府' }, { native: '大阪市' }]), '大阪');
});
test('譯名差一個字也認得；標題優先於摘要；大範圍不硬套城市', () => {
  assert.equal(townIn('TR', '土耳其艾爾祖魯姆觀光巴士墜崖')?.name, townIn('TR', '埃爾祖魯姆')?.name);
  const [bus] = group([{ ...item('土耳其艾爾祖魯姆觀光巴士墜崖 23死'), summary: '巴士從迪亞巴克爾出發' }], now);
  assert.equal(bus.name, townIn('TR', '埃爾祖魯姆').name);
  const [storm] = group([{ ...item('炸彈氣旋狂襲美國東岸 釀6人死亡'), summary: '洛杉磯也有大雨' }], now);
  assert.equal(storm.name, '東岸');
  const [mixed] = group([item('炸彈氣旋狂襲美國東岸 釀6人死亡'), item('洛杉磯暴雨', '乙報', 2)], now);
  assert.equal(mixed.name, '東岸');
});
