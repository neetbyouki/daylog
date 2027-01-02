// Web版のつなぎ（boot.js）：ログインのあと URL を片づけるとき、ログインの印（?code=・#access_token=）だけ消し、PC画面のパネルの ?embed=・&note= は残す
// （前は URL をまるごと消していたので、PC画面のパネルがどれも「今日」になっていた）
// supabase-js は作り物にする（ログイン済みの返事だけ）。本物のサーバーにはつながない
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const FAKE = `const q = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (r => r({ data: [], error: null })) : q(), apply: () => q() });
export const createClient = () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'x@example.com' }, access_token: 't' } } }), onAuthStateChange() {}, signOut: async () => {}, signInWithOAuth: async () => {} }, from: () => q(), rpc: () => q(), functions: { invoke: async () => ({ data: {}, error: null }) }, channel: () => q(), removeChannel() {} });`;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.hostname !== 'daylog.test') return r.abort();
    let f = path.join(ROOT, decodeURIComponent(u.pathname.replace(/^\/daylog\//, '')));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (u.pathname.endsWith('sw.js')) return r.fulfill({ status: 404, body: '' });
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage();
  const run = async url => { await p.goto(url); await p.waitForTimeout(1200); return p.evaluate(() => location.search + location.hash); };
  check('PC画面のパネルの ?embed= は残る', await run('https://daylog.test/daylog/?embed=tasks') === '?embed=tasks', await run('https://daylog.test/daylog/?embed=tasks'));
  check('ノートの &note= も残る', await run('https://daylog.test/daylog/?embed=memos&note=nA') === '?embed=memos&note=nA');
  check('ログインの印（?code=）だけ消える', await run('https://daylog.test/daylog/?embed=cal&code=abc&state=s') === '?embed=cal');
  check('#access_token= は消える', await run('https://daylog.test/daylog/#access_token=x&refresh_token=y') === '');
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
