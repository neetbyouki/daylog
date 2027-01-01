// 夜モードが終わっていないことの表示（2027-01-02）：寝る時刻の2時間前から光る・過ぎたらオレンジ・締めたら「締め済み」・朝は昨日の未完了
const { chromium } = require('playwright');
const fs = require('fs');
const { D, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const T = new Date(Date.parse(D) + 864e5).toISOString().slice(0, 10);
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
  const st = await p.evaluate(() => { const b = document.querySelector('.top .night-btn'); return { cls: b ? b.className : null, txt: b ? b.textContent.trim() : null, hero: !!document.querySelector('.dh-night'), heroCls: (document.querySelector('.dh-night') || {}).className || '', grid: !!document.querySelector('.hg-nb'), yest: (document.querySelector('.nb-yest') || { dataset: {} }).dataset.arg || null }; });
  if (shot) await p.screenshot({ path: __dirname + '/.out/' + shot, clip: { x: 0, y: 0, width: 420, height: 700 } });
  return { p, ctx, errs, st, docs };
}

(async () => {
  const b = await chromium.launch();
  { // 昼：まだ目立たせない。「未完了」の小さい札だけ
    const { ctx, st, errs } = await open(b, { time: at(D, 15, 0) });
    check('昼：ふつうの夜モードボタン（札なし）', st.cls === 'night-btn open' && st.txt === '夜モード', st);
    check('エラーなし（昼）', !errs.length, errs); await ctx.close();
  }
  { // 寝る時刻（2:30）の2時間前：白く光る。輪と1時間1ますにも出る
    const { ctx, st, errs } = await open(b, { time: at(D, 1, 0), grid: '1', shot: 'nightstate-due.png' });
    check('2時間前：due', /\bdue\b/.test(st.cls), st);
    check('2時間前：「未完了」の札', /夜モード\s*未完了/.test(st.txt), st);
    check('2時間前：1時間1ますの寝る時刻の行に札', st.grid, st);
    check('エラーなし（due）', !errs.length, errs); await ctx.close();
  }
  { // 寝る時刻を過ぎた：over（オレンジ）
    const { ctx, st } = await open(b, { time: at(D, 3, 0), shot: 'nightstate-over.png' });
    check('過ぎた：over', /\bover\b/.test(st.cls), st); await ctx.close();
  }
  { // 締めた：締め済み（控えめ）。輪・1時間1ますの札は消える
    const { ctx, st } = await open(b, { time: at(D, 1, 0), grid: '1', seed: docs => { docs.get('days/' + D).data.close = { done: true, at: at(D, 0, 40), mood: 3 }; } });
    check('締めた：done・「締め済み」', /\bdone\b/.test(st.cls) && st.txt === '締め済み', st);
    check('締めた：札なし', !st.grid, st); await ctx.close();
  }
  { // 次の日の朝：昨日の夜モード 未完了 → 押すと昨日の締め
    const { p, ctx, st, errs } = await open(b, { time: at(T, 9, 0), shot: 'nightstate-morning.png' });
    check('朝：昨日の未完了の帯（昨日の日付）', st.yest === D, st);
    check('朝：今日の目標のシートにも帯', await p.evaluate(() => !!document.querySelector('.overlay .nb-yest')));
    await p.click('.overlay .nb-yest'); await p.waitForTimeout(400);
    const n = await p.evaluate(() => document.querySelectorAll('.steps-dots i').length);
    check('朝：押すと夜モード（3画面）', n === 3, n);
    check('エラーなし（朝）', !errs.length, errs); await ctx.close();
  }
  { // 朝でも昨日を締めていれば帯なし
    const { ctx, st } = await open(b, { time: at(T, 9, 0), seed: docs => { docs.get('days/' + D).data.close = { done: true, at: at(D, 1, 0) }; } });
    check('朝：昨日を締めていれば帯なし', !st.yest, st); await ctx.close();
  }
  { // 昼（12時以降）は昨日の帯を出さない
    const { ctx, st } = await open(b, { time: at(T, 13, 0) });
    check('昼：昨日の帯なし', !st.yest, st); await ctx.close();
  }
  await b.close();
  console.log(ok ? '\nすべてOK' : '\nNGあり'); process.exit(ok ? 0 : 1);
})();
