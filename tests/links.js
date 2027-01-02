// ノートのリンク（Phase 3・2027-01-02）：[[ で候補・選んでリンク・新規ノート・押して移動・バックリンク・名前の変更に追従・消したノート・行頭の記号
// PC画面の中（?embed=notes&note=番号）：最初からそのノート・PC画面への知らせ（item・notes・open）
const { chromium } = require('playwright');
const fs = require('fs'); const vm = require('vm');
const { D, at, seedDocs } = require('./common');
const html = fs.readFileSync(__dirname + '/.out/daylog.html', 'utf8');
const sbx = { window: {}, document: { addEventListener() {} }, console };
vm.runInNewContext(fs.readFileSync(__dirname + '/../store.js', 'utf8'), sbx);
const { mergeDoc } = sbx.window.DaylogStore;
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const wrap = j => JSON.stringify({ result: '<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>' });
const T0 = Date.now() - 86400e3;
const NOTES = [
  ['nA', { id: 'nA', folder: null, html: '<div>建築のアイデア</div><div>和風の城下町</div>', text: '建築のアイデア\n和風の城下町', title: '建築のアイデア', createdAt: T0, updatedAt: T0 }],
  ['nB', { id: 'nB', folder: null, html: '<div>動画の台本</div><div>最初の10秒</div>', text: '動画の台本\n最初の10秒', title: '動画の台本', createdAt: T0 + 1000, updatedAt: T0 + 1000 }],
  ['nC', { id: 'nC', folder: null, html: '<div>建材の一覧</div>', text: '建材の一覧', title: '建材の一覧', createdAt: T0 + 2000, updatedAt: T0 + 2000 }],
];

async function open(b, { url = 'https://claude.test/', host = null } = {}) {
  let clock = Date.now() - 3600e3; const docs = new Map();
  const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
  for (const [c, id, d] of seedDocs()) put(c, id, d);
  for (const [id, n] of NOTES) put('notes', id, n);
  function api(req) {
    if (req.a === 'load') return [...docs.values()];
    if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
    if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
    if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
    if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
    if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
    return true;
  }
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 900, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(at(D, 15, 0)));
  await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
  const MOCK = `const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') return { payload: await window.__sql(a.query) };
      if (server === 'Google Calendar') return { payload: tool === 'list_events' ? { events: [] } : { id: 'x' } };
      throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'claude.test') return r.abort(); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: u.pathname === '/host' ? host : PAGE }); });
  await p.goto(url); await p.waitForTimeout(2500);
  return { p, ctx, docs, errs, note: id => (docs.get('notes/' + id) || {}).data };
}
const typeSlow = async (p, t) => { for (const ch of t) { await p.keyboard.type(ch); await p.waitForTimeout(20); } };
const endOfBody = p => p.evaluate(() => { const b = document.querySelector('#ne-body'); b.focus(); const r = document.createRange(); r.selectNodeContents(b); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });

(async () => {
  const b = await chromium.launch();
  {
    const { p, ctx, errs, note } = await open(b);
    await p.click('[data-act="go"][data-arg="memos"]'); await p.waitForTimeout(300);
    await p.click('[data-act="memoTab"][data-arg="notes"]'); await p.waitForTimeout(300);
    await p.click('[data-act="noteOpen"][data-arg="nB"]'); await p.waitForTimeout(400);
    check('ノートを開く', (await p.textContent('#ne-body')).includes('動画の台本'));
    await endOfBody(p); await p.keyboard.press('Enter'); await p.keyboard.type('参考：');
    await typeSlow(p, '[[建');
    await p.waitForTimeout(150);
    const opts = await p.$$eval('.ne-lk-i', es => es.map(e => e.textContent));
    check('[[ で候補が出る（名前に含むノート・自分は出ない）', !(await p.isHidden('.ne-lk')) && opts.length === 3 && opts.includes('建築のアイデア') && opts.includes('建材の一覧') && opts[2] === '新規ノート：建', opts);
    await p.screenshot({ path: 'links-pop.png' });
    await typeSlow(p, '築'); await p.waitForTimeout(100);
    check('打つと絞りこむ', JSON.stringify(await p.$$eval('.ne-lk-i', es => es.map(e => e.textContent))) === '["建築のアイデア","新規ノート：建築"]');
    await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    check('Enter でリンクが入り、[[建築 は消える', await p.evaluate(() => { const a = document.querySelector('#ne-body a.nlink'); return !!a && a.textContent === '建築のアイデア' && a.dataset.note === 'nA' && !document.querySelector('#ne-body').textContent.includes('[['); }));
    check('リンクは番号で保存（data-note）', /<a data-note="nA">建築のアイデア<\/a>/.test(note('nB').html || ''), note('nB').html);
    check('候補は閉じる', await p.isHidden('.ne-lk'));

    // 新規ノート
    await typeSlow(p, '[[城の資料'); await p.waitForTimeout(100);
    check('一致するノートがなければ「新規ノート」だけ', JSON.stringify(await p.$$eval('.ne-lk-i', es => es.map(e => e.textContent))) === '["新規ノート：城の資料"]');
    await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    const newId = await p.evaluate(() => [...document.querySelectorAll('#ne-body a.nlink')].pop().dataset.note);
    check('新規ノートを作ってリンク', newId !== 'nA' && note(newId) && note(newId).title === '城の資料' && (note('nB').html || '').includes(`data-note="${newId}"`), { newId, n: note(newId) });
    // Esc で候補だけ閉じる（ノートは閉じない）
    await typeSlow(p, ' [[動'); await p.waitForTimeout(100);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    check('Esc で候補だけ閉じる（ノートは開いたまま）', (await p.isHidden('.ne-lk')) && !!(await p.$('#ne-body')));
    for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace');
    // 行頭の記号
    await p.keyboard.press('Enter'); await p.keyboard.type('- '); await p.keyboard.type('一つ目');
    check('「- 」で箇条書き', await p.evaluate(() => { const li = document.querySelector('#ne-body ul:not(.ck) li'); return !!li && li.textContent === '一つ目'; }));
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('[] '); await p.keyboard.type('やること');
    check('「[] 」でチェックリスト', await p.evaluate(() => { const li = document.querySelector('#ne-body ul.ck li'); return !!li && li.textContent === 'やること'; }));
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('# '); await p.keyboard.type('見出し');
    check('「# 」で見出し', await p.evaluate(() => { const h = document.querySelector('#ne-body h2'); return !!h && h.textContent === '見出し'; }));
    await p.waitForTimeout(900);

    // リンクを押して移動 → バックリンク
    await p.click('#ne-body a.nlink[data-note="nA"]'); await p.waitForTimeout(500);
    check('リンクを押すとそのノートへ', (await p.textContent('#ne-body')).startsWith('建築のアイデア'));
    check('移った先にバックリンク（動画の台本）', !(await p.isHidden('.ne-bl')) && (await p.textContent('.ne-bl')).includes('動画の台本') && (await p.textContent('.ne-bl-n')) === '1');
    await p.screenshot({ path: 'links-back.png' });

    // 名前を変えてもリンクは切れず、名前が追従する
    await p.evaluate(() => { const f = document.querySelector('#ne-body > div'); f.focus(); });
    await p.click('#ne-body > div:first-child', { position: { x: 2, y: 10 } }); await p.keyboard.press('Home'); await p.keyboard.type('和の');
    await p.waitForTimeout(900);
    check('名前を変えた（和の建築のアイデア）', note('nA').title === '和の建築のアイデア', note('nA').title);
    await p.click('.ne-bl-r'); await p.waitForTimeout(500);
    check('バックリンクを押すと戻る', (await p.textContent('#ne-body')).startsWith('動画の台本'));
    check('リンクの名前が新しい名前になる', (await p.textContent('#ne-body a.nlink[data-note="nA"]')) === '和の建築のアイデア');

    // 消したノートへのリンクは薄く、押しても開かない
    await p.click('.ne-back'); await p.waitForTimeout(300);
    await p.click(`[data-act="noteOpen"][data-arg="${newId}"]`); await p.waitForTimeout(400);
    check('新規ノートにもバックリンク', (await p.textContent('.ne-bl')).includes('動画の台本'));
    await p.click('.ne-more'); await p.click('.ne-menu [data-m="del"]'); await p.waitForTimeout(400);
    await p.click('[data-act="noteOpen"][data-arg="nB"]'); await p.waitForTimeout(400);
    check('消したノートへのリンクは薄い（dead）', await p.evaluate(id => document.querySelector(`#ne-body a.nlink[data-note="${id}"]`).classList.contains('dead'), newId));
    await p.click(`#ne-body a.nlink[data-note="${newId}"]`); await p.waitForTimeout(300);
    check('消したノートへのリンクを押しても移らない', (await p.textContent('#ne-body')).startsWith('動画の台本'));
    check('ページのエラーなし', errs.length === 0, errs);
    await ctx.close();
  }
  {
    // PC画面の中
    const HOST = `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="f" src="/?embed=notes&note=nA" style="border:0;width:100vw;height:100vh"></iframe><script>window.got = []; addEventListener('message', e => window.got.push(e.data));</script>`;
    const { p, ctx, errs } = await open(b, { url: 'https://claude.test/host', host: HOST });
    const f = p.frames().find(x => x.url().includes('embed=notes'));
    check('?embed=notes&note=nA で最初からそのノート', (await f.textContent('#ne-body')).startsWith('建築のアイデア'));
    const got = await p.evaluate(() => window.got);
    check('PC画面に「note:nA」を知らせる', got.some(m => m.type === 'item' && m.item === 'note:nA'), got.filter(m => m.type === 'item'));
    const nl = got.filter(m => m.type === 'notes').pop();
    check('PC画面にノートの名前の一覧を知らせる', !!nl && nl.list.some(([id, t]) => id === 'nB' && t === '動画の台本') && nl.list.length === 3, nl);
    // リンクを入れて Ctrl+クリック → PC画面に「開いて」
    await f.evaluate(() => { const b = document.querySelector('#ne-body'); b.focus(); const r = document.createRange(); r.selectNodeContents(b); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await p.keyboard.press('Enter'); await typeSlow(p, '[[動画'); await p.waitForTimeout(100); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    await f.click('#ne-body a.nlink[data-note="nB"]', { modifiers: ['Control'] }); await p.waitForTimeout(200);
    check('Ctrl+クリックは PC画面に「新しいタブで開く」', (await p.evaluate(() => window.got)).some(m => m.type === 'open' && m.item === 'note:nB' && !m.split));
    check('Ctrl+クリックではこの中は移らない', (await f.textContent('#ne-body')).startsWith('建築のアイデア'));
    await f.click('#ne-body a.nlink[data-note="nB"]'); await p.waitForTimeout(400);
    check('ふつうに押すとこの中で移り、PC画面に note:nB を知らせる', (await f.textContent('#ne-body')).startsWith('動画の台本') && (await p.evaluate(() => window.got)).some(m => m.type === 'item' && m.item === 'note:nB'));
    await f.click('.ne-back'); await p.waitForTimeout(300);
    check('ノートを閉じると view:notes を知らせる', (await p.evaluate(() => window.got)).filter(m => m.type === 'item').pop().item === 'view:notes');
    check('ページのエラーなし（PC画面の中）', errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  if (!ok) console.log('SOME NG');
})();
