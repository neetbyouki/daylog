// PC画面のパネル用の画面（Phase 6）：?embed=notes（ノートだけ）・?embed=memos（ひとことだけ）・?embed=timer（タイマーだけ）
// タイマーは端末の控え（daylog-timer）を共有しているので、別のパネルで動かしても合う。スマホ（iframe でない）は今まで通り
// 本物の画面（claude.ai 版の作り）を iframe に入れて確かめる。サーバーは作り物
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const { D, at, seedDocs } = require('./common');
const ROOT = path.join(__dirname, '..');
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const html = fs.readFileSync(path.join(__dirname, '.out/daylog.html'), 'utf8');
const sbx = { window: {}, document: { addEventListener() {} }, console };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'store.js'), 'utf8'), sbx);
const { mergeDoc } = sbx.window.DaylogStore;
const wrap = j => JSON.stringify({ result: '<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>' });

async function open(b, frames, { vw = 1200, vh = 800, top = false } = {}) {
  let clock = Date.now() - 3600e3; const docs = new Map();
  const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
  for (const [c, id, d] of seedDocs()) put(c, id, d);
  put('notes', 'nA', { id: 'nA', title: '建築のアイデア', html: '<div>建築のアイデア</div><div>城</div>', text: '建築のアイデア\n城', createdAt: 1, updatedAt: 2 });
  put('memos', 'm1', { id: 'm1', text: '牛乳を買う', createdAt: 3 });
  put('tasks', 'tA', { id: 'tA', title: '台本を書く', status: 'open', createdAt: 4, steps: [] });
  const api = req => {
    if (req.a === 'load') return [...docs.values()];
    if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
    if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
    if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
    if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
    if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
    return true;
  };
  const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: vw, height: vh } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(at(D, 15, 0)) });
  await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
  const MOCK = `const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
    if (server === 'Supabase') return { payload: await (window.__sql || parent.__sql)(a.query) };
    if (server === 'Google Calendar') return { payload: tool === 'list_events' ? { events: [] } : { id: 'x' } };
    throw { code: 'server_not_connected' }; } };
    window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
  const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
  const HOST = `<!doctype html><meta charset="utf-8"><body style="margin:0;display:flex">${frames.map((s, i) => `<iframe id="f${i}" src="/${s}" style="border:0;flex:1;height:100vh"></iframe>`).join('')}<script>window.got = []; addEventListener('message', e => window.got.push(e.data));</script>`;
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'claude.test') return r.abort(); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: u.pathname === '/host' ? HOST : PAGE }); });
  await p.goto(top ? 'https://claude.test/' + frames[0] : 'https://claude.test/host'); await p.waitForTimeout(3000);
  const fr = s => p.frames().find(x => x.url().endsWith(s));
  return { p, ctx, errs, fr, docs };
}
const items = p => p.evaluate(() => window.got.filter(m => m && m.type === 'item').map(m => m.item));

(async () => {
  const b = await chromium.launch();
  // ノート・メモ（ひとこと）を別々のパネルで
  {
    const { p, ctx, errs, fr } = await open(b, ['?embed=notes', '?embed=memos']);
    const n = fr('?embed=notes'), m = fr('?embed=memos');
    check('ノートのパネル：見出しは「ノート」', (await n.textContent('.top h1')).includes('ノート'), await n.textContent('.top h1'));
    check('ノートのパネル：ひとこと／ノートの切りかえなし', !(await n.$('.mtabs')));
    check('ノートのパネル：ノートの一覧', /建築のアイデア/.test(await n.textContent('main')) && !/牛乳を買う/.test(await n.textContent('main')));
    check('メモのパネル：見出しは「メモ」・切りかえなし', (await m.textContent('.top h1')).includes('メモ') && !(await m.$('.mtabs')));
    check('メモのパネル：ひとことだけ（書く欄あり）', !!(await m.$('#memo-text')) && /牛乳を買う/.test(await m.textContent('main')) && !/建築のアイデア/.test(await m.textContent('main')));
    let it = await items(p);
    check('PC画面に view:notes と view:memos を知らせる', it.includes('view:notes') && it.includes('view:memos'), it);
    await n.click('[data-act="noteOpen"][data-arg="nA"]', { button: 'right' }); await p.waitForTimeout(200);
    check('ノートの行を右クリック → メニュー（新しいタブで開く・右に分割・ゴミ箱へ）', /新しいタブで開く/.test(await n.textContent('.cm')) && /右に分割/.test(await n.textContent('.cm')) && /ゴミ箱へ/.test(await n.textContent('.cm')));
    await n.click('.cm button:has-text("新しいタブで開く")'); await p.waitForTimeout(200);
    check('「新しいタブで開く」で PC画面に note:nA を開かせる', await p.evaluate(() => window.got.some(m => m && m.type === 'open' && m.item === 'note:nA')) && !(await n.$('.cm')));
    await m.click('li.memo', { button: 'right' }); await p.waitForTimeout(200);
    check('メモの行を右クリック → タスクにする・削除', /タスクにする/.test(await m.textContent('.cm')) && /削除/.test(await m.textContent('.cm')));
    await m.press('body', 'Escape'); await p.waitForTimeout(100);
    check('Esc でメニューが閉じる', !(await m.$('.cm')));
    await n.click('[data-act="noteOpen"][data-arg="nA"]'); await p.waitForTimeout(400);
    check('ノートを開くと note:nA', (await items(p)).pop() === 'note:nA');
    await n.click('.ne-back'); await p.waitForTimeout(300);
    check('閉じると view:notes に戻る（メモにならない）', (await items(p)).pop() === 'view:notes');
    check('パネルの中は html.embed（題は細い帯）', await n.evaluate(() => document.documentElement.classList.contains('embed') && document.querySelector('.top').getBoundingClientRect().height <= 41));
    await p.screenshot({ path: path.join(__dirname, '.out', 'panels-memo-note.png') });
    check('ページのエラーなし（メモ・ノート）', errs.length === 0, errs);
    await ctx.close();
  }
  // タイマー：専用のパネルと、タスクのパネル
  {
    const { p, ctx, errs, fr } = await open(b, ['?embed=timer', '?embed=tasks'], { vw: 1400 });
    const t = fr('?embed=timer'), k = fr('?embed=tasks');
    check('タイマーのパネル：最初からタイマー', await t.isVisible('.overlay.tm'));
    check('タイマーのパネル：戻るボタンなし', !(await t.$('.tm-top [data-act="timerClose"]')));
    check('タイマーのパネル：view:timer を知らせる', (await items(p)).includes('view:timer'), await items(p));
    await t.press('body', 'Escape'); await p.waitForTimeout(200);
    check('Esc でも閉じない', await t.isVisible('.overlay.tm'));
    await t.fill('#tm-purpose', '動画編集'); await t.click('#tm-start'); await p.waitForTimeout(600);
    check('タイマーのパネルで始められる', (await t.textContent('#tm-state')).includes('まで'));
    check('タスクのパネルのボタンにも残り時間が出る（同じ端末の控えを共有）', !!(await k.$('#tm-chip-t')), await k.textContent('.tm-btn').catch(() => ''));
    await k.click('[data-act="timerOpen"]'); await p.waitForTimeout(300);
    check('タスクのパネルで開いても同じタイマー（目的が同じ）', (await k.textContent('.tm-what')).includes('動画編集'));
    await k.click('[data-act="timerPause"]'); await p.waitForTimeout(500);
    check('片方で一時停止すると、もう片方も一時停止', (await t.textContent('#tm-state')).includes('一時停止'), await t.textContent('#tm-state'));
    await k.click('[data-act="timerClose"]'); await p.waitForTimeout(200);
    await k.click('li.task .title', { button: 'right' }); await p.waitForTimeout(200);
    check('タスクの行を右クリック → 完了・保留箱へ・削除', /完了/.test(await k.textContent('.cm')) && /保留箱へ/.test(await k.textContent('.cm')));
    await k.click('.cm button:has-text("保留箱へ")'); await p.waitForTimeout(400);
    check('メニューの「保留箱へ」で保留箱に入る', /保留箱（1）/.test(await k.textContent('main')));
    check('タスクのパネルのタイマーは閉じられる', !(await k.$('.overlay.tm')));
    await p.screenshot({ path: path.join(__dirname, '.out', 'panels-timer.png') });
    await p.evaluate(() => document.getElementById('f0').contentWindow.postMessage({ src: 'daylog-desk', type: 'err', kind: 'desk:error', msg: 'PC画面のエラー（テスト）', stack: '' }, location.origin)); await p.waitForTimeout(300);
    check('PC画面から渡されたエラーをエラーの記録に入れる', (await t.evaluate(() => localStorage.getItem('daylog-errq') || '')).includes('PC画面のエラー（テスト）'));
    check('ページのエラーなし（タイマー）', errs.length === 0, errs);
    await ctx.close();
  }
  // 広い今日のパネル：2列
  {
    const { p, ctx, errs, fr } = await open(b, ['?embed=today'], { vw: 1300 });
    const t = fr('?embed=today'); await p.waitForTimeout(300);
    check('広い今日のパネルは2列（左：輪／右：今日の流れ）', await t.evaluate(() => getComputedStyle(document.querySelector('.tdc')).display === 'grid' && document.querySelector('.tdc-r').getBoundingClientRect().left > document.querySelector('.tdc-l').getBoundingClientRect().right));
    await p.screenshot({ path: path.join(__dirname, '.out', 'panels-today-2col.png') });
    check('ページのエラーなし（今日の2列）', errs.length === 0, errs);
    await ctx.close();
  }
  // 広いノートのパネル：右に情報の列（バックリンク・リンク・情報）
  {
    const { p, ctx, errs, fr } = await open(b, ['?embed=notes&note=nA'], { vw: 1100 });
    const n = fr('?embed=notes&note=nA'); await p.waitForTimeout(500);
    check('広いノートのパネルは右に情報の列', await n.isVisible('.ne-side') && /バックリンク/.test(await n.textContent('.ne-side')) && /文字/.test(await n.textContent('.ne-side')));
    await p.screenshot({ path: path.join(__dirname, '.out', 'panels-note-side.png') });
    check('ページのエラーなし（ノートの情報）', errs.length === 0, errs);
    await ctx.close();
  }
  // スマホ（iframe でない）は今まで通り
  {
    const { p, ctx } = await open(b, ['?embed=notes'], { vw: 420, top: true });
    check('iframe でなければ ?embed=notes でも今まで通り（今日・下のタブあり）', !!(await p.$('.nav')) && !(await p.$('.ne-host')));
    await p.click('.nav [data-act="go"][data-arg="memos"]'); await p.waitForTimeout(300);
    check('スマホのメモはひとこと／ノートの切りかえあり', !!(await p.$('.mtabs')));
    check('スマホは html.embed なし', !(await p.evaluate(() => document.documentElement.classList.contains('embed'))));
    check('スマホの今日は1列のまま', await p.evaluate(() => { const e = document.querySelector('.tdc'); return !e || getComputedStyle(e).display === 'block'; }));
    await p.click('.nav [data-act="go"][data-arg="tasks"]'); await p.waitForTimeout(300);
    check('タスクの目標は保留箱の下', await p.evaluate(() => { const f = document.querySelector('details[data-fold="foldHeld"]'), g = document.querySelector('.card.goals'); return !!f && !!g && !!(f.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); }));
    await p.click('.t-dense'); await p.waitForTimeout(300);
    check('行の間隔のボタンで詰める（設定に残る）', !!(await p.$('ul.tasks.dense, .tasks.dense')) || (await p.evaluate(() => document.querySelector('.t-dense').getAttribute('aria-pressed'))) === 'true');
    await p.screenshot({ path: path.join(__dirname, '.out', 'panels-tasks-dense.png'), fullPage: true });
    await p.click('.t-dense'); await p.waitForTimeout(200);
    await p.click('[data-act="timerOpen"]'); await p.waitForTimeout(300);
    check('スマホのタイマーは戻るボタンあり', !!(await p.$('.tm-top [data-act="timerClose"]')));
    await p.click('[data-act="timerClose"]'); await p.click('[data-act="toggleSettings"]'); await p.waitForTimeout(300);
    check('claude.ai 版の設定には「PC画面」を出さない（Web版だけ）', !(await p.$('a[href="desk/"]')));
    await ctx.close();
  }
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
