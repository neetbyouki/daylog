// PCで広く開いたとき（2026-12-25）：今日の画面の右にタスク。狭いときは今まで通り。組み直しのカードは出さない
const { chromium } = require('playwright');
const fs = require('fs'); const vm = require('vm');
const { D, Y, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const sbx = { window: {}, document: { addEventListener() {} }, console };
vm.runInNewContext(fs.readFileSync(__dirname + '/../store.js', 'utf8'), sbx);
const { mergeDoc } = sbx.window.DaylogStore;
const addD = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const T = addD(D, 1);
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });

async function open(b, { time, seed, vw = 420, vh = 1100 }) {
  let clock = Date.now() - 3600e3; const docs = new Map();
  const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
  for (const [c, id, d] of seedDocs()) put(c, id, d);
  if (seed) seed(docs, put);
  function api(req) {
    if (req.a === 'load') return [...docs.values()];
    if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
    if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
    if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
    if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
    if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
    if (req.a === 'err') return true;
    throw new Error('daylog_api: unknown action ' + req.a);
  }
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: vw, height: vh } });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('daylog-flow-grid') === null) localStorage.setItem('daylog-flow-grid', '0'); } catch (_) {} }); // テストはふつうの流れで見る（1時間1ますは grid.js）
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
  return { p, ctx, docs, errs, day: d => (docs.get('days/' + d) || {}).data || {} };
}

(async () => {
  const b = await chromium.launch();
  const seed = (docs, put) => {
    Object.assign(docs.get('days/' + D).data, { mode: 'normal', wakeAt: at(D, 14, 0) });
    put('tasks', 'k1', { id: 'k1', title: '見積もりを送る', status: 'open', weight: 'light', createdAt: 1 });
    put('tasks', 'k2', { id: 'k2', title: '建築の続き', status: 'open', weight: 'heavy', createdAt: 2 });
  };
  // ── PCの全画面
  {
    const { p, ctx, docs, errs } = await open(b, { time: at(D, 15, 0), seed, vw: 1920, vh: 1040 });
    check('広いときは今日の流れとタスクを横に並べる', !!(await p.$('.t2-grid .t2-main ul.flow')) && !!(await p.$('.t2-grid .t2-side ul.tasks')));
    const side = await p.$eval('.t2-side', e => e.innerText);
    check('右にタスクが出る', /見積もりを送る/.test(side) && /建築の続き/.test(side) && /やること 2 件/.test(side), side.slice(0, 200));
    check('右には目標の欄を出さない', !(await p.$('.t2-side .goals')));
    const box = await p.evaluate(() => { const a = document.querySelector('.t2-main').getBoundingClientRect(), s = document.querySelector('.t2-side').getBoundingClientRect(), c = document.querySelector('#app-comp .in').getBoundingClientRect(); return { a: [a.left, a.width], s: [s.left, s.width], c: [c.left, c.width] }; });
    check('左右に並ぶ（右の欄が十分広い）', box.s[0] > box.a[0] + box.a[1] && box.s[1] >= 360, box);
    check('書く欄は左の列にそろう', Math.abs(box.c[0] - box.a[0]) <= 12 && box.c[0] + box.c[1] <= box.s[0], box);
    check('組み直しのカードは出さない（14時に起きた日でも）', !/組み直し|短縮版/.test(await p.evaluate(() => document.body.innerText)));
    await p.fill('.t2-side #task-title', 'メールを返す'); await p.click('.t2-side [data-act="taskAdd"]'); await p.waitForTimeout(400);
    check('右の欄からタスクを足せる', [...docs.values()].some(r => r.c === 'tasks' && r.data.title === 'メールを返す') && /メールを返す/.test(await p.$eval('.t2-side', e => e.innerText)));
    await p.screenshot({ path: 'wide-today.png' });
    await p.click('.t2-side [data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(400);
    check('タスクの画面はいつも通り（目標の欄あり・並べない）', !(await p.$('.t2-grid')) && !!(await p.$('.goals')));
    await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(300);
    await p.setViewportSize({ width: 1100, height: 900 }); await p.waitForTimeout(500);
    check('窓を狭くすると1列に戻る', !(await p.$('.t2-grid')) && !!(await p.$('ul.flow')));
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── スマホ
  {
    const { p, ctx, errs } = await open(b, { time: at(D, 15, 0), seed });
    check('スマホは今まで通り1列', !(await p.$('.t2-grid')) && !(await p.$('.t2-side')));
    check('スマホでも組み直しのカードは出さない', !/組み直し|短縮版/.test(await p.evaluate(() => document.body.innerText)));
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
