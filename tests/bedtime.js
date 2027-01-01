// 寝る時刻（2026-12-30）：自分で決める。設定の毎日の寝る時刻・今日だけ変える・前の目安は置きかえる・「目安」の言葉は出さない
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
  {
    const { p, ctx, docs, errs } = await open(b, { time: at(D, 15, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'normal', bedtime: { time: '03:00', by: 'calc', reason: '前の晩の就寝時刻と昼寝の記録から計算した目安。', at: 1 } }); } });
    const day = () => (docs.get('days/' + D) || {}).data || {}; const set = () => docs.get('settings/main').data;
    await p.waitForTimeout(500);
    check('前の「目安」（計算）は設定の寝る時刻（はじめは02:30）に置きかわる', day().bedtime.time === '02:30' && day().bedtime.by === 'set', day().bedtime);
    let t = await p.$eval('ul.flow', e => e.innerText);
    check('今日の流れの最後は「寝る時刻 02:30」', /02:30\s*寝る時刻/.test(t) && !/目安/.test(t), t.slice(-120));
    check('出し直すボタンはなく、鉛筆で変えられる', !(await p.$('[data-act="proposeBed"]')) && !!(await p.$(`[data-act="timeFix"][data-arg="bed:${D}"]`)));
    await p.click(`[data-act="timeFix"][data-arg="bed:${D}"]`); await p.waitForTimeout(200);
    await p.fill('#tf-time', '01:45'); await p.click('[data-act="timeFixSave"]'); await p.waitForTimeout(500);
    check('今日だけ 01:45 にできる', day().bedtime.time === '01:45' && day().bedtime.by === 'user' && set().bedTime !== '01:45', [day().bedtime, set().bedTime]);
    check('流れにも出る', /01:45\s*寝る時刻/.test(await p.$eval('ul.flow', e => e.innerText)));
    await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(300);
    check('設定に「寝る時刻」（02:30）と「寝る時刻の通知」', await p.$eval('#bed-time', e => e.value) === '02:30' && /寝る時刻の通知/.test(await p.evaluate(() => document.body.innerText)) && !/目安/.test(await p.evaluate(() => document.body.innerText)));
    await p.fill('#bed-time', '02:00'); await p.dispatchEvent('#bed-time', 'change'); await p.waitForTimeout(500);
    check('設定を変えても、今日だけ変えた分はそのまま', set().bedTime === '02:00' && day().bedtime.time === '01:45', [set().bedTime, day().bedtime]);
    check('PCへ寝る時刻を送る', ((docs.get('pcconfig/main') || {}).data || {}).bedtime === '01:45', (docs.get('pcconfig/main') || {}).data);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  {
    const { p, ctx, docs, errs } = await open(b, { time: at(D, 15, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: null, bedtime: null }); docs.get('settings/main').data.bedTime = '01:30'; } });
    const day = () => (docs.get('days/' + D) || {}).data || {}; const set = () => docs.get('settings/main').data;
    check('体調モードを決めるまでは置かない', !day().bedtime, day().bedtime);
    await p.click('.mode[data-arg="normal"]').catch(() => p.click('[data-act="setMode"][data-arg="normal"]')); await p.waitForTimeout(600);
    check('体調モードを決めたら、設定の寝る時刻（01:30）が今日の寝る時刻になる', day().bedtime && day().bedtime.time === '01:30' && day().bedtime.by === 'set', day().bedtime);
    await p.evaluate(() => { const b = document.querySelector('[data-act="closeSheet"]'); if (b) b.click(); }); await p.waitForTimeout(200);
    await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(300);
    await p.fill('#bed-time', '02:15'); await p.dispatchEvent('#bed-time', 'change'); await p.waitForTimeout(500);
    check('今日だけ変えていなければ、設定を変えると今日も変わる', set().bedTime === '02:15' && day().bedtime.time === '02:15', [set().bedTime, day().bedtime]);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
