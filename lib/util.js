const UA = process.env.USER_AGENT ?? 'news-map/0.1';

export async function get(url, { type = 'json', timeout = 12000, ...init } = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { 'User-Agent': UA, ...init.headers },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} 回應 ${res.status}`);
  if (type === 'json' && !/json|javascript/.test(res.headers.get('content-type') ?? '')) {
    throw new Error(`${new URL(url).host} 沒有回傳 JSON（可能暫時限流）`);
  }
  return type === 'json' ? res.json() : res.text();
}

/** 有期限的小型快取；同一個 key 同時只會跑一次，失敗不留快取。 */
export function cache(ttlMs, max = 500) {
  const m = new Map();
  return (key, make, ttlOf) => {
    const hit = m.get(key);
    if (hit && hit.until > Date.now()) return hit.p;
    const entry = { until: Date.now() + ttlMs };
    entry.p = Promise.resolve().then(make);
    m.delete(key);
    m.set(key, entry);
    if (m.size > max) m.delete(m.keys().next().value);
    entry.p.then(
      (v) => { if (ttlOf) entry.until = Date.now() + ttlOf(v); },
      () => { if (m.get(key) === entry) m.delete(key); },
    );
    return entry.p;
  };
}

/** 依序執行並保持最小間隔（Nominatim 規定每秒最多一次）。 */
export function throttle(gapMs) {
  let tail = Promise.resolve();
  return (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, gapMs)));
    return run;
  };
}
