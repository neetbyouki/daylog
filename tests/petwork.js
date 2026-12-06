// ペットと作業の約束（2026-12-06）と、PCの自動シャットダウンの設定・記録
// ・今日の画面で待っている → はじめる → タイマーの横にペット → 終わったら自動で記録（pw: true）と一言 → 守れた
// ・不調・休養の日：5分だけにする／今日はなし（失敗にしない）
// ・途中でやめて記録しない → 待っているに戻る。記録したら守れた
// ・ペットの部屋・夜モードから作る
// ・自動シャットダウン：設定のオンオフ・時刻・0時を過ぎてからゆるくした変更は今夜は効かない・PCへ送る中身・今日の流れの記録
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
  put('pet', 'main', { born: Date.now(), bornDay: addD(D, -10), v: 1, name: 'ぽち', hatchedAt: 1 });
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
  // ── 1. ふつうの日：待っている → はじめる → 最後まで → 自動で記録と一言
  {
    const pw = { id: 'w1', at: at(D, 13, 30), min: 25, what: '絵を描く', madeAt: at(Y, 23, 0), from: 'night', state: 'wait' };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 12, 50), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'normal', pw }); } });
    check('30分より前は小さな予告だけ', !!(await p.$('.pw-soon')) && !(await p.$('.pw-card')), await p.$$eval('.pw-soon', e => e.map(x => x.innerText)));
    await p.clock.setFixedTime(new Date(at(D, 13, 10))); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.click('.mode[data-arg="normal"]'); await p.waitForTimeout(400);
    const card = await p.$eval('.pw-card', e => ({ c: e.className, t: e.innerText })).catch(() => null);
    check('30分前からペットが待っている', card && /wait/.test(card.c) && /絵を描く/.test(card.t) && /25分/.test(card.t) && /はじめる/.test(card.t), card);
    check('ふつうの日は短縮・取り消しを出さない', !(await p.$('[data-act="pwShort"]')) && !(await p.$('[data-act="pwSkip"]')));
    check('自分との約束のすぐ下', await p.evaluate(() => { const y = document.querySelector('.yk-bar'); return !!y && y.nextElementSibling && y.nextElementSibling.classList.contains('pw-card'); }));
    await p.screenshot({ path: 'pw-wait.png', clip: { x: 0, y: 0, width: 420, height: 420 } });
    await p.click('[data-act="pwStart"]'); await p.waitForTimeout(500);
    check('はじめる→タイマーが動く', !!(await p.$('.overlay.tm')) && /ペットと作業：絵を描く/.test(await p.$eval('.tm-what', e => e.innerText)), await p.$eval('.tm-digits', e => e.innerText));
    check('タイマーの横にペット', !!(await p.$('.pw-tm .pet-body')));
    check('約束は作業中に', day(D).pw.state === 'run' && day(D).pw.startAt === at(D, 13, 10), day(D).pw);
    await p.screenshot({ path: 'pw-timer.png' });
    await p.clock.setFixedTime(new Date(at(D, 13, 35) + 2000)); await p.waitForTimeout(800);
    const ents = day(D).entries.filter(e => e.pw);
    check('最後まで終わったら✓なしで記録', ents.length === 1 && ents[0].text === '⏱ ペットと作業：絵を描く（25分）', day(D).entries.map(e => e.text));
    check('約束は守れた（done・一言）', day(D).pw.state === 'done' && day(D).pw.spent === 1500 && !!day(D).pw.say && day(D).pw.entryId === ents[0].id, day(D).pw);
    const say = await p.$eval('.pw-tm-say', e => e.innerText).catch(() => '');
    check('終わりの画面でペットが一言', say && say === day(D).pw.say && !/頑張|がんば/.test(say), say);
    await p.screenshot({ path: 'pw-done.png' });
    await p.click('[data-act="timerReset"]'); await p.click('[data-act="timerClose"]').catch(() => {}); await p.waitForTimeout(300);
    check('終わったらカードは消える', !(await p.$('.pw-card')));
    check('今日の流れにタイマーの記録として残る', /ペットと作業：絵を描く（25分）/.test(await p.$eval('ul.flow', e => e.innerText)));
    // 夜の振り返り
    await p.click('[data-act="openNight"]'); await p.waitForTimeout(300);
    check('夜の振り返りに「ペットと作業」', /ペットと作業\s*25分/.test(await p.$eval('.nv', e => e.innerText)), await p.$eval('.nv', e => e.innerText));
    // 夜モードの「目標と約束」で明日の約束を作る
    await p.click('[data-act="nightNext"]'); await p.waitForTimeout(200); await p.click('[data-act="nightNext"]'); await p.waitForTimeout(300);
    check('目標と約束の段に明日の作業の約束', !!(await p.$('#pw-form')) && /明日、ペットと作業する？/.test(await p.$eval('.sheet', e => e.innerText)));
    await p.fill('#pw-time', '11:00'); await p.dispatchEvent('#pw-time', 'change');
    await p.click(`[data-act="pwFormMin"][data-arg="${T}|night|15"]`); await p.waitForTimeout(150);
    await p.fill('#pw-what', 'メールを返す'); await p.click('[data-act="pwSave"]'); await p.waitForTimeout(400);
    const tp = day(T).pw;
    check('明日の約束になる', tp && tp.at === at(T, 11, 0) && tp.min === 15 && tp.what === 'メールを返す' && tp.from === 'night' && tp.state === 'wait', tp);
    check('置いたら要約が出る', /11:00から15分・メールを返す/.test(await p.$eval('.sheet', e => e.innerText)));
    await p.screenshot({ path: 'pw-night.png' });
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 2. 不調の日：5分だけにする → 5分で記録
  {
    const pw = { id: 'w2', at: at(D, 14, 0), min: 50, what: '', madeAt: at(Y, 23, 0), from: 'night', state: 'wait' };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 13, 50), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'bad', pw }); } });
    const t = await p.$eval('.pw-card', e => e.innerText).catch(() => '');
    check('不調の日はペットから短縮か取り消しを聞く', /5分だけにする？/.test(t) && !!(await p.$('[data-act="pwShort"]')) && !!(await p.$('[data-act="pwSkip"]')), t);
    await p.screenshot({ path: 'pw-soft.png', clip: { x: 0, y: 0, width: 420, height: 420 } });
    await p.click('[data-act="pwShort"]'); await p.waitForTimeout(300);
    check('5分にした', day(D).pw.short === 5 && /今日は5分だけ/.test(await p.$eval('.pw-card', e => e.innerText)), day(D).pw);
    await p.click('[data-act="pwStart"]'); await p.waitForTimeout(300);
    await p.clock.setFixedTime(new Date(at(D, 13, 55) + 2000)); await p.waitForTimeout(800);
    const e = day(D).entries.find(x => x.pw);
    check('5分で記録・守れた', e && e.text === '⏱ ペットと作業（5分）' && day(D).pw.state === 'done', e);
    check('5分の一言', /5分、いっしょにできたね/.test(day(D).pw.say || ''), day(D).pw.say);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 3. 休養の日：今日はなし（失敗にしない）
  {
    const pw = { id: 'w3', at: at(D, 14, 0), min: 25, what: '片づけ', madeAt: at(Y, 23, 0), from: 'night', state: 'wait' };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 14, 5), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'rest', pw }); } });
    await p.click('[data-act="pwSkip"]'); await p.waitForTimeout(300);
    check('今日はなし → skip', day(D).pw.state === 'skip', day(D).pw);
    check('カードは消え、責める言葉はない', !(await p.$('.pw-card')) && !/守れなかった|失敗|残念/.test(await p.evaluate(() => document.body.innerText)));
    check('なしにしたあと、ペットの部屋からまた作れる', await (async () => { await p.click('.pet-mini'); await p.waitForTimeout(300); return !!(await p.$('[data-act="pwFormOpen"]')); })());
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 4. 途中でやめる：記録しない → 待っているに戻る／記録する → 守れた。時間が過ぎたら静かに消える
  {
    const pw = { id: 'w4', at: at(D, 15, 0), min: 25, what: '', madeAt: at(Y, 23, 0), from: 'pet', state: 'wait' };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 15, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'normal', pw }); } });
    await p.click('[data-act="pwStart"]'); await p.waitForTimeout(300);
    await p.clock.setFixedTime(new Date(at(D, 15, 10))); await p.waitForTimeout(400);
    await p.click('[data-act="timerStop"]'); await p.waitForTimeout(300);
    check('途中でやめたら、記録するか聞く', /記録に残す？/.test(await p.$eval('.pw-tm-say', e => e.innerText).catch(() => '')));
    await p.click('[data-act="timerReset"]'); await p.waitForTimeout(300);
    check('記録しなければ「待っている」に戻る（失敗にしない）', day(D).pw.state === 'wait' && !day(D).entries.some(e => e.pw), day(D).pw);
    await p.click('[data-act="timerClose"]'); await p.waitForTimeout(200);
    check('時間内ならまた待っている', !!(await p.$('.pw-card.wait')));
    await p.click('[data-act="pwStart"]'); await p.waitForTimeout(300);
    await p.clock.setFixedTime(new Date(at(D, 15, 22))); await p.waitForTimeout(400);
    await p.click('[data-act="timerStop"]'); await p.waitForTimeout(200); await p.click('[data-act="timerLog"]'); await p.waitForTimeout(300);
    const e = day(D).entries.find(x => x.pw);
    check('途中までを記録したら守れた', e && e.text === '⏱ ペットと作業（12分 / 予定25分）' && day(D).pw.state === 'done', e);
    check('途中までの一言', /12分できた|とちゅうまで/.test(day(D).pw.say || ''), day(D).pw.say);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  {
    const pw = { id: 'w5', at: at(D, 9, 0), min: 25, what: '', madeAt: at(Y, 23, 0), from: 'pet', state: 'wait' };
    const { p, ctx } = await open(b, { time: at(D, 13, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { pw }); } });
    check('時間が過ぎた約束は静かに消える', !(await p.$('.pw-card')) && !(await p.$('.pw-soon')));
    await ctx.close();
  }
  // ── 4b. 端末の保存場所が消えても（claude.ai 版の開き直し・ほかの端末）、どの画面からでもタイマーに戻れる
  {
    const pw = { id: 'w6', at: at(D, 16, 0), min: 25, what: '勉強', madeAt: at(Y, 23, 0), from: 'pet', state: 'wait' };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 16, 0), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'normal', pw }); } });
    await p.click('[data-act="pwStart"]'); await p.waitForTimeout(300);
    await p.clock.setFixedTime(new Date(at(D, 16, 7))); await p.waitForTimeout(400);
    await p.click('[data-act="timerPause"]'); await p.waitForTimeout(400);
    check('止めた状態を記録にも置く', day(D).pw.tm && day(D).pw.tm.state === 'pause' && day(D).pw.tm.left === 18 * 60, day(D).pw.tm);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
    await p.click('[data-act="go"][data-arg="cal"]'); await p.waitForTimeout(300);
    const chip = await p.$eval('[data-act="pwResume"]', e => e.innerText).catch(() => '');
    check('開き直しても、ほかの画面の上に「作業中」', /作業中/.test(chip), chip);
    await p.click('[data-act="pwResume"]'); await p.waitForTimeout(400);
    check('押すとタイマーに戻る（止めたところから）', !!(await p.$('.overlay.tm')) && await p.$eval('.tm-digits', e => e.innerText) === '18:00' && !!(await p.$('.pw-tm')), await p.$eval('.tm-digits', e => e.innerText).catch(() => ''));
    await p.click('[data-act="timerPause"]'); await p.waitForTimeout(200);
    await p.clock.setFixedTime(new Date(at(D, 16, 25) + 2000)); await p.waitForTimeout(800);
    const e = day(D).entries.find(x => x.pw);
    check('戻ったあと最後まで終われば記録', e && e.text === '⏱ ペットと作業：勉強（25分）' && day(D).pw.state === 'done' && !day(D).pw.tm, e);
    await p.click('[data-act="timerReset"]'); await p.waitForTimeout(200); await p.click('[data-act="timerClose"]').catch(() => {});
    check('今日の画面のカードにも「タイマーに戻る」がなくなる', !(await p.$('[data-act="pwResume"]')));
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // 前の版で始めて、途中の時間が残っていない約束：止めた状態で戻る（勝手に記録しない）
  {
    const pw = { id: 'w7', at: at(D, 12, 30), min: 25, what: '勉強', madeAt: at(Y, 23, 0), from: 'pet', state: 'run', startAt: at(D, 12, 26) };
    const { p, ctx, day, errs } = await open(b, { time: at(D, 14, 20), seed: (docs) => { Object.assign(docs.get('days/' + D).data, { mode: 'normal', pw }); } });
    const card = await p.$eval('.pw-card.run', e => e.innerText).catch(() => '');
    check('作業中のカードに「タイマーに戻る」', /タイマーに戻る/.test(card), card);
    await p.click('.pw-card [data-act="pwResume"]'); await p.waitForTimeout(500);
    check('止めた状態で25分から', await p.$eval('.tm-digits', e => e.innerText) === '25:00' && !day(D).entries.some(x => x.pw), await p.$eval('.tm-digits', e => e.innerText).catch(() => ''));
    await p.click('[data-act="timerStop"]'); await p.waitForTimeout(200); await p.click('[data-act="timerReset"]'); await p.waitForTimeout(300);
    check('✕で閉じれば待っているに戻るだけ', day(D).pw.state === 'wait', day(D).pw);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 5. ペットの部屋から作る
  {
    const { p, ctx, day, errs } = await open(b, { time: at(D, 13, 0) });
    await p.click('.pet-mini'); await p.waitForTimeout(300);
    check('ペットの部屋に「作業の約束」', /いっしょに作業する約束/.test(await p.$eval('.pet-room', e => e.innerText)));
    await p.click('[data-act="pwFormOpen"]'); await p.waitForTimeout(200);
    await p.fill('#pw-time', '12:00'); await p.dispatchEvent('#pw-time', 'change');
    await p.click('[data-act="pwSave"]'); await p.waitForTimeout(300);
    check('過ぎた時刻は置けない', !day(D).pw);
    await p.fill('#pw-time', '16:30'); await p.dispatchEvent('#pw-time', 'change');
    await p.click(`[data-act="pwFormMin"][data-arg="${D}|pet|50"]`); await p.waitForTimeout(150);
    await p.fill('#pw-what', '建築の続き'); await p.click('[data-act="pwSave"]'); await p.waitForTimeout(300);
    const w = day(D).pw;
    check('今日の約束を作れる', w && w.at === at(D, 16, 30) && w.min === 50 && w.what === '建築の続き' && w.from === 'pet', w);
    await p.screenshot({ path: 'pw-room.png' });
    await p.click('[data-act="pwFormOpen"]'); await p.waitForTimeout(200);
    check('2つ目は明日になる（1日1つ）', await p.$eval('[data-act="pwFormDay"][aria-pressed="true"]', e => e.innerText) === '明日');
    await p.click('[data-act="pwFormClose"]');
    await p.click(`[data-act="pwDelete"][data-arg="${D}"]`); await p.waitForTimeout(300);
    check('消せる', !day(D).pw, day(D).pw);
    check('画面のエラーなし', !errs.length, errs);
    await ctx.close();
  }
  // ── 6. 自動シャットダウンの設定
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
