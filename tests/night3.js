// 夜モード（2027-01-01）：3画面（振り返り → 締め → 星座）・気分と体調は日中の平均を最初から選ぶ・Muse で締めた日の表示とカレンダーの追いつき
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
  // ── 1. 気分・体調は日中の平均を最初から選ぶ。3画面で締められる
  {
    const { p, ctx, day, errs } = await open(b, { time: at(D, 23, 30), seed: (docs, put) => {
      const d = docs.get('days/' + D).data;
      d.entries = [...(d.entries || []).filter(e => !e.mood && !e.body), { id: 'm1', t: at(D, 14, 0), text: 'a', mood: 3, body: 2 }, { id: 'm2', t: at(D, 18, 0), text: 'b', mood: 5, body: 2 }];
    } });
    await p.click('[data-act="openNight"]'); await p.waitForTimeout(400);
    check('夜モードは3つ', (await p.$$eval('.steps-dots i', e => e.length)) === 3);
    await p.click('[data-act="nightNext"]'); await p.waitForTimeout(300);
    const pressed = await p.evaluate(() => ({ mood: (document.querySelector('[data-act="nightScore"][data-arg^="mood:"][aria-pressed="true"]') || {}).textContent, body: (document.querySelector('[data-act="nightScore"][data-arg^="body:"][aria-pressed="true"]') || {}).textContent }));
    check('気分・体調は日中の平均が選ばれている（気分4・体調2）', pressed.mood === '4' && pressed.body === '2', pressed);
    await p.screenshot({ path: 'night3-close.png' });
    await p.click('[data-act="nightNext"]'); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('[data-act="nightFinish"]').click()); await p.waitForTimeout(600);
    const c = day(D).close || {};
    check('押さなくても平均で締まる', c.done && c.mood === 4 && c.body === 2, c);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 2. Muse で締めた日：今日の流れに「締め（Muse）」。寝る時刻の予定を「🌙 就寝」へ動かす（1回だけ）
  {
    const sleep = at(D, 23, 50);
    const { p, ctx, day, errs } = await open(b, { time: at(D, 23, 55), seed: (docs) => {
      Object.assign(docs.get('days/' + D).data, { close: { done: true, at: sleep, by: 'muse', mood: 3, body: 3, text: 'ねむい' }, sleepAt: sleep, bedtime: { time: '02:30', by: 'set', actual: sleep } });
    } });
    await p.waitForTimeout(1500);
    const txt = await p.evaluate(() => document.querySelector('#app-main').innerText);
    check('Muse で締めた時刻が、今日の流れの就寝に出る', /23:50\s*就寝/.test(txt), txt.slice(-200));
    const gc = await p.evaluate(() => window.__gc || []);
    check('カレンダーに「🌙 就寝」を入れる', gc.some(([t, s]) => /create_event|update_event/.test(t) && s === '🌙 就寝'), gc);
    check('就寝の記録が済んだ印が付く', day(D).bedtime && day(D).bedtime.recorded === true, day(D).bedtime);
    await p.reload(); await p.waitForTimeout(2500);
    const gc2 = await p.evaluate(() => window.__gc || []);
    check('開き直しても二重に入れない', !gc2.some(([t, s]) => /create_event|update_event/.test(t) && s === '🌙 就寝'), gc2);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  await b.close(); console.log(ok ? 'ALL OK' : 'SOME NG'); process.exit(ok ? 0 : 1);
})();
