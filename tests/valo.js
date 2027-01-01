// VALO の解禁（2027-01-02）：今日の必須タスクを選ぶ・ぜんぶ完了で解禁・未完了に戻すとロック・ロック中の起動の記録が流れと夜の振り返りに出る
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

async function open(b, { time, seed }) {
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
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 420, height: 1100 } });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('daylog-flow-grid') === null) localStorage.setItem('daylog-flow-grid', '0'); } catch (_) {} }); // テストはふつうの流れで見る（1時間1ますは grid.js）
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(time));
  await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
  const MOCK = `const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') return { payload: await window.__sql(a.query) };
      if (server === 'Google Calendar') { (window.__gc = window.__gc || []).push([tool, a.summary || (a.event && a.event.summary) || '']); return { payload: tool === 'list_events' ? { events: [] } : { id: 'x' } }; }
      throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'claude.test') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }); return r.abort(); });
  await p.goto('https://claude.test/'); await p.waitForTimeout(2500);
  return { p, ctx, docs, errs, day: d => (docs.get('days/' + d) || {}).data || {} };
}

(async () => {
  const b = await chromium.launch();
  const { p, ctx, day, docs, errs } = await open(b, { time: at(D, 21, 0), seed: (docs, put) => {
    put('tasks', 'v1', { id: 'v1', title: '動画の構成', status: 'open', steps: [], createdAt: 1 });
    put('tasks', 'v2', { id: 'v2', title: '部屋の掃除', status: 'open', steps: [], createdAt: 2 });
  } });
  const chip = () => p.evaluate(() => { const c = document.querySelector('.vg-chip'); return c ? c.className.replace('vg-chip', '').trim() + '|' + c.innerText.replace(/\s+/g, ' ').trim() : ''; });
  check('最初は未設定（ロック扱い）', (await chip()) === 'unset|VALO 未設定', await chip());
  await p.click('.vg-chip'); await p.waitForTimeout(300);
  check('シートが開く', /VALO の条件/.test(await p.$eval('.sheet', e => e.innerText)));
  await p.click('.pick-list [data-act="valoToggle"][data-arg="v1"]'); await p.waitForTimeout(300);
  await p.click('.pick-list [data-act="valoToggle"][data-arg="v2"]'); await p.waitForTimeout(300);
  check('今日の必須タスクに入る（days.valoGate）', JSON.stringify((day(D).valoGate || {}).ids) === '["v1","v2"]', day(D).valoGate);
  check('シートの状態：ロック中 0/2', /ロック中\s*0\/2/.test(await p.$eval('.vg-state', e => e.innerText)));
  await p.screenshot({ path: 'valo-sheet.png' });
  await p.click('[data-act="closeSheet"]'); await p.waitForTimeout(300);
  check('チップ：ロック中 0/2', (await chip()) === 'locked|VALO 0/2', await chip());
  await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(400);
  check('タスクに VALO の印', (await p.$$eval('.task .vg-tag', e => e.length)) === 2);
  await p.click('[data-act="taskDone"][data-arg="v1"]'); await p.waitForTimeout(300);
  await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(400);
  check('1つ完了：ロック中 1/2', (await chip()) === 'locked|VALO 1/2', await chip());
  await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(300);
  await p.click('[data-act="taskDone"][data-arg="v2"]'); await p.waitForTimeout(300);
  await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(400);
  check('ぜんぶ完了：解禁 2/2', (await chip()) === 'open|VALO 2/2', await chip());
  await p.screenshot({ path: 'valo-open.png', clip: { x: 0, y: 0, width: 420, height: 320 } });
  await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(300);
  await p.$eval('[data-act="taskUndo"][data-arg="v2"]', e => e.click()); await p.waitForTimeout(300);
  await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(400);
  check('未完了に戻すとまたロック 1/2', (await chip()) === 'locked|VALO 1/2', await chip());
  // タスクの画面からも入れる／外す
  await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(300);
  await p.click('.task .title[data-arg="v2"]'); await p.waitForTimeout(300);
  await p.click('.vg-btn[data-arg="v2"]'); await p.waitForTimeout(300);
  check('タスクの画面から外せる', JSON.stringify(day(D).valoGate.ids) === '["v1"]', day(D).valoGate);
  await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(400);
  check('外すと 1/1 で解禁', (await chip()) === 'open|VALO 1/1', await chip());
  // PC の見張り役がロック中の起動を記録した → 流れ・チップ・夜の振り返りに出る
  const put = (c, id, data) => { const cur = docs.get(c + '/' + id); docs.set(c + '/' + id, { c, id, data, u: Date.now() + 5000 }); };
  put('days', D, { ...day(D), valo: { hits: [{ at: at(D, 20, 40), exe: 'VALORANT-Win64-Shipping', state: 'locked', need: 2, done: 1 }] } });
  await p.reload(); await p.waitForTimeout(2500);
  const txt = await p.evaluate(() => document.querySelector('#app-main').innerText);
  check('今日の流れに「VALO 起動（ロック中）」', /20:40\s*VALO 起動（ロック中）（必須タスク 1\/2）/.test(txt), txt.slice(-300));
  check('チップの横に起動の回数', (await p.$eval('.vg-hits', e => e.innerText.trim())) === '1');
  await p.click('[data-act="openNight"]'); await p.waitForTimeout(400);
  check('夜の振り返りに VALO の行', /VALO\s*解禁 1\/1・ロック中の起動 1回/.test(await p.$eval('.sheet', e => e.innerText)), await p.$eval('.sheet', e => e.innerText));
  await p.click('[data-act="nightClose"]'); await p.waitForTimeout(300);
  // 消したタスクは終わっていない扱い
  put('days', D, { ...day(D), valoGate: { ids: ['v1', 'gone1'], at: Date.now() } });
  await p.reload(); await p.waitForTimeout(2500);
  check('消したタスクは未完了扱い（ロック 1/2）', (await chip()) === 'locked|VALO 1/2', await chip());
  await p.click('.vg-chip'); await p.waitForTimeout(300);
  check('シートに「（削除したタスク）」', /（削除したタスク）/.test(await p.$eval('.sheet', e => e.innerText)));
  await p.click('.vg-pick .box[data-arg="v1"]'); await p.waitForTimeout(300);
  check('シートの四角で完了を戻せる（v1 が未完了に → 0/2）', docs.get('tasks/v1').data.status === 'open' && /ロック中\s*0\/2/.test(await p.$eval('.vg-state', e => e.innerText)));
  await p.click('.vg-x[data-arg="gone1"]'); await p.waitForTimeout(300);
  check('× で条件から外せる', JSON.stringify(day(D).valoGate.ids) === '["v1"]', day(D).valoGate);
  check('画面のエラーなし', !errs.length, errs);
  await ctx.close();
  await b.close(); console.log(ok ? 'ALL OK' : 'SOME NG'); process.exit(ok ? 0 : 1);
})();
