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
{ // 今月と先月に、ばらつきのある記録を入れる
  const R = (() => { let a = 12345; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; })();
  const dn = Number(D.slice(8)); const modes = ['good', 'normal', 'good', 'bad', 'normal', 'rest', 'good'];
  for (let back = 1; back < 75; back++) {
    const dd = new Date(Date.parse(D) - back * 864e5).toISOString().slice(0, 10); if (R() < 0.22) continue;
    const n = 1 + Math.floor(R() * 9), entries = [];
    for (let i = 0; i < n; i++) entries.push({ id: 'x' + back + '_' + i, t: at(dd, 10 + Math.floor(R() * 14), Math.floor(R() * 60)), text: '記録 ' + i, mood: 1 + Math.floor(R() * 5) });
    entries.sort((a, b) => a.t - b.t);
    const day = { date: dd, mode: modes[Math.floor(R() * modes.length)], entries, wakeAt: at(dd, 10, 5) };
    if (R() < 0.6) { day.habits = { bath: true, bathAt: at(dd, 19, 10) }; }
    if (R() < 0.7) day.close = { done: true, at: at(dd, 1, 30), name: 'しずかな舟座', text: 'よく眠れそう' };
    put('days', dd, day);
  }
  put('goals', 'g1', { id: 'g1', scope: 'month', period: D.slice(0, 7), title: '動画を1本出す', status: 'open', createdAt: 1 });
  put('goals', 'g2', { id: 'g2', scope: 'month', period: D.slice(0, 7), title: '朝の散歩', status: 'done', createdAt: 2, doneAt: Date.now() - 864e5 });
  put('tasks', 't1', { id: 't1', title: '構成を書く', status: 'done', goalId: 'g1', doneAt: Date.now() - 2 * 864e5, createdAt: 1 });
  put('tasks', 't2', { id: 't2', title: '撮影', status: 'done', goalId: 'g1', doneAt: Date.now() - 864e5, createdAt: 2 });
  put('tasks', 't3', { id: 't3', title: '編集', status: 'open', goalId: 'g1', createdAt: 3 });
}

const queries = []; let netDown = false; let fails = 0;
function api(req) {
  if (req.a === 'load') return [...docs.values()];
  if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
  if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
  if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
  if (req.a === 'set') { const cur = docs.get(req.c + '/' + req.id); const data = req.c === 'days' && cur ? { ...req.data, entries: mergeDoc(cur.data, { entries: req.data.entries || [] }).entries } : req.data; put(req.c, req.id, data); return data; }
  if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
  throw new Error('daylog_api: unknown action');
}
const ev = (id, title, d, h1, m1, h2, m2) => ({ id, summary: title, start: { dateTime: new Date(at(d, h1, m1)).toISOString() }, end: { dateTime: new Date(at(d, h2, m2)).toISOString() } });
const EVS = [ev('e1', 'メルカリ出品', D, 13, 0, 14, 0), ev('e2', '動画編集', D, 16, 0, 18, 0), ev('bed1', '🌙 就寝の目安', D, 2, 30, 2, 45), ev('bed0', '🌙 就寝', D, 23, 50, 0, 5)];
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, reducedMotion: process.env.MODE === 'rm' ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('daylog-flow-grid') === null) localStorage.setItem('daylog-flow-grid', '0'); } catch (_) {} }); // テストはふつうの流れで見る（1時間1ますは grid.js）
  if (process.env.MODE === 'nogl') await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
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
  const text = () => p.evaluate(() => document.body.innerText);
  const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'NG ', n, x]);
  const q = sel => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : null; }, sel);
  const tmS = () => p.evaluate(() => JSON.parse(localStorage.getItem('daylog-timer')));
  const setTM = async (o, wait = 1800) => { await p.evaluate(o => { const t = JSON.parse(localStorage.getItem('daylog-timer')); Object.assign(t, typeof o === 'object' ? o : {}); if (o.__in != null) { t.endAt = Date.now() + o.__in; delete t.__in; } localStorage.setItem('daylog-timer', JSON.stringify(t)); }, o); await p.reload(); await p.waitForTimeout(wait); };
  const tmEntries = () => [...docs.values()].filter(r => r.c === 'days').flatMap(r => (r.data.entries || []).filter(e => /^tm/.test(e.id)));
  ok('今日の画面にはタイマーのボタンを出さない（動いていない間）', !(await p.$('.tm-btn')));
  await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(400);
  ok('タスクの画面の右上にタイマーのボタン', (await q('.top .tm-btn')) === 'タイマー');
  await p.click('.tm-btn'); await p.waitForTimeout(400);
  ok('全画面で開く', await p.evaluate(() => { const o = document.querySelector('.overlay.tm').getBoundingClientRect(); return o.width === innerWidth && o.height === innerHeight; }));
  ok('目的を書くまで始められない', await p.evaluate(() => document.querySelector('#tm-start').getAttribute('aria-disabled') === 'true' && !document.querySelector('#tm-need').hidden));
  await p.click('#tm-start', { force: true }); await p.waitForTimeout(60);
  ok('目的なしで▶を押すと欄が揺れる', await p.evaluate(() => document.querySelector('#tm-purpose').classList.contains('shake') && document.activeElement.id === 'tm-purpose'));
  await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  ok('目的なしでは押してもEnterでも始まらない', await p.evaluate(() => !!document.querySelector('#tm-purpose')));
  // ペース：標準・集中・軽め
  ok('ペースは3つ（標準 25/5・集中 50/10・軽め 15/3）', (await p.evaluate(() => [...document.querySelectorAll('[data-act="timerPreset"]')].map(b => b.innerText.replace(/\s+/g, '')).join(','))) === '標準25/5,集中50/10,軽め15/3');
  ok('最初は標準（25分）', (await q('#tm-digits')) === '25:00' && (await q('#tm-state')) === '作業 25分');
  for (const [k, t] of [['deep', '50:00'], ['lite', '15:00'], ['std', '25:00']]) { await p.click(`[data-act="timerPreset"][data-arg="${k}"]`); await p.waitForTimeout(120); ok('ペースを選ぶと作業の時間 ' + t, (await q('#tm-digits')) === t); }
  await p.click('[data-act="timerAdj"][data-arg="300"]'); await p.waitForTimeout(100); ok('作業は5分ずつのばせる', (await q('#tm-digits')) === '30:00');
  await p.click('[data-act="timerAdj"][data-arg="-300"]'); await p.waitForTimeout(100); ok('5分ずつへらせる', (await q('#tm-digits')) === '25:00');
  await p.screenshot({ path: 'tm-idle.png' });
  await p.fill('#tm-purpose', '   '); ok('空白だけでは始められない', await p.evaluate(() => document.querySelector('#tm-start').getAttribute('aria-disabled') === 'true'));
  await p.fill('#tm-purpose', '動画の構成を書く'); ok('目的を書くと始めるボタンが使える', await p.evaluate(() => document.querySelector('#tm-start').getAttribute('aria-disabled') === 'false' && document.querySelector('#tm-need').hidden));
  await p.click('#tm-start'); await p.waitForTimeout(2300);
  const d1 = await q('#tm-digits'); ok('作業が始まり、数字が減っていく', d1 === '24:58' || d1 === '24:57', d1);
  ok('いまのフェーズが出る', /^作業 · \d\d:\d\d まで$/.test(await q('#tm-state')), await q('#tm-state'));
  ok('4つの点（終わった作業 0）', await p.evaluate(() => document.querySelectorAll('.tm-cyc i').length === 4 && !document.querySelector('.tm-cyc i.on')));
  ok('動いている間のボタンはアイコンだけ（名前は読み上げ用に付いている）', await p.evaluate(() => [...document.querySelectorAll('.tm .tm-ic')].every(b => b.getAttribute('aria-label') && (b.querySelector('svg') || /^[＋−]\d$/.test(b.textContent.trim())))));
  ok('目的が表示される', (await q('.tm-what')).trim() === '動画の構成を書く');
  await p.click('[data-act="timerAdd"][data-arg="300"]'); await p.waitForTimeout(300);
  ok('作業中に＋5分でのばせる（今回だけ。決めた作業の時間は25分のまま）', /^29:5\d$/.test(await q('#tm-digits')) && (await tmS()).dur === 1800 && (await tmS()).work === 1500, await q('#tm-digits'));
  await p.screenshot({ path: 'tm-run.png' });
  await p.click('[data-act="timerClose"]'); await p.waitForTimeout(300);
  ok('戻るで閉じる。タスクの画面に残り時間', !(await p.$('.overlay.tm')) && /^29:5\d$/.test(await q('.top .tm-btn')), await q('.top .tm-btn'));
  await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(1300);
  const c1 = await q('.top .tm-btn'); await p.waitForTimeout(1200); const c2 = await q('.top .tm-btn');
  ok('ほかの画面でも残り時間が出て、進む', /^29:5\d$/.test(c1) && c1 !== c2, c1 + ' → ' + c2);
  await p.reload(); await p.waitForTimeout(2500);
  ok('開き直しても続いている', /^29:[45]\d$/.test(await q('.top .tm-btn')), await q('.top .tm-btn'));
  await p.click('.tm-btn'); await p.waitForTimeout(300); await p.click('[data-act="timerPause"]'); await p.waitForTimeout(300); const p1 = await q('#tm-digits'); await p.waitForTimeout(1300);
  ok('一時停止で止まる', (await q('#tm-digits')) === p1 && (await q('#tm-state')) === '作業 · 一時停止中');
  await p.click('[data-act="timerPause"]'); await p.waitForTimeout(1300); ok('再開で進む', (await q('#tm-digits')) !== p1);
  // 作業の終わり（画面の前で）：記録して、休憩を出す。勝手に始めない
  await setTM({ __in: 2000 }, 5200);
  ok('作業が終わると自動で全画面が開く（やった時間）', (await q('#tm-state')) === '作業完了' && (await q('#tm-digits')) === '30:00', (await q('#tm-state')) + ' ' + (await q('#tm-digits')));
  ok('休憩を出す（5分）', (await q('[data-act="timerBreak"]')) === '5分休憩' && !!(await p.$('[data-act="timerWork"]')) && !!(await p.$('[data-act="timerReset"]')));
  ok('点がひとつ増える', await p.evaluate(() => document.querySelectorAll('.tm-cyc i.on').length === 1));
  ok('作業の分を今日の流れに残す（1回だけ）', tmEntries().length === 1 && tmEntries()[0].text === '⏱ 動画の構成を書く（30分）', JSON.stringify(tmEntries()));
  await p.screenshot({ path: 'tm-done.png' });
  await p.waitForTimeout(1500); ok('休憩は勝手に始まらない', (await tmS()).state === 'done');
  await p.reload(); await p.waitForTimeout(2000); ok('開き直しても二重に残さない', tmEntries().length === 1);
  await p.click('.tm-btn'); await p.waitForTimeout(300);
  await p.click('[data-act="timerBreak"]'); await p.waitForTimeout(1300);
  ok('休憩が始まる（色が変わる・＋ボタンはない）', /^0[45]:\d\d$/.test(await q('#tm-digits')) && /^休憩 · /.test(await q('#tm-state')) && !!(await p.$('.overlay.tm.brk')) && !(await p.$('[data-act="timerAdd"]')), await q('#tm-state'));
  await p.screenshot({ path: 'tm-break.png' });
  // 休憩の終わり：次の作業を出す。勝手に始めない
  await setTM({ __in: 1500 }, 4500);
  ok('休憩が終わると次の作業を出す', (await q('#tm-state')) === '次の作業' && (await q('[data-act="timerWork"]')) === '作業 25分', (await q('#tm-state')) + '');
  ok('作業は勝手に始まらない・休憩は記録しない', (await tmS()).state === 'done' && tmEntries().length === 1);
  await p.screenshot({ path: 'tm-next.png' });
  await p.click('[data-act="timerWork"]'); await p.waitForTimeout(400);
  ok('次の作業が始まる（目的はそのまま・25分）', /^2[45]:\d\d$/.test(await q('#tm-digits')) && (await q('.tm-what')).trim() === '動画の構成を書く');
  // 途中でやめる：やった分を残して休憩を出す
  await setTM({ __in: 1375000 }, 1500); await p.click('.tm-btn'); await p.waitForTimeout(300);
  await p.click('[data-act="timerStop"]'); await p.waitForTimeout(300);
  ok('途中でやめると、やった時間と予定が出る', /^02:0\d$/.test(await q('#tm-digits')) && (await q('#tm-state')) === '予定 25分', (await q('.tm-center')).replace(/\n/g, ' '));
  ok('途中でやめた分も残す', tmEntries().length === 2 && /^⏱ 動画の構成を書く（2分 \/ 予定25分）$/.test(tmEntries()[1].text), JSON.stringify(tmEntries().map(e => e.text)));
  ok('点がふたつ', await p.evaluate(() => document.querySelectorAll('.tm-cyc i.on').length === 2));
  // 4回目のあとは長い休憩（15分）
  await p.click('[data-act="timerWork"]'); await p.waitForTimeout(300);
  await setTM({ cycle: 3, __in: 1500 }, 4500);
  ok('4回目の作業のあとは15分休憩', (await q('[data-act="timerBreak"]')) === '15分休憩' && await p.evaluate(() => document.querySelectorAll('.tm-cyc i.on').length === 4), await q('[data-act="timerBreak"]'));
  await p.click('[data-act="timerBreak"]'); await p.waitForTimeout(400);
  ok('長い休憩が始まる', /^1[45]:\d\d$/.test(await q('#tm-digits')) && /^長い休憩 · /.test(await q('#tm-state')), await q('#tm-state'));
  await p.click('[data-act="timerSkip"]'); await p.waitForTimeout(300);
  ok('休憩を切り上げると、次の作業を出す（点は0から）', (await q('#tm-state')) === '次の作業' && await p.evaluate(() => !document.querySelector('.tm-cyc i.on')));
  await p.click('[data-act="timerReset"]'); await p.waitForTimeout(300);
  ok('終わると最初の画面（目的は空から）', await p.evaluate(() => document.querySelector('#tm-purpose').value === '' && document.querySelector('#tm-start').getAttribute('aria-disabled') === 'true'));
  // 閉じている間に終わっていた作業：開いたときに残す（全画面は開かない）
  await p.fill('#tm-purpose', 'サムネを作る'); await p.click('[data-act="timerPreset"][data-arg="lite"]'); await p.click('#tm-start'); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('Escでも閉じる', !(await p.$('.overlay.tm')));
  const endAt = Date.now() - 5 * 60e3; await setTM({ endAt }, 2500);
  const late = tmEntries().filter(e => e.text.includes('サムネを作る'));
  ok('閉じている間に終わった作業も、終わった時刻で残す', late.length === 1 && late[0].text === '⏱ サムネを作る（15分）' && Math.abs(late[0].t - endAt) < 1500 && !(await p.$('.overlay.tm')), JSON.stringify(late));
  ok('そのときは休憩を出して待つ', (await tmS()).state === 'done' && (await q('.top .tm-btn')) === '休憩へ', await q('.top .tm-btn'));
  await p.click('.tm-btn'); await p.waitForTimeout(300); await p.click('[data-act="timerReset"]'); await p.waitForTimeout(200); await p.click('[data-act="timerClose"]'); await p.waitForTimeout(600);
  ok('今日の流れに作業の記録が入る（⏱ はアイコンで出す）', (await q('#app-main')).includes('動画の構成を書く（30分）') && (await q('#app-main')).includes('動画の構成を書く（2分 / 予定25分）') && !(await q('#app-main')).includes('⏱'));
  ok('動いていなければ、ほかの画面のボタンは消える', !(await p.$('.tm-btn')));
  // メモ：改行できる
  await p.click('[data-act="go"][data-arg="memos"]').catch(() => {}); await p.waitForTimeout(400);
  if (await p.$('#memo-text')) {
    await p.click('#memo-text'); await p.keyboard.type('買うもの'); await p.keyboard.press('Enter'); await p.keyboard.type('・牛乳'); await p.keyboard.press('Enter'); await p.keyboard.type('・電池');
    ok('メモはEnterで改行（置かれない）', (await p.evaluate(() => document.querySelector('#memo-text').value)) === '買うもの\n・牛乳\n・電池' && !(await p.$('.memo .txt')));
    ok('書いた分だけ欄が伸びる', await p.evaluate(() => document.querySelector('#memo-text').offsetHeight > 60), await p.evaluate(() => document.querySelector('#memo-text').offsetHeight));
    await p.screenshot({ path: 'memo-typing.png', clip: { x: 0, y: 0, width: 420, height: 320 } });
    await p.keyboard.press('Control+Enter'); await p.waitForTimeout(300);
    ok('Ctrl+Enterで置ける。改行が残る', (await p.evaluate(() => document.querySelector('.memo .txt').firstChild.textContent)) === '買うもの\n・牛乳\n・電池', JSON.stringify(await p.evaluate(() => document.querySelector('.memo .txt').firstChild.textContent)));
    await p.fill('#memo-text', '二行目のある\nメモ'); await p.click('[data-act="memoAdd"]'); await p.waitForTimeout(300);
    ok('＋ボタンでも置ける', (await p.evaluate(() => document.querySelector('.memo .txt').firstChild.textContent)) === '二行目のある\nメモ');
    await p.screenshot({ path: 'memo-list.png', clip: { x: 0, y: 0, width: 420, height: 420 } });
  } else ok('メモの画面が見つからない', false, await p.evaluate(() => [...document.querySelectorAll('[data-act=go]')].map(b => b.dataset.arg).join(',')));
  ok('ページのエラーなし', errs.length === 0, errs.join(' | '));
  for (const r of R) console.log(r.join(' '));
  console.log('errors', errs.length ? errs : 'none');
  await b.close();
})();
