// PC画面（desk/）：サイドバー・タブ・右クリック・コマンド検索・保存と復元・パネルの中の Daylog（?embed=画面）
// Phase 2：パネルの分割（ボタン・右クリック・ドラッグで端へ）・境目の大きさ・パネルをまたぐ移動・ワークスペース・Phase 1 の保存からの引っ越し
// desk/ は desk-src を組み立てたもの（cd desk-src && npm run build）。パネルの中身は作り物のページにして、シェルの動きだけを見る
// 後半は本物の画面（claude.ai 版）を ?embed=tasks で iframe の中に開き、下のタブが消えて知らせが届くかを見る
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const { D, at, seedDocs } = require('./common');
const ROOT = path.join(__dirname, '..');
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// パネルの中の作り物：?embed= を出し、ボタンで「画面が変わった」、Ctrl+キーで「ショートカット」を PC画面に送る（本物と同じく、フォーカスがパネルの中にあっても効く）
const STUB = `<!doctype html><meta charset="utf-8"><body style="background:#000;color:#fff"><h1 id="v"></h1><button id="go">go</button><script>
const v = new URLSearchParams(location.search).get('embed'); document.getElementById('v').textContent = v;
document.getElementById('go').onclick = () => parent.postMessage({ src: 'daylog', type: 'view', view: 'settings' }, location.origin);
const P = m => parent.postMessage(Object.assign({ src: 'daylog' }, m), location.origin);
for (const [id, m] of [['notes', { type: 'notes', list: [['nA', '建築のアイデア'], ['nB', '動画の台本']] }], ['note', { type: 'item', item: 'note:nA' }], ['open', { type: 'open', item: 'note:nB' }], ['opensplit', { type: 'open', item: 'note:nA', split: true }]]) { const b = document.createElement('button'); b.id = id; b.textContent = id; b.onclick = () => P(m); document.body.appendChild(b); }
window.fromDesk = []; addEventListener('message', e => { if (e.data && e.data.src === 'daylog-desk') window.fromDesk.push(e.data); });
addEventListener('keydown', e => { if (e.ctrlKey && e.key !== 'Control' && e.key !== 'Shift') { e.preventDefault(); parent.postMessage({ src: 'daylog', type: 'key', key: e.key.length === 1 ? e.key.toLowerCase() : e.key, shift: e.shiftKey }, location.origin); } });
</script>`;

async function shell(b, { session = true, width = 1400, v1 = null } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: 860 } });
  if (session) await ctx.addInitScript(() => { try { localStorage.setItem('sb-test-auth-token', '{}'); } catch (_) {} });
  if (v1) await ctx.addInitScript(v => { try { if (!localStorage.getItem('daylog-desk-v2')) localStorage.setItem('daylog-desk-v1', v); } catch (_) {} }, JSON.stringify(v1));
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'daylog.test') return r.abort();
    if (u.pathname === '/daylog/' || u.pathname === '/daylog/index.html') return r.fulfill({ contentType: TYPES['.html'], body: STUB });
    let f = path.join(ROOT, decodeURIComponent(u.pathname.replace(/^\/daylog\//, '')));
    if (f.endsWith(path.sep) || f.endsWith('/desk')) f = path.join(f, 'index.html');
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://daylog.test/daylog/desk/'); await p.waitForTimeout(600);
  return { ctx, p, errs };
}
const tabs = (p, sel = '.leaf') => p.$$eval(sel + ' .tab', els => els.map(e => (e.classList.contains('on') ? '*' : '') + (e.classList.contains('pinned') ? '^' : '') + e.title));
const sideW = p => p.$eval('.sb', e => Math.round(e.getBoundingClientRect().width));

(async () => {
  if (!fs.existsSync(path.join(ROOT, 'desk/index.html'))) { console.log('NG  desk/ がない（cd desk-src && npm run build）'); process.exit(1); }
  const b = await chromium.launch();
  {
    const { ctx, p, errs } = await shell(b);
    check('最初は「今日」のタブが1つ', JSON.stringify(await tabs(p)) === '["*今日"]', await tabs(p));
    check('パネルの中は ?embed=today', (await p.$eval('.frames iframe:not([hidden])', f => f.getAttribute('src'))) === '../?embed=today');
    check('サイドバーの「今日」が選ばれている', (await p.$eval('.sb-row.on', e => e.textContent)).includes('今日'));

    await p.click('.sb nav .sb-row:has-text("タスク")'); await p.waitForTimeout(150);
    check('サイドバーで開くと新しいタブ', JSON.stringify(await tabs(p)) === '["今日","*タスク"]', await tabs(p));
    await p.click('.sb nav .sb-row:has-text("今日")'); await p.waitForTimeout(150);
    check('同じものは今あるタブに移る（増えない）', JSON.stringify(await tabs(p)) === '["*今日","タスク"]', await tabs(p));
    check('切りかえてもパネルは作り直さない（2つとも生きている）', (await p.$$('.frames iframe')).length === 2);
    await p.click('.sb nav .sb-row:has-text("メモ")', { modifiers: ['Control'] }); await p.click('.sb nav .sb-row:has-text("メモ")', { modifiers: ['Control'] }); await p.waitForTimeout(150);
    check('Ctrl+クリックは新しいタブ（同じものを2つ開ける）', JSON.stringify(await tabs(p)) === '["今日","メモ","*メモ","タスク"]', await tabs(p));

    await p.hover('.tab.on'); await p.click('.tab.on .tab-x'); await p.waitForTimeout(150);
    check('× で閉じると隣のタブへ', JSON.stringify(await tabs(p)) === '["今日","メモ","*タスク"]', await tabs(p));
    await p.keyboard.press('Control+Shift+T'); await p.waitForTimeout(150);
    check('Ctrl+Shift+T で閉じたタブが戻る', (await tabs(p)).includes('*メモ') && (await tabs(p)).length === 4, await tabs(p));
    await p.click('.tab:has-text("今日")', { button: 'middle' }); await p.waitForTimeout(150);
    check('中ボタンで閉じる', !(await tabs(p)).some(t => t.includes('今日')), await tabs(p));

    // ドラッグで並べかえ（最後のタブを先頭へ）
    const before = await tabs(p);
    await p.locator('.tab').last().dragTo(p.locator('.tab').first(), { targetPosition: { x: 4, y: 10 } }); await p.waitForTimeout(150);
    const after = await tabs(p);
    check('ドラッグで並べかえ', after[0].replace('*', '') === before[before.length - 1].replace('*', '') && after.length === before.length, { before, after });

    // 右クリック → 固定。固定は先頭に並び、× がなく、「他のタブを閉じる」でも残る
    await p.click('.tab:has-text("タスク")', { button: 'right' }); await p.waitForTimeout(100);
    check('タブの右クリックでメニュー', await p.isVisible('.menu') && (await p.$$eval('.menu button', bs => bs.map(x => x.textContent))).join('|').includes('タブを固定'));
    await p.click('.menu button:has-text("タブを固定")'); await p.waitForTimeout(150);
    check('固定したタブは先頭・× なし', (await tabs(p))[0].includes('^') && !(await p.$('.tab.pinned .tab-x')), await tabs(p));
    await p.click('.tab:not(.pinned)', { button: 'right' }); await p.click('.menu button:has-text("他のタブを閉じる")'); await p.waitForTimeout(150);
    check('他のタブを閉じても固定は残る', (await tabs(p)).length === 2 && (await tabs(p))[0].includes('^タスク'), await tabs(p));
    await p.keyboard.press('Escape');

    // パネルの中の Daylog からの知らせ
    const shown = await p.$eval('.frames iframe:not([hidden])', x => x.getAttribute('src'));
    const fr = p.frames().find(f => f.url().endsWith(shown.slice(2)));
    check('古い版の Daylog が出てきても下のタブを消す（PC画面から消す）', await fr.evaluate(() => !!document.getElementById('desk-embed')));
    await fr.click('#go'); await p.waitForTimeout(150);
    check('中で画面が変わるとタブの名前も変わる', (await tabs(p)).some(t => t === '*設定'), await tabs(p));
    const w0 = await sideW(p);
    await fr.focus('body'); await fr.press('body', 'Control+b'); await p.waitForTimeout(150);
    check('中で押した Ctrl+B でもサイドバーが閉じる', (await sideW(p)) === 64, [w0, await sideW(p)]);
    await p.keyboard.press('Control+b'); await p.waitForTimeout(150);
    check('Ctrl+B でもう一度開く', (await sideW(p)) === w0);

    // 幅を変えて、読み直しても残る
    const g = await (await p.$('.sb-grip')).boundingBox();
    await p.mouse.move(g.x + g.width / 2, g.y + 200); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2 + 80, g.y + 200, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(100);
    const w1 = await sideW(p);
    check('右の端をつまんで幅を変える', w1 > w0 + 60, [w0, w1]);
    const keep = await tabs(p);
    await p.reload(); await p.waitForTimeout(600);
    check('読み直してもサイドバーの幅が残る', Math.abs((await sideW(p)) - w1) <= 1, [w1, await sideW(p)]);
    check('読み直してもタブ・順番・選択・固定が戻る', JSON.stringify(await tabs(p)) === JSON.stringify(keep), { keep, now: await tabs(p) });

    // コマンド検索
    await p.keyboard.press('Control+k'); await p.waitForTimeout(100);
    check('Ctrl+K でコマンド検索', await p.isVisible('.pal'));
    await p.keyboard.type('星空'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    check('検索して Enter で開く', (await tabs(p)).includes('*星空') && !(await p.$('.pal')), await tabs(p));

    // 最近の項目：検索・右クリックで履歴から削除
    const rec = await p.$$eval('.sb-recent .sb-row .sb-l', es => es.map(e => e.textContent));
    check('最近の項目が新しい順に並ぶ', rec[0] === '星空' && rec.length >= 3, rec);
    await p.fill('.sb-q input', 'タス'); await p.waitForTimeout(100);
    check('最近を検索できる', JSON.stringify(await p.$$eval('.sb-recent .sb-row .sb-l', es => es.map(e => e.textContent))) === '["タスク"]');
    await p.click('.sb-recent .sb-row', { button: 'right' }); await p.click('.menu button:has-text("履歴から削除")'); await p.waitForTimeout(100);
    check('履歴から削除', (await p.textContent('.sb-recent')).includes('該当なし'));
    await p.fill('.sb-q input', '');
    await p.click('.sb nav .sb-row:has-text("カレンダー")', { button: 'right' }); await p.click('.menu button:has-text("ピン留め")'); await p.waitForTimeout(100);
    check('ピン留めがサイドバーに出る', (await p.$$eval('.sb-sec[aria-label="ピン留め"] .sb-l', es => es.map(e => e.textContent))).join() === 'カレンダー');

    await p.screenshot({ path: 'desk.png' });
    await p.click('.sb-head .ib'); await p.waitForTimeout(150); await p.screenshot({ path: 'desk-compact.png' });
    check('ページのエラーなし', errs.length === 0, errs);
    await ctx.close();
  }

  // ───── Phase 2：分割・ワークスペース ─────
  {
    const { ctx, p, errs } = await shell(b);
    const leafIds = () => p.$$eval('.leaf', els => els.map(e => e.dataset.leaf));
    const frameRects = () => p.$$eval('.frames iframe:not([hidden])', fs => fs.map(f => { const r = f.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), src: f.getAttribute('src') }; }));
    await p.click('.sb nav .sb-row:has-text("タスク")'); await p.waitForTimeout(150);
    const f0 = p.frames().find(f => f.url().endsWith('?embed=tasks'));
    await f0.evaluate(() => { window.__mark = 1; });
    await p.click('.leaf .tabs button[aria-label="右に分割"]'); await p.waitForTimeout(300);
    check('右に分割でパネルが2つ', (await leafIds()).length === 2);
    let fr = await frameRects();
    check('2つのパネルの中身が左右に並ぶ', fr.length === 2 && fr[0].y === fr[1].y && Math.abs(fr[0].x - fr[1].x) > 300 && fr.every(r => r.src === '../?embed=tasks'), fr);
    check('分割しても元の中身は読み直さない', await f0.evaluate(() => window.__mark === 1));
    check('新しいパネルが選ばれる', (await p.$$eval('.leaf', els => els.map(e => e.classList.contains('focus')))).join() === 'false,true');

    // 境目をつまんで大きさを変える
    const g = await (await p.$('.gutter.h')).boundingBox();
    await p.mouse.move(g.x + g.width / 2, g.y + 300); await p.mouse.down(); await p.mouse.move(g.x + 200, g.y + 300, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
    const fr2 = await frameRects();
    check('境目をつまんで左右の大きさを変える', fr2[0].w > fr[0].w + 150 && fr2[1].w < fr[1].w - 150, { before: fr.map(r => r.w), after: fr2.map(r => r.w) });

    // 右のパネルで今日を開き、左のパネルの端（下）へドラッグ → 左が上下に分かれる
    await p.click('.sb nav .sb-row:has-text("今日")', { modifiers: ['Control'] }); await p.waitForTimeout(150);
    check('選んでいるパネル（右）に開く', JSON.stringify(await tabs(p, `.leaf[data-leaf="${(await leafIds())[1]}"]`)) === '["タスク","*今日"]', await tabs(p, `.leaf[data-leaf="${(await leafIds())[1]}"]`));
    const [L, R] = await leafIds();
    await p.locator(`.leaf[data-leaf="${R}"] .tab:has-text("今日")`).dragTo(p.locator(`.leaf[data-leaf="${L}"] .pbody`), { targetPosition: { x: 200, y: 700 }, force: true }); await p.waitForTimeout(300);
    check('タブをパネルの下の端に落とすと上下に分割', (await p.$$('.split.v')).length === 1 && (await leafIds()).length === 3, await leafIds());
    fr = await frameRects();
    check('見えている中身は3つ（上・下・右）', fr.length === 3, fr);

    // 真ん中に落とすと、そのパネルへ移る。空になったパネルは閉じる
    const ids3 = await leafIds();
    const bottomLeaf = ids3[1];
    await p.locator(`.leaf[data-leaf="${bottomLeaf}"] .tab`).first().dragTo(p.locator(`.leaf[data-leaf="${ids3[2]}"] .pbody`), { targetPosition: { x: 150, y: 300 }, force: true }); await p.waitForTimeout(300);
    check('タブを真ん中に落とすと移り、空のパネルは閉じる', (await leafIds()).length === 2 && !(await p.$('.split.v')), await leafIds());

    // タブの列に落として並べる（別のパネルへ）
    const [A, B] = await leafIds();
    await p.locator(`.leaf[data-leaf="${B}"] .tab:has-text("今日")`).dragTo(p.locator(`.leaf[data-leaf="${A}"] .tab`).first(), { targetPosition: { x: 4, y: 10 } }); await p.waitForTimeout(300);
    check('別のパネルのタブの列に落とすと、その場所に入る（左は最初の今日・タスクの前）', JSON.stringify(await tabs(p, `.leaf[data-leaf="${A}"]`)) === '["*今日","今日","タスク"]' && JSON.stringify(await tabs(p, `.leaf[data-leaf="${B}"]`)) === '["*タスク"]', await tabs(p, `.leaf[data-leaf="${A}"]`));

    // 下に分割（右クリック）・Ctrl+数字でパネルを選ぶ・パネルを閉じる
    await p.click(`.leaf[data-leaf="${A}"] .tab:has-text("タスク")`, { button: 'right' }); await p.click('.menu button:has-text("下に分割")'); await p.waitForTimeout(300);
    check('右クリックの「下に分割」', (await p.$$('.split.v')).length === 1 && (await leafIds()).length === 3);
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('Control+1'); await p.waitForTimeout(150);
    check('Ctrl+1 で1つ目のパネルを選ぶ', (await p.$$eval('.leaf', els => els.findIndex(e => e.classList.contains('focus')))) === 0);
    await p.click(`.leaf >> nth=1 >> .tabs button[aria-label="パネルを閉じる"]`); await p.waitForTimeout(300);
    check('パネルを閉じる（タブは閉じたタブに入る）', (await leafIds()).length === 2);

    // ワークスペース
    const layoutA = JSON.stringify(await frameRects());
    await p.click('.sb-ws .sb-add'); await p.waitForTimeout(300);
    check('新しいワークスペース（今日のタブ1つ）', (await p.$$eval('.sb-ws .sb-row', es => es.map(e => e.textContent))).join() === 'メイン,ワークスペース 2' && JSON.stringify(await tabs(p)) === '["*今日"]' && (await leafIds()).length === 1);
    await p.dblclick('.sb-ws .sb-row:has-text("ワークスペース 2")'); await p.fill('.sb-rename', '作業'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    check('ダブルクリックで名前を変える', (await p.$$eval('.sb-ws .sb-row', es => es.map(e => e.textContent))).join() === 'メイン,作業');
    await p.click('.sb-ws .sb-row:has-text("メイン")'); await p.waitForTimeout(300);
    check('戻ると分割もそのまま', (await leafIds()).length === 2 && JSON.stringify(await frameRects()) === layoutA);
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('Control+Alt+2'); await p.waitForTimeout(200);
    check('Ctrl+Alt+2 で2つ目のワークスペース', (await p.$eval('.sb-ws .sb-row.cur', e => e.textContent)) === '作業');
    await p.click('.sb-ws .sb-row:has-text("メイン")', { button: 'right' }); await p.click('.menu button:has-text("複製")'); await p.waitForTimeout(300);
    check('ワークスペースの複製（分割も写す）', (await p.$eval('.sb-ws .sb-row.cur', e => e.textContent)) === 'メイン のコピー' && (await leafIds()).length === 2);
    await p.click('.sb-ws .sb-row.cur', { button: 'right' }); await p.click('.menu button:has-text("削除")'); await p.waitForTimeout(300);
    check('ワークスペースの削除', (await p.$$eval('.sb-ws .sb-row', es => es.map(e => e.textContent))).join() === 'メイン,作業');

    await p.click('.sb-ws .sb-row:has-text("メイン")'); await p.waitForTimeout(200);
    const keep = { leaves: (await leafIds()).length, rects: JSON.stringify(await frameRects()), ws: await p.$$eval('.sb-ws .sb-row', es => es.map(e => e.textContent)).then(x => x.join()) };
    await p.reload(); await p.waitForTimeout(800);
    check('読み直しても分割・大きさ・ワークスペースが戻る', (await leafIds()).length === keep.leaves && JSON.stringify(await frameRects()) === keep.rects && (await p.$$eval('.sb-ws .sb-row', es => es.map(e => e.textContent))).join() === keep.ws, { keep, now: await frameRects() });

    // コマンド検索から分割・ワークスペース
    await p.keyboard.press('Control+k'); await p.keyboard.type('作業'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    check('コマンド検索でワークスペースを切りかえ', (await p.$eval('.sb-ws .sb-row.cur', e => e.textContent)) === '作業');
    await p.screenshot({ path: 'desk-split.png' });
    await p.click('.sb-ws .sb-row:has-text("メイン")'); await p.waitForTimeout(200);
    await p.screenshot({ path: 'desk-split2.png' });
    check('ページのエラーなし（分割）', errs.length === 0, errs);
    await ctx.close();
  }
  {
    // Phase 1 の保存（タブ1列）を引っ越す
    const v1 = { v: 1, tabs: [{ tid: 'a', item: 'view:tasks', pinned: true }, { tid: 'b', item: 'view:memos' }], active: 'b', closed: [{ tid: 'c', item: 'view:sky' }], recent: [{ item: 'view:memos', at: Date.now() }], favs: ['view:cal'] };
    const { ctx, p } = await shell(b, { v1 });
    check('Phase 1 の保存を引き継ぐ（タブ・固定・選択）', JSON.stringify(await tabs(p)) === '["^タスク","*メモ"]', await tabs(p));
    check('Phase 1 のピン留め・閉じたタブも引き継ぐ', (await p.textContent('.sb-sec[aria-label="ピン留め"]')).includes('カレンダー') && !!(await p.$('.sb-foot .sb-row:has-text("閉じたタブを開く")')));
    check('引き継いだワークスペースの名前は「メイン」', (await p.$eval('.sb-ws .sb-row.cur', e => e.textContent)) === 'メイン');
    await ctx.close();
  }

  // ───── Phase 3：ノートのタブ ─────
  {
    const { ctx, p, errs } = await shell(b);
    const fr = () => p.frames().find(f => f.url().endsWith('?embed=today'));
    await fr().click('#notes'); await fr().click('#note'); await p.waitForTimeout(200);
    check('中でノートを開くとタブがノートの名前になる', JSON.stringify(await tabs(p)) === '["*建築のアイデア"]', await tabs(p));
    await fr().click('#open'); await p.waitForTimeout(300);
    check('「新しいタブで開く」の知らせでノートのタブ', JSON.stringify(await tabs(p)) === '["建築のアイデア","*動画の台本"]', await tabs(p));
    check('ノートのタブは ?embed=notes&note=番号', (await p.$eval('.frames iframe:not([hidden])', f => f.getAttribute('src'))) === '../?embed=notes&note=nB');
    await p.click('.tab:has-text("建築のアイデア")'); await p.waitForTimeout(200);
    await fr().click('#opensplit'); await p.waitForTimeout(300);
    const right = await p.$$eval('.leaf', els => els.map(e => e.dataset.leaf)).then(x => `.leaf[data-leaf="${x[1]}"]`);
    check('「右に開く」の知らせで右に分割', (await p.$$('.leaf')).length === 2 && JSON.stringify(await tabs(p, right)) === '["*建築のアイデア"]', await tabs(p, right));
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('Control+k'); await p.keyboard.type('動画'); await p.waitForTimeout(100);
    check('コマンド検索でノートが出る', (await p.$$eval('.pal li', es => es.map(e => e.textContent))).some(t => t.includes('動画の台本') && t.includes('ノート')));
    await p.keyboard.press('Escape');
    check('最近の項目にノートの名前', (await p.$$eval('.sb-recent .sb-l', es => es.map(e => e.textContent))).includes('動画の台本'));
    await p.reload(); await p.waitForTimeout(800);
    check('読み直してもノートのタブの名前が残る（中が知らせる前）', (await tabs(p)).some(t => t.includes('建築のアイデア')) && (await tabs(p)).some(t => t.includes('動画の台本')), await tabs(p));
    check('ページのエラーなし（ノート）', errs.length === 0, errs);
    await ctx.close();
  }

  // ───── Phase 7：起動の指定・Ctrl+T・エラーの受け渡し ─────
  {
    const { ctx, p, errs } = await shell(b);
    await p.goto('https://daylog.test/daylog/desk/?open=view:timer'); await p.waitForTimeout(700);
    check('?open=view:timer で起動するとタイマーのタブ', (await tabs(p)).includes('*タイマー'), await tabs(p));
    check('起動したら ?open= は URL から消す', await p.evaluate(() => location.search) === '');
    check('タイマーのパネルは ?embed=timer', (await p.$eval('.frames iframe:not([hidden])', f => f.getAttribute('src'))) === '../?embed=timer');
    const n0 = (await tabs(p)).length;
    const fr = p.frames().find(f => f.url().endsWith('?embed=timer'));
    await fr.press('body', 'Control+t'); await p.waitForTimeout(200);
    check('パネルの中で Ctrl+T → 新しいタブ（今日）', (await tabs(p)).length === n0 + 1 && (await tabs(p)).includes('*今日'), await tabs(p));
    await p.evaluate(() => setTimeout(() => { throw new Error('PC画面のテストのエラー'); }, 0)); await p.waitForTimeout(400);
    const got = await p.evaluate(() => [...document.querySelectorAll('.frames iframe')].flatMap(f => f.contentWindow.fromDesk || []));
    check('PC画面のエラーをパネルの中の Daylog に渡す', got.some(m => m.type === 'err' && m.kind === 'desk:error' && m.msg.includes('PC画面のテストのエラー')), got.length);
    check('起動の指定の途中でページのエラーなし（わざと出したもの以外）', errs.filter(e => !e.includes('PC画面のテストのエラー')).length === 0, errs);
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'desk/manifest.webmanifest'), 'utf8'));
    check('アプリのショートカット（タスクバーの右クリック）', Array.isArray(man.shortcuts) && man.shortcuts.map(x => x.url).includes('./?open=view:boards'), man.shortcuts && man.shortcuts.map(x => x.name));
    await ctx.close();
  }
  {
    const { ctx, p } = await shell(b, { session: false });
    check('ログインしていないときはログインへの入口だけ', await p.isVisible('.login a.btn-main') && !(await p.$('.shell')));
    await ctx.close();
  }
  {
    const { ctx, p } = await shell(b, { width: 420 });
    check('狭い画面では今の画面へ移る', new URL(p.url()).pathname === '/daylog/', p.url());
    await ctx.close();
  }

  // 本物の画面を ?embed=tasks で iframe の中に（claude.ai 版の作りで確かめる。つなぎが違うだけで本体は同じ）
  {
    const html = fs.readFileSync(path.join(__dirname, '.out/daylog.html'), 'utf8');
    const sbx = { window: {}, document: { addEventListener() {} }, console };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'store.js'), 'utf8'), sbx);
    const { mergeDoc } = sbx.window.DaylogStore;
    const wrap = j => JSON.stringify({ result: '<untrusted-data-u1>\n' + JSON.stringify(j) + '\n</untrusted-data-u1>' });
    let clock = Date.now() - 3600e3; const docs = new Map();
    const put = (c, id, data) => docs.set(c + '/' + id, { c, id, data, u: (clock = Math.max(clock + 1, Date.now())) });
    for (const [c, id, d] of seedDocs()) put(c, id, d);
    const api = req => {
      if (req.a === 'load') return [...docs.values()];
      if (req.a === 'since') return [...docs.values()].filter(r => r.u >= req.since);
      if (req.a === 'ids') return [...docs.values()].map(r => ({ c: r.c, id: r.id }));
      if (req.a === 'patch') { const cur = docs.get(req.c + '/' + req.id); put(req.c, req.id, mergeDoc(cur && cur.data, req.patch)); return docs.get(req.c + '/' + req.id).data; }
      if (req.a === 'set') { put(req.c, req.id, req.data); return req.data; }
      if (req.a === 'del') { docs.delete(req.c + '/' + req.id); return true; }
      return true;
    };
    const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.setFixedTime(new Date(at(D, 15, 0)));
    await p.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
    const MOCK = `const mcp = { listTools: async () => ({ servers: [] }), callTool: async (server, tool, a) => {
      if (server === 'Supabase') return { payload: await window.__sql(a.query) };
      if (server === 'Google Calendar') return { payload: tool === 'list_events' ? { events: [] } : { id: 'x' } };
      throw { code: 'server_not_connected' }; } };
      window.claude = { use: async n => (n === 'mcp' ? mcp : n === 'user' ? { isOwner: async () => true } : null) };`;
    const PAGE = '<!doctype html><html><head><meta charset="utf-8"><script>' + MOCK + '</script></head><body>' + html + '</body></html>';
    const HOST = `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="f" src="/?embed=tasks" style="border:0;width:100vw;height:100vh"></iframe><script>window.got = []; addEventListener('message', e => window.got.push(e.data));</script>`;
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'claude.test') return r.abort(); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: u.pathname === '/host' ? HOST : PAGE }); });
    await p.goto('https://claude.test/host'); await p.waitForTimeout(3000);
    const f = p.frames().find(x => x.url().includes('embed=tasks'));
    check('埋め込みの形：html に embed が付く', await f.evaluate(() => document.documentElement.classList.contains('embed')));
    check('埋め込みの形：最初からタスクの画面', (await f.textContent('.top h1')).includes('タスク'), await f.textContent('.top h1'));
    check('埋め込みの形：下のタブ（画面の切り替え）を出さない', !(await f.$('.nav')));
    check('埋め込みの形：左の余白なし（レールの分）', (await f.$eval('.frame', e => getComputedStyle(e).paddingLeft)) === '0px', await f.$eval('.frame', e => getComputedStyle(e).paddingLeft));
    await f.click('[data-act="toggleSettings"]'); await p.waitForTimeout(400);
    check('埋め込みの形：画面が変わると PC画面に知らせる', (await p.evaluate(() => window.got)).some(m => m && m.src === 'daylog' && m.type === 'view' && m.view === 'settings'), await p.evaluate(() => window.got));
    await f.press('body', 'Control+k'); await p.waitForTimeout(100);
    check('埋め込みの形：Ctrl+K を PC画面に渡す', (await p.evaluate(() => window.got)).some(m => m && m.type === 'key' && m.key === 'k'));
    await p.screenshot({ path: 'desk-embed.png' });
    check('埋め込みの形：ページのエラーなし', errs.length === 0, errs);
    await ctx.close();
    // ふつうに開いたとき（iframe でない・?embed なし）は今まで通り
    const ctx2 = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 420, height: 800 } });
    const p2 = await ctx2.newPage();
    await p2.exposeFunction('__sql', q => { const m = q.match(/^select api_daylog\.call\((\$d[a-z0-9]+\$)([\s\S]*)\1::jsonb\) as r$/); return wrap([{ r: api(JSON.parse(m[2])) }]); });
    await ctx2.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'claude.test') return r.abort(); return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }); });
    await p2.goto('https://claude.test/?embed=tasks'); await p2.waitForTimeout(2500);
    check('iframe でなければ ?embed=… を付けても今まで通り（下のタブあり）', !!(await p2.$('.nav')) && !(await p2.evaluate(() => document.documentElement.classList.contains('embed'))));
    await ctx2.close();
  }
  await b.close();
  if (!ok) console.log('SOME NG');
})();
