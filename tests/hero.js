// 今日の輪（ダッシュボード・2027-01-02 作り直し）と朝の画面：状態で変わる輪の色・完了したタスクの一覧・ひとことメモ・終日の予定は輪の上・朝の画面で VALO の条件
const { chromium } = require('playwright');
const fs = require('fs');
const { D, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const T = new Date(Date.parse(D) + 864e5).toISOString().slice(0, 10); const Y_ = new Date(Date.parse(D) - 864e5).toISOString().slice(0, 10);
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });

async function open(b, { time, seed, grid = '0', shot }) {
  let clock = Date.now() - 3600e3; const docs = new Map();
  const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
  for (const [c, id, d] of seedDocs()) put(c, id, d);
  if (seed) seed(docs, put);
  function api(req) {
    if (req.a === 'load') return [...docs.values()];
    if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
    if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
    if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, Object.assign({}, cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
    if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
    if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
    return true;
  }
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 420, height: 1100 } });
  await ctx.addInitScript(g => { try { localStorage.setItem('daylog-flow-grid', g); } catch (_) {} }, grid);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(time));
  await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
  const MOCK = `const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') return { payload: await window.__sql(a.query) };
      if (server === 'Google Calendar') return { payload: tool === 'list_events' ? { events: [] } : { id: 'x' } };
      throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'claude.test') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }); return r.abort(); });
  await p.goto('https://claude.test/'); await p.waitForTimeout(2500);
  const st = await p.evaluate(() => { const b = document.querySelector('.top .night-btn'); return { cls: b ? b.className : null, txt: b ? b.textContent.trim() : null, hero: !!document.querySelector('.dh-night'), heroCls: (document.querySelector('.dh-night') || {}).className || '', grid: !!document.querySelector('.hg-nb'), yest: (document.querySelector('.nb-yest') || { dataset: {} }).dataset.arg || null, dh: (document.querySelector('.dh') || {}).className || '', pill: ((document.querySelector('.dh-pill') || {}).textContent || '').trim(), done: [...document.querySelectorAll('.dh-done li .t')].map(e => e.textContent), memos: [...document.querySelectorAll('.dh-memo li .t')].map(e => e.textContent), adFirst: (() => { const a = document.querySelector('.allday-band'), h = document.querySelector('.dh'); return a && h ? !!(a.compareDocumentPosition(h) & 4) : null; })(), sheet: !!document.querySelector('.overlay .am') }; });
  if (shot) await p.screenshot({ path: __dirname + '/.out/' + shot, fullPage: true });
  return { p, ctx, errs, st, docs };
}


const task = (id, title, doneAt) => ({ id, title, status: doneAt ? 'done' : 'open', steps: [], createdAt: at(D, 9, 0), ...(doneAt ? { doneAt } : {}) });
(async () => {
  const b = await chromium.launch();
  { // ふつうの昼：青。完了したタスクが時刻順にずらっと・今日のひとこと
    const { p, ctx, st, errs, docs } = await open(b, { time: at(D, 15, 0), shot: 'hero-day.png', seed: (docs, put) => {
      put('tasks', 't2', task('t2', '洗濯', at(D, 13, 10))); put('tasks', 't1', task('t1', '皿洗い', at(D, 12, 5))); put('tasks', 't3', task('t3', '昨日の', at(Y_, 20, 0))); put('tasks', 't4', task('t4', 'まだ'));
      put('memos', 'm1', { id: 'm1', text: '今日のメモ', createdAt: at(D, 14, 0) }); put('memos', 'm0', { id: 'm0', text: '前のメモ', createdAt: at(Y_, 14, 0) });
    } });
    check('ふつう：st-day', /\bst-day\b/.test(st.dh), st.dh);
    check('完了：今日の分だけ・時刻順', JSON.stringify(st.done) === JSON.stringify(['皿洗い', '洗濯']), st.done);
    check('メモ：今日の分だけ', JSON.stringify(st.memos) === JSON.stringify(['今日のメモ']), st.memos);
    check('大きい数字の並び（重複）はなくした', !(await p.$('.dh-stats')));
    await p.fill('#dh-memo', '足したメモ'); await p.press('#dh-memo', 'Enter'); await p.waitForTimeout(400);
    const ms = await p.$$eval('.dh-memo li .t', e => e.map(x => x.textContent));
    const saved = [...docs.values()].some(r => r.c === 'memos' && r.data.text === '足したメモ');
    check('メモを足せる（ひとことに入る）', ms.includes('足したメモ') && saved, { ms, saved });
    check('エラーなし（昼）', !errs.length, errs); await ctx.close();
  }
  { // 起きてすぐ（体調まだ）：灰色の点線
    const { ctx, st } = await open(b, { time: at(D, 10, 30), shot: 'hero-wake.png', seed: docs => { delete docs.get('days/' + D).data.mode; docs.get('settings/main').data.lastOpenDay = D; } });
    check('体調まだ：st-wake・「体調 未選択」', /\bst-wake\b/.test(st.dh) && st.pill === '体調 未選択', st); await ctx.close();
  }
  { // VALO 解禁：緑
    const { ctx, st } = await open(b, { time: at(D, 16, 0), shot: 'hero-valo.png', seed: (docs, put) => { put('tasks', 'v1', task('v1', '課題', at(D, 14, 0))); docs.get('days/' + D).data.valoGate = { ids: ['v1'], at: at(D, 11, 0) }; } });
    check('VALO 解禁：st-valo', /\bst-valo\b/.test(st.dh) && st.pill === 'VALO 解禁', st); await ctx.close();
  }
  { // 締めた：紫
    const { ctx, st } = await open(b, { time: at(D, 1, 0), shot: 'hero-done.png', seed: docs => { docs.get('days/' + D).data.close = { done: true, at: at(D, 0, 40) }; } });
    check('締めた：st-done', /\bst-done\b/.test(st.dh) && st.pill === '締め済み', st); await ctx.close();
  }
  { // 寝る時刻を過ぎた：オレンジ
    const { ctx, st } = await open(b, { time: at(D, 3, 0) });
    check('過ぎた：st-over', /\bst-over\b/.test(st.dh), st.dh); await ctx.close();
  }
  { // 朝の画面：VALO の条件を選べる
    const { p, ctx, st, docs, errs } = await open(b, { time: at(T, 9, 0), shot: 'am-sheet.png', seed: (docs, put) => { put('tasks', 'a1', task('a1', '課題A')); put('tasks', 'a2', task('a2', '課題B')); } });
    check('朝の画面が出る', st.sheet, st);
    await p.click('.overlay [data-act="valoToggle"][data-arg="a1"]'); await p.waitForTimeout(500);
    const g = (docs.get('days/' + T) || {}).data || {};
    check('朝の画面で VALO の条件に足せる', g.valoGate && JSON.stringify(g.valoGate.ids) === '["a1"]', g.valoGate);
    check('足したタスクが朝の画面の一覧に出る', await p.evaluate(() => [...document.querySelectorAll('.overlay .vg-pick .t')].map(e => e.textContent).join() === '課題A'));
    await p.screenshot({ path: __dirname + '/.out/am-sheet2.png', fullPage: true });
    check('エラーなし（朝）', !errs.length, errs); await ctx.close();
  }
  await b.close();
  console.log(ok ? '\nすべてOK' : '\nNGあり'); process.exit(ok ? 0 : 1);
})();
