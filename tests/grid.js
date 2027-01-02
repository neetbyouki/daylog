// 今日の流れの「1時間1ます」（2027-01-02・ためし）：切りかえ・1時間ずつの行・左端の帯・中身・今の線・空いたますの＋・記録の操作（時刻を 15:20 に止める）
const { chromium } = require('playwright');
const fs = require('fs'); const vm = require('vm');
const { D, Y, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const sbx = { window: {}, document: { addEventListener() {} }, console };
vm.runInNewContext(fs.readFileSync(__dirname + '/../store.js', 'utf8'), sbx);
const { mergeDoc } = sbx.window.DaylogStore;

let clock = Date.now() - 3600e3; const docs = new Map();
const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
for (const [c, id, d] of seedDocs()) put(c, id, d);
const day = docs.get('days/' + D).data;
day.entries = [
  { id: 'a1', t: at(D, 10, 40), text: '起きた。少しだるい', mood: 3, body: 2 },
  { id: 'a2', t: at(D, 12, 35), text: 'お昼ごはん。コンビニのパスタ' },
  { id: 'a3', t: at(D, 13, 40), text: '3点出品できた', mood: 4 },
  { id: 'a4', t: at(D, 15, 5), text: '休憩。外の空気を吸った' },
];
put('pc', D, { date: D, first: at(D, 10, 12), last: null, activeMinutes: 200, gameMinutes: 145, games: { 'VALORANT-Win64-Shipping': 125, wallpaperui: 20 }, naps: [],
  sessions: [{ g: 'VALORANT-Win64-Shipping', from: at(D, 11, 5), to: at(D, 12, 20), min: 75 }, { g: 'VALORANT-Win64-Shipping', from: at(D, 13, 30), to: at(D, 14, 20), min: 50 }, { g: 'wallpaperui', from: at(D, 14, 30), to: at(D, 14, 50), min: 20 }] });
function api(req) {
  if (req.a === 'load') return [...docs.values()];
  if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
  if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
  if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
  if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
  if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
  if (req.a === 'err') return true;
  throw new Error('daylog_api: unknown action');
}
const ev = (id, title, d, h1, m1, h2, m2) => ({ id, summary: title, start: { dateTime: new Date(at(d, h1, m1)).toISOString() }, end: { dateTime: new Date(at(d, h2, m2)).toISOString() } });
const EVS = [ev('e0', '散歩', D, 15, 0, 15, 30), ev('e1', 'メルカリ出品', D, 13, 0, 14, 0), ev('e2', '動画編集', D, 16, 0, 18, 0), ev('e3', 'ゆいこさん テストプレイ', D, 20, 0, 21, 0), ev('e4', '参加型', D, 22, 0, 1, 0), ev('bed1', '🌙 寝る時刻', D, 2, 30, 2, 45)];
const wrap = j => JSON.stringify({ result: 'Below ... <untrusted-data-u1> boundaries.\n\n<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>\n\nUse ... <untrusted-data-u1> boundaries.' });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: Number(process.env.W || 420), height: 1400 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(at(D, 15, 20)));
  await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
  const MOCK = `window.__EVS = ${JSON.stringify(EVS)};
    const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') return { payload: await window.__sql(a.query) };
      if (server === 'Google Calendar') { if (tool === 'list_events') return { payload: { events: a.calendarId.startsWith('test-app') ? window.__EVS : [] } }; return { payload: { id: 'x' + Date.now() } }; }
      throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'claude.test') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }); return r.abort(); });
  const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'NG ', n, x]);
  await p.goto('https://claude.test/'); await p.waitForTimeout(2500);
  ok('最初の表示は1時間1ます', !!(await p.$('ul.hg')) && !(await p.$('ul.flow')) && (await p.getAttribute('[data-act="flowGrid"]', 'aria-pressed')) === 'true');
  const G = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('ul.hg > li')];
    const row = h => rows.find(li => li.querySelector(':scope > time').textContent === String(h));
    const txt = h => (row(h) || {}).innerText || '';
    const gm = row(11) && row(11).querySelector('.hg-bar i.gm');
    const now = row(15) && row(15).querySelector('.hg-nowrow'); const now19 = !!(row(19) && row(19).querySelector('.hg-now'));
    return { labels: rows.map(li => li.querySelector(':scope > time').textContent), t13: txt(13), t10: txt(10), t16: txt(16),
      gm: gm ? [gm.style.top, gm.style.height] : null, ev13: !!(row(13) && row(13).querySelector('.hg-bar i:not(.gm):not(.sl)')),
      now: now ? now.innerText.replace(/\s+/g, ' ') : null, t15: txt(15), add19: !!(row(19) && row(19).querySelector('.hg-add')), add17: !!(row(17) && row(17).querySelector('.hg-add')), add12: !!(row(12) && row(12).querySelector('.hg-add')),
      bed: txt(2), past: row(12) && row(12).classList.contains('past'), cur: row(15) && row(15).classList.contains('cur') };
  });
  const BX = await p.evaluate(() => { const rows = [...document.querySelectorAll('ul.hg > li')]; const row = h => rows.find(li => li.querySelector(':scope > time').textContent === String(h));
    const box = h => { const r = row(h); return r ? [...r.querySelectorAll('.hg-box')].map(b => ({ cls: b.className.replace('hg-box', '').trim().split(/\s+/).filter(c => ['st', 'en', 'fill'].includes(c)).join(' '), head: !!b.querySelector('.hg-bh'), txt: b.innerText.replace(/\s+/g, ' ') })) : null; };
    const b16 = row(16) && row(16).querySelector('.hg-box'), b17 = row(17) && row(17).querySelector('.hg-box'), l17 = row(17);
    return { b15: box(15), b16: box(16), b17: box(17), b22: box(22), b23: box(23), b0: box(0),
      join: b16 && b17 ? Math.round(b17.getBoundingClientRect().top - b16.getBoundingClientRect().bottom) : null, bottom17: b17 && l17 ? Math.round(l17.getBoundingClientRect().bottom - b17.getBoundingClientRect().bottom) : null };
  });
  await p.screenshot({ path: __dirname + '/.out/grid.png', fullPage: true });
  ok('起床の時から寝る時刻の時まで1時間ずつ', G.labels.join(',') === '10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2', G.labels.join(','));
  ok('起床の行', /10:12\s*起床/.test(G.t10), G.t10);
  ok('13時のますに予定・記録・ゲーム', /13:00\s*メルカリ出品\s*1時間/.test(G.t13) && /13:40\s*3点出品できた/.test(G.t13) && /13:30\s*Valorant/i.test(G.t13), G.t13);
  ok('左端の帯：ゲーム（11:05〜）を長さで塗る', G.gm && G.gm[0] === '8.3%' && G.gm[1] === '91.7%', JSON.stringify(G.gm));
  ok('左端の帯：予定の色', G.ev13);
  ok('中身があるますは、並びの中に「いま」（15:05 の記録のあと）', G.now === '15:20 いま' && G.cur && /15:05[\s\S]*15:20\s*いま/.test(G.t15), G.t15);
  ok('過ぎた時は薄く', G.past);
  ok('これからの空いたますに＋（予定のある時・過ぎた時には出さない）', G.add19 && !G.add17 && !G.add12, JSON.stringify([G.add19, G.add17, G.add12]));
  ok('予定の時間の中の記録と「いま」は枠の中（15:00〜15:30 散歩に 15:05 の記録・15:20 いま）', BX.b15 && BX.b15.length === 1 && BX.b15[0].cls === 'st en' && /散歩[\s\S]*15:05 休憩[\s\S]*15:20 いま/.test(BX.b15[0].txt), JSON.stringify(BX.b15));
  ok('枠は終わりまで続く：16時に始まり（下まで伸びる）・17時で終わる（18時の線まで）', BX.b16 && BX.b16[0].cls === 'st fill' && BX.b16[0].head && BX.b17 && BX.b17[0].cls === 'en fill' && !BX.b17[0].head, JSON.stringify([BX.b16, BX.b17]));
  ok('時をまたいだ枠はつながって見える（間は時の線の1px）・18時の線まで', BX.join !== null && BX.join <= 1 && BX.bottom17 !== null && BX.bottom17 <= 1, JSON.stringify([BX.join, BX.bottom17]));
  ok('日をまたぐ予定（22時〜1時）：22時に始まり・23時は続き・0時で終わる', BX.b22 && BX.b22[0].cls === 'st fill' && BX.b23 && BX.b23[0].cls === 'fill' && BX.b0 && BX.b0[0].cls === 'en fill', JSON.stringify([BX.b22, BX.b23, BX.b0]));
  ok('寝る時刻の行', /2:30\s*寝る時刻/.test(G.bed), G.bed);
  ok('寝る時刻は1行だけ（カレンダーの「🌙 寝る時刻」と重ならない）', (G.bed.match(/寝る時刻/g) || []).length === 1, G.bed);
  // 今日の輪（dh-）：大きい数字と、起床から今までの時間の帯（ゲーム＞予定＞それ以外）
  const DH = await p.evaluate(() => { const s = document.querySelector('.dh'); return s ? { now: s.querySelector('.dh-now').textContent, sub: s.querySelector('.dh-c > span').textContent, st: [...s.querySelectorAll('.dh-st')].map(x => x.innerText.replace(/\s+/g, '')), leg: [...s.querySelectorAll('.dh-row')].map(x => x.innerText.replace(/\s+/g, '')), segs: s.querySelectorAll('.dh-bar i').length, off: +s.querySelector('.dh-arc').getAttribute('stroke-dashoffset') } : null; });
  ok('今日の輪：今の時刻と就寝までの残り', DH && DH.now === '15:20' && DH.sub === '就寝まで 11:10', JSON.stringify(DH));
  ok('今日の輪：大きい数字の並びはなくした（使い方の行と重なるので）', DH && !DH.st.length, DH && DH.st.join(','));
  ok('時間の使い方：ゲーム2時間5分・予定50分（ゲームと重なる分はゲーム）・それ以外', DH && DH.segs === 3 && DH.leg[0] === 'ゲーム2時間5分' && DH.leg[1] === '予定50分' && /^それ以外\d/.test(DH.leg[2]), DH && DH.leg.join(','));
  ok('輪は起床から寝る時刻までの進み具合（3割ほど）', DH && DH.off > 180 && DH.off < 220, DH && DH.off);
  await p.click('ul.hg .hg-en button.more'); await p.waitForTimeout(300);
  ok('記録の「…」で操作が出る', !!(await p.$('ul.hg .en-menu')));
  await p.reload(); await p.waitForTimeout(2500);
  ok('開き直しても1時間1ますのまま', !!(await p.$('ul.hg')));
  await p.click('[data-act="flowGrid"]'); await p.waitForTimeout(400);
  ok('押すとふつうの流れ（端末が覚える）', !!(await p.$('ul.flow')) && !(await p.$('ul.hg')) && await p.evaluate(() => localStorage.getItem('daylog-flow-grid') === '0'));
  await p.reload(); await p.waitForTimeout(2500);
  ok('開き直してもふつうの流れのまま', !!(await p.$('ul.flow')));
  ok('画面のエラーなし', !errs.length, errs.join(' / '));
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '');
  await b.close();
  const bad = R.filter(r => r[0] !== 'OK '); console.log(bad.length ? 'SOME NG' : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})();
