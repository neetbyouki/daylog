// ペットを消したあと（2026-12-30）：どの画面にもペット・作業の約束が出ない。古いデータが残っていても落ちない
// 自動シャットダウンの設定（2026-12-06・petwork から移した）：オンオフ・時刻・0時を過ぎたゆるい変更は今夜効かない・PCへ送る中身・今日の流れの記録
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
  // ── 1. ペットの姿・作業の約束・夜のペットの一言が、どこにも出ない（古いデータが残っていても）
  {
    const { p, ctx, errs } = await open(b, { time: at(D, 13, 10), seed: (docs, put) => {
      Object.assign(docs.get('days/' + D).data, { mode: 'normal', pw: { id: 'w1', at: at(D, 13, 30), min: 25, what: '古い約束', state: 'wait' }, pet: { fed: 1 }, quiz: { qs: [] } });
      put('pet', 'main', { born: Date.now(), name: 'ぽち', v: 1 }); put('petchat', 'c1', { role: 'assistant', text: 'やあ', at: 1 });
    } });
    const noPet = async where => { const t = await p.evaluate(() => document.body.innerText); const el = await p.$('.pet-mini, .pet-lane, .pet-body, .pw-card, .pw-soon, .np, .pet-room, [data-act="petOpen"], [data-act="pwStart"]'); check(where + 'にペットが出ない', !el && !/ペット|ぽち|古い約束/.test(t), t.slice(0, 200)); };
    await noPet('今日の画面');
    for (const v of ['tasks', 'memos', 'cal', 'sky']) { await p.click(`[data-act="go"][data-arg="${v}"]`); await p.waitForTimeout(400); await noPet(v + ' の画面'); }
    check('星空の凡例に「ペットと作業」がない', !/ペットと作業/.test(await p.evaluate(() => (document.querySelector('.legend') || {}).innerText || '')));
    await p.click('[data-act="go"][data-arg="today"]'); await p.waitForTimeout(300);
    await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(400); await noPet('設定');
    await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(300);
    await p.click('[data-act="openNight"]'); await p.waitForTimeout(400);
    const steps = await p.$$eval('.steps-dots i', e => e.length);
    check('夜モードは3つ（振り返り・締め・星座）', steps === 3, steps);
    check('振り返りに「ペットと作業する？」がない', !/ペット/.test(await p.$eval('.sheet', e => e.innerText)));
    await p.click('[data-act="nightNext"]'); await p.waitForTimeout(300); await p.click('[data-act="nightNext"]'); await p.waitForTimeout(500);
    check('締めの次は星座', /今日の星座/.test(await p.$eval('.sheet', e => e.innerText)));
    await p.evaluate(() => document.querySelector('[data-act="nightFinish"]').click()); await p.waitForTimeout(400);
    // タイマー：ふつうに使えて、記録に pw は付かない
    await p.click('[data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(300);
    check('ペットと話す入口がない', await p.evaluate(() => typeof window.daylogChat === 'undefined'));
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 2. 自動シャットダウンの設定（petwork から移した）
  {
    const { p, ctx, docs, errs } = await open(b, { time: at(D, 13, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { shutdown: { planned: '01:30', at: at(D, 1, 45), ext: true, how: 'hibernate' } }); } });
    const set = () => docs.get('settings/main').data; const pc = () => (docs.get('pcconfig/main') || {}).data || {};
    check('今日の流れに自動シャットダウンの記録', /PCを自動で終了（休止状態・15分延長・設定 01:30）/.test(await p.$eval('ul.flow', e => e.innerText)), await p.$eval('ul.flow', e => e.innerText));
    await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(300);
    check('設定に自動シャットダウン（はじめはオフ）', await p.$eval('[data-act="sdToggle"]', e => e.getAttribute('aria-checked')) === 'false');
    await p.click('[data-act="sdToggle"]'); await p.waitForTimeout(600);
    check('オンにする（昼の変更はすぐ効く）', set().autoShutdown.on === true && set().autoShutdown.time === '01:30' && !set().autoShutdown.night, set().autoShutdown);
    check('時刻の欄が出る（初期値 1:30）', await p.$eval('#sd-time', e => e.value) === '01:30');
    check('PCへ送る', pc().shutdown && pc().shutdown.on === true && pc().shutdown.time === '01:30', pc().shutdown);
    await p.fill('#sd-time', '02:00'); await p.dispatchEvent('#sd-time', 'change'); await p.waitForTimeout(500);
    check('昼に遅らせても今夜から効く', set().autoShutdown.time === '02:00' && !set().autoShutdown.night && pc().shutdown.time === '02:00', set().autoShutdown);
    await p.screenshot({ path: 'sd-settings.png' });
    // 0時を過ぎてから遅らせる・オフにする → 今夜は前のまま
    await p.clock.setFixedTime(new Date(at(D, 0, 40))); await p.waitForTimeout(200);
    await p.fill('#sd-time', '03:00'); await p.dispatchEvent('#sd-time', 'change'); await p.waitForTimeout(500);
    const a1 = set().autoShutdown;
    check('0時を過ぎて遅らせたら、今夜は前の時刻', a1.time === '03:00' && a1.night && a1.night.date === D && a1.night.on === true && a1.night.time === '02:00', a1);
    check('「今夜は02:00のまま」と出る', /今夜は02:00のまま/.test(await p.evaluate(() => document.body.innerText)));
    await p.click('[data-act="sdToggle"]'); await p.waitForTimeout(500);
    const a2 = set().autoShutdown;
    check('0時を過ぎてオフにしても、今夜は前のまま', a2.on === false && a2.night && a2.night.time === '02:00' && a2.night.on === true, a2);
    check('PCにも今夜の分を送る', pc().shutdown && pc().shutdown.on === false && pc().shutdown.night && pc().shutdown.night.time === '02:00', pc().shutdown);
    await p.click('[data-act="sdToggle"]'); await p.waitForTimeout(400);
    await p.fill('#sd-time', '01:00'); await p.dispatchEvent('#sd-time', 'change'); await p.waitForTimeout(500);
    const a3 = set().autoShutdown;
    check('0時を過ぎても、早める変更はすぐ効く（今夜の分はそのまま、きびしい方が効く）', a3.on === true && a3.time === '01:00' && a3.night && a3.night.time === '02:00', a3);
    check('早めたときは「のまま」を出さない', !/今夜は02:00のまま/.test(await p.$eval('.item:has([data-act="sdToggle"])', e => e.innerText)));
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
