// ワクワクの動き（app/fx.js・2027-01-02）：数え上げ・輪の出方・VALO 解禁の紙ふぶき・完了のつぶ・時刻のめくれ・控えめの設定で止まる
const { chromium } = require('playwright');
const fs = require('fs');
const { D, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const T = new Date(Date.parse(D) + 864e5).toISOString().slice(0, 10); const Y_ = new Date(Date.parse(D) - 864e5).toISOString().slice(0, 10);
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });

async function open(b, { time, seed, grid = '0', shot, calm }) {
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
  await ctx.addInitScript(([g, c]) => { try { localStorage.setItem('daylog-flow-grid', g); if (c) localStorage.setItem('daylog-motion', 'calm'); } catch (_) {} }, [grid, !!calm]);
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
  await p.goto('https://claude.test/'); await p.waitForSelector('.dh', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
  const st = await p.evaluate(() => { const b = document.querySelector('.top .night-btn'); return { cls: b ? b.className : null, txt: b ? b.textContent.trim() : null, hero: !!document.querySelector('.dh-night'), heroCls: (document.querySelector('.dh-night') || {}).className || '', grid: !!document.querySelector('.hg-nb'), yest: (document.querySelector('.nb-yest') || { dataset: {} }).dataset.arg || null, dh: (document.querySelector('.dh') || {}).className || '', pill: ((document.querySelector('.dh-pill') || {}).textContent || '').trim(), done: [...document.querySelectorAll('.dh-done li .t')].map(e => e.textContent), memos: [...document.querySelectorAll('.dh-memo li .t')].map(e => e.textContent), adFirst: (() => { const a = document.querySelector('.allday-band'), h = document.querySelector('.dh'); return a && h ? !!(a.compareDocumentPosition(h) & 4) : null; })(), sheet: !!document.querySelector('.overlay .am') }; });
  if (shot) await p.screenshot({ path: __dirname + '/.out/' + shot, fullPage: true });
  return { p, ctx, errs, st, docs };
}


const task = (id, title, doneAt) => ({ id, title, status: doneAt ? 'done' : 'open', steps: [], createdAt: at(D, 9, 0), ...(doneAt ? { doneAt } : {}) });
const seedDone = (docs, put) => { put('tasks', 't1', task('t1', '皿洗い', at(D, 12, 5))); put('tasks', 't2', task('t2', '洗濯', at(D, 13, 10))); put('tasks', 't3', task('t3', '洗濯', at(D, 13, 20))); put('tasks', 'v1', task('v1', '課題')); docs.get('days/' + D).data.valoGate = { ids: ['v1'], at: at(D, 11, 0) }; };
(async () => {
  const b = await chromium.launch();
  {
    const { p, ctx, errs } = await open(b, { time: at(D, 15, 0), seed: seedDone });
    const intro = await p.evaluate(() => document.querySelector('.dh').classList.contains('fx-intro'));
    check('開いた直後：輪の出方（fx-intro）', intro);
    const mid = await p.evaluate(() => +document.querySelector('[data-tick="done"]').textContent);
    await p.waitForTimeout(1600);
    const end = await p.evaluate(() => ({ n: document.querySelector('[data-tick="done"]').textContent, intro: document.querySelector('.dh').classList.contains('fx-intro'), off: document.querySelector('.dh-arc').style.strokeDashoffset }));
    check('完了の数：0から数え上げて3で止まる', mid < 3 && end.n === '3', { mid, end });
    check('出方の印は消える・輪は本来の長さ', !end.intro && end.off === '', end);
    check('時刻は1桁ずつ', await p.evaluate(() => document.querySelectorAll('.dh-now .dg').length === 5 && document.querySelector('.dh-now').textContent === '15:00'));
    // VALO の条件のタスクを完了 → つぶ＋解禁の紙ふぶき・輪が緑
    await p.click('.dh-pill'); await p.waitForTimeout(300);
    await p.click('.overlay [data-act="taskDone"][data-arg="v1"]');
    const cv = await p.evaluate(() => document.querySelectorAll('.fx-cv').length);
    await p.waitForTimeout(700);
    const st = await p.evaluate(() => ({ cls: document.querySelector('.dh').className, cv: document.querySelectorAll('.fx-cv').length }));
    check('完了の瞬間：つぶ（紙が出る）', cv >= 1, cv);
    check('解禁：輪が緑（st-valo）・紙ふぶき', /st-valo/.test(st.cls) && st.cv >= 1, st);
    await p.waitForTimeout(2500);
    check('紙は終わったら消える', await p.evaluate(() => !document.querySelector('.fx-cv')));
    await p.click('.overlay [data-act="closeSheet"]').catch(() => {}); await p.waitForTimeout(300);
    await p.screenshot({ path: __dirname + '/.out/fx-valo.png', clip: { x: 0, y: 0, width: 420, height: 720 } });
    check('エラーなし', !errs.length, errs); await ctx.close();
  }
  { // 控えめの設定：数え上げも紙ふぶきもなし
    const { p, ctx } = await open(b, { time: at(D, 15, 0), seed: seedDone, calm: true });
    const s = await p.evaluate(() => ({ intro: document.querySelector('.dh').classList.contains('fx-intro'), n: document.querySelector('[data-tick="done"]').textContent }));
    check('控えめ：出方なし・数字はすぐ3', !s.intro && s.n === '3', s);
    await p.click('.dh-pill'); await p.waitForTimeout(300);
    await p.click('.overlay [data-act="taskDone"][data-arg="v1"]'); await p.waitForTimeout(200);
    check('控えめ：紙ふぶきなし', await p.evaluate(() => !document.querySelector('.fx-cv')));
    await ctx.close();
  }
  { // 朝の画面：題は読み上げでもひとつの言葉
    const { p, ctx } = await open(b, { time: at(T, 9, 0) });
    const h = await p.evaluate(() => { const e = document.querySelector('.overlay .am h3'); return e ? { l: e.getAttribute('aria-label'), n: e.querySelectorAll('span').length } : null; });
    check('朝の画面の題：今日の準備（1文字ずつ）', h && h.l === '今日の準備' && h.n === 5, h);
    await p.waitForTimeout(1200);
    await p.screenshot({ path: __dirname + '/.out/fx-am.png', fullPage: true });
    await ctx.close();
  }
  await b.close();
  console.log(ok ? '\nすべてOK' : '\nNGあり'); process.exit(ok ? 0 : 1);
})();
