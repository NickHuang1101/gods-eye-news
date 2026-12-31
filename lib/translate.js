import { cache, get } from './util.js';

const store = cache(24 * 3600e3, 8000);
const MAX_CHARS = 1800;

async function call(text, to = 'zh-TW') {
  const data = await get(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t`,
    { method: 'POST', body: new URLSearchParams({ q: text }) },
  );
  return (data?.[0] ?? []).map((s) => s?.[0] ?? '').join('');
}

export const toEnglish = (text) => call(text, 'en');

export function batches(texts, max = MAX_CHARS) {
  const out = [];
  let size = Infinity;
  for (const t of texts) {
    if (size + t.length > max) { out.push([]); size = 0; }
    out.at(-1).push(t);
    size += t.length + 1;
  }
  return out;
}

/** 一批用換行合併送出；行數對不上就逐句重翻，避免標題錯位。 */
export async function translateBatch(list, fn = (t) => call(t)) {
  const lines = (await fn(list.join('\n'))).split('\n').map((s) => s.trim());
  if (lines.length === list.length && lines.every(Boolean)) return lines;
  if (list.length === 1) return [lines.join(' ').trim() || null];
  const out = [];
  for (const t of list) out.push((await fn(t).catch(() => '')).trim() || null);
  return out;
}

/** 回傳與輸入同序的繁中譯文；失敗的位置是 null，由前端標示為原文。 */
export async function translateAll(texts, fn = (t) => call(t)) {
  const uniq = [...new Set(texts.filter(Boolean))];
  const done = new Map();
  await Promise.all(batches(uniq).map(async (b) => {
    const res = await store(b.join('\n'), () => translateBatch(b, fn), (v) => (v.every(Boolean) ? 24 * 3600e3 : 0))
      .catch((e) => { console.error('翻譯失敗：', e.message); return []; });
    b.forEach((t, i) => done.set(t, res[i] ?? null));
  }));
  return texts.map((t) => (t ? done.get(t) : null));
}
