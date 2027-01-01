// claude.ai版のテスト：Supabaseには api_daylog.call の形だけを送るか／同時書き込み／オフライン／時刻を直す
const { chromium } = require('playwright');
const fs = require('fs'); const vm = require('vm');
const { D, Y, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const sbx = { window: {}, document: { addEventListener() {} }, console };
vm.runInNewContext(fs.readFileSync(__dirname + '/../store.js', 'utf8'), sbx);
const { mergeDoc } = sbx.window.DaylogStore;
// サーバー役（api_daylog.call と同じ動き。足し合わせは store.js の mergeDoc = SQL と同じ決まり）
let clock = Date.now() - 3600e3; const docs = new Map();
const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
for (const [c, id, d] of seedDocs()) put(c, id, d);
const queries = []; let netDown = false; let fails = 0;
function api(req) {
  if (req.a === 'load') return [...docs.values()].filter(r => r.c !== 'blobs');
  if (req.a === 'get') { if (req.ids.length > 20) throw new Error('bad get'); return req.ids.map(i => docs.get(req.c + '/' + i)).filter(Boolean); }
  if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since && r.c !== 'blobs');
  if (req.a === 'ids') return [...docs.values()].filter(r => r.c !== 'blobs').map(r => ({ c: r.c, id: r.id }));
  if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
  if (req.a === 'set') { const cur = docs.get(req.c + '/' + req.id); const data = req.c === 'days' && cur ? { ...req.data, entries: mergeDoc(cur.data, { entries: req.data.entries || [] }).entries } : req.data; put(req.c, req.id, data); return data; }
  if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
  throw new Error('daylog_api: unknown action');
}
const ev = (id, title, d, h1, m1, h2, m2) => ({ id, summary: title, start: { dateTime: new Date(at(d, h1, m1)).toISOString() }, end: { dateTime: new Date(at(d, h2, m2)).toISOString() } });
const EVS = [ev('e1', 'メルカリ出品', D, 13, 0, 14, 0), ev('e2', '動画編集', D, 16, 0, 18, 0), ev('bed1', '🌙 就寝の目安', D, 2, 30, 2, 45), ev('bed0', '🌙 就寝', D, 23, 50, 0, 5)];
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });
(async () => {
  const b = await chromium.launch({ ignoreDefaultArgs: process.env.SB ? ['--hide-scrollbars'] : [] });
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('daylog-flow-grid') === null) localStorage.setItem('daylog-flow-grid', '0'); } catch (_) {} }); // テストはふつうの流れで見る（1時間1ますは grid.js）
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.exposeFunction('__sql', q => {
    queries.push(q);
    if (netDown) { fails++; throw new Error('network error: fetch failed'); }
    const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/);
    if (!m) throw new Error('bad shape');
    return wrap([{ r: api(JSON.parse(m[2])) }]);
  });
  const MOCK = `window.__EVS = ${JSON.stringify(EVS)};
    const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') { try { return { payload: await window.__sql(a.query) }; } catch (e) { throw { code: 'tool_error', message: String(e.message || e) }; } }
      if (server === 'Google Calendar') { if (tool === 'list_events') return { payload: { events: a.calendarId.startsWith('test-app') ? window.__EVS : [] } }; return { payload: { id: 'x' + Date.now() } }; }
      throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };
  `;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'claude.test') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }); return r.abort(); });
  await p.goto('https://claude.test/');
  await p.waitForTimeout(2500);

  const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'NG ', n, x]);
  const W = +(process.env.W || 420); await p.setViewportSize({ width: W, height: 800 });
  // 中身を増やしておく（ひとことは長く、ノートは短い＝縦の長さが変わる）
  await p.click('[data-act="go"][data-arg="memos"]'); await p.waitForTimeout(400);
  for (let i = 0; i < 12; i++) { await p.fill('#memo-text', 'ひとこと ' + i + '\n二行目'); await p.click('[data-act="memoAdd"]'); }
  await p.waitForTimeout(400);
  const pos = () => p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return Math.round(b.left * 10) / 10 + '/' + Math.round(b.width * 10) / 10; }; return { cw: document.documentElement.clientWidth, h1: r('.top h1'), bar: r('.msearch'), tabs: r('.mtabs'), sel: r('.mtabs [aria-selected="true"]'), nav: r('.nav'), main: r('#app-main') }; });
  const views = [['go', 'today'], ['go', 'tasks'], ['go', 'memos'], ['memoTab', 'notes'], ['memoTab', 'quick'], ['go', 'cal'], ['go', 'sky'], ['go', 'memos']];
  let prev = null;
  for (const [a, g] of views) {
    await p.click(`[data-act="${a}"][data-arg="${g}"]`); await p.waitForTimeout(700);
    const q = await pos(); console.log(a, g, JSON.stringify(q));
  }
  for (const r of R) console.log(r.join(' '));
  await b.close();
})();
