// 伺服器換成新版本時，倒數五秒後重新整理，並回到原本的地圖位置和新聞。
const KEY = 'resume';
const SECONDS = 5;
const EVERY = 10e3;

function take() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return saved;
  } catch { return null; }
}
/** 自動重新整理前留下的位置；平常開啟網頁時是 null。 */
export const resume = take();

const ask = () => fetch('/api/version', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
  .then((r) => (r.ok ? r.json() : null)).then((d) => d?.version ?? null, () => null); // 更新途中會短暫連不上，下次再問

export async function watchVersion(box, state) {
  let mine = await ask();
  let busy = false;
  const check = async () => {
    if (busy) return;
    const now = await ask();
    if (busy || !now) return;
    mine ??= now;
    if (now === mine) return;
    busy = true;
    for (let left = SECONDS; left > 0; left--) {
      box.textContent = `有新版本，${left} 秒後重新整理`;
      box.hidden = false;
      await new Promise((r) => { setTimeout(r, 1000); });
    }
    sessionStorage.setItem(KEY, JSON.stringify(state()));
    location.reload();
  };
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', () => document.hidden || check());
}
