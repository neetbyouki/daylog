// PC画面で起きたエラーを、パネルの中の Daylog に渡して、いつものエラーの記録（設定の「エラーの記録」）に入れる
// PC画面には Supabase の鍵がないので、自分では送らない。パネルがまだないときは、できるまで少しためる
const q: { kind: string; msg: string; stack: string }[] = [];
const NOISE = /ResizeObserver loop|^Script error\.?$|Failed to fetch|NetworkError|AbortError/i;
function frame(): HTMLIFrameElement | null { return document.querySelector<HTMLIFrameElement>('.frames iframe'); }
export function flushErrors() {
  const f = frame(); if (!f || !f.contentWindow) return;
  while (q.length) { const e = q.shift()!; try { f.contentWindow.postMessage({ src: 'daylog-desk', type: 'err', ...e }, location.origin); } catch { /* 次の機会に */ q.unshift(e); return; } }
}
export function reportError(kind: string, msg: unknown, stack?: unknown) {
  const m = String(msg ?? '').slice(0, 600); if (!m || NOISE.test(m)) return;
  if (q.length < 20) q.push({ kind: 'desk:' + kind, msg: m, stack: String(stack ?? '').slice(0, 4000) });
  flushErrors();
}
export function watchErrors() {
  addEventListener('error', e => reportError('error', e.message, e.error?.stack));
  addEventListener('unhandledrejection', e => { const r = e.reason as { message?: string; stack?: string } | undefined; reportError('promise', r?.message ?? r, r?.stack); });
  setInterval(flushErrors, 5000);
}
