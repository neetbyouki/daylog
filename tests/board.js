// PC画面のホワイトボード（Excalidraw）：一覧・新規・描いて自動保存・読み直しで戻る・保存先のフォルダ（作り物＝ブラウザの中のフォルダ OPFS）へ移す・画像は images/ へ・削除は trash/ へ・まだない機能の知らせ
// desk/ は desk-src を組み立てたもの（cd desk-src && npm run build）。パネルの中の Daylog は作り物
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
let ok = true; const check = (n, c, x) => { console.log((c ? 'OK  ' : 'NG  ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) ok = false; };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const STUB = '<!doctype html><meta charset="utf-8"><body style="background:#000"></body>';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  if (!fs.existsSync(path.join(ROOT, 'desk/index.html'))) { console.log('NG  desk/ がない（cd desk-src && npm run build）'); process.exit(1); }
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 860 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('sb-test-auth-token', '{}'); } catch (_) {} });
  // 保存先のフォルダを選ぶ画面の代わりに、ブラウザの中のフォルダ（OPFS）を返す
  await ctx.addInitScript(() => { window.showDirectoryPicker = async o => { const root = await navigator.storage.getDirectory(); return root.getDirectoryHandle(o && o.id === 'daylog-backup' ? 'Backup' : 'E-drive', { create: true }); }; });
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
  const big = []; p.on('request', q => { if (/excalidraw|BoardEditor|\/fonts\//i.test(q.url())) big.push(q.url()); });
  await p.goto('https://daylog.test/daylog/desk/?test'); await p.waitForTimeout(700);
  check('最初はホワイトボードの大きなファイルを読まない', big.length === 0, big.slice(0, 3));
  const tabs = () => p.$$eval('.leaf .tab', els => els.map(e => (e.classList.contains('on') ? '*' : '') + e.title));
  const idb = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('daylog-desk'); r.onsuccess = () => { const t = r.result.transaction(['boards', 'files']); const a = t.objectStore('boards').getAll(); const f = t.objectStore('files').count(); t.oncomplete = () => res({ boards: a.result, files: f.result }); }; }));
  const opfs = (dir, top = 'E-drive') => p.evaluate(async ([d, t]) => { try { const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(t); const h = await root.getDirectoryHandle(d); const out = []; for await (const [n] of h.entries()) out.push(n); return out.sort(); } catch (e) { return null; } }, [dir, top]);

  await p.click('.sb nav .sb-row:has-text("ホワイトボード")'); await p.waitForTimeout(300);
  check('サイドバーからホワイトボードの一覧', JSON.stringify(await tabs(p)) === '["今日","*ホワイトボード"]' && await p.isVisible('.bl-none'), await tabs(p));
  check('保存先はブラウザの中（フォルダ未選択）', (await p.textContent('.bl-where-v')) === 'このブラウザの中');
  await p.click('.bl-head .btn-main'); await p.waitForSelector('.excalidraw canvas', { timeout: 15000 }); await p.waitForTimeout(800);
  check('新規ボードを新しいタブで開く', JSON.stringify(await tabs(p)) === '["今日","ホワイトボード","*ボード 1"]', await tabs(p));
  check('描く画面（Excalidraw）が出る', await p.isVisible('.bd .excalidraw'));
  const id = (await idb(p)).boards[0].id;

  // 四角を描く
  await p.click('label:has([data-testid="toolbar-rectangle"])');
  const box = await p.$eval('.bd', e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.move(box.x - 100, box.y - 60); await p.mouse.down(); await p.mouse.move(box.x + 80, box.y + 60, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(1500);
  let st = await idb(p);
  check('描くと少し待ってブラウザの中に保存', st.boards[0].scene.elements.length === 1 && st.boards[0].scene.elements[0].type === 'rectangle', st.boards[0].scene.elements.map(e => e.type));
  await p.screenshot({ path: path.join(__dirname, '.out', 'board-draw.png') });

  // まだない機能
  await p.click('.bd-b[aria-label="表"]'); await p.waitForTimeout(100);
  check('表は「この機能はまだありません」', (await p.textContent('.toast')) === 'この機能はまだありません');
  check('マインドマップ・PDF書き出しのボタンもある', await p.isVisible('.bd-b[aria-label="マインドマップ"]') && await p.isVisible('.bd-b[aria-label="PDF書き出し"]'));

  // 読み直すと戻る
  await p.reload(); await p.waitForSelector('.excalidraw canvas', { timeout: 15000 }); await p.waitForTimeout(800);
  check('読み直してもボードのタブと名前が残る', (await tabs(p)).includes('*ボード 1'), await tabs(p));
  check('読み直すと描いたものが戻る', await p.evaluate(i => window['__board_' + i].getSceneElements().length, id) === 1);

  // 画像（ブラウザの中）
  await p.evaluate(({ i, png }) => { const a = window['__board_' + i]; a.addFiles([{ id: 'img1', mimeType: 'image/png', dataURL: png, created: Date.now() }]); a.updateScene({ elements: [...a.getSceneElements(), { type: 'image', id: 'el-img', fileId: 'img1', status: 'saved', x: 0, y: 0, width: 40, height: 40, angle: 0, strokeColor: 'transparent', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false, scale: [1, 1], crop: null, index: 'a9' }] }); }, { i: id, png: PNG });
  await p.waitForTimeout(1500);
  st = await idb(p);
  check('画像はブラウザの中の files に保存（ボードには番号だけ）', st.files === 1 && JSON.stringify(st.boards[0].scene.fileIds) === '["img1"]', { files: st.files, ids: st.boards[0].scene.fileIds });

  // 保存先のフォルダを選ぶ → 移す
  await p.click('.tab:has-text("ホワイトボード")'); await p.waitForTimeout(200);
  await p.click('.bl-where .btn-sub:has-text("フォルダを選択")'); await p.waitForTimeout(800);
  check('フォルダを選ぶと保存先がフォルダの名前', (await p.textContent('.bl-where-v')) === 'E-drive');
  check('ボードは boards/番号.excalidraw に移る', JSON.stringify(await opfs('boards')) === JSON.stringify([id + '.excalidraw']), await opfs('boards'));
  check('画像は images/番号.png に移る', JSON.stringify(await opfs('images')) === '["img1.png"]', await opfs('images'));
  st = await idb(p);
  check('移したらブラウザの中は空', st.boards.length === 0 && st.files === 0);
  const file = await p.evaluate(async i => JSON.parse(await (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('E-drive')).getDirectoryHandle('boards')).getFileHandle(i + '.excalidraw')).getFile()).text()), id);
  check('ファイルは Excalidraw の形（画像は中に入れない）', file.type === 'excalidraw' && file.elements.length === 2 && Object.keys(file.files).length === 0 && file.daylog.name === 'ボード 1');
  await p.screenshot({ path: path.join(__dirname, '.out', 'board-folder.png') });
  check('一覧にフォルダのボード', (await p.$$eval('.bl-card .bl-name', es => es.map(e => e.textContent))).join() === 'ボード 1');

  // フォルダから開き直す（画像も戻る）
  await p.reload(); await p.waitForTimeout(500);
  await p.click('.tab:has-text("ボード 1")'); await p.waitForSelector('.excalidraw canvas', { timeout: 15000 }); await p.waitForTimeout(1000);
  check('フォルダから開いても描いたものと画像が戻る', await p.evaluate(i => { const a = window['__board_' + i]; return a.getSceneElements().length === 2 && !!a.getFiles().img1; }, id));

  // 控えのフォルダ（E: が壊れても残るように）
  await p.click('.tab:has-text("ホワイトボード")'); await p.waitForTimeout(200);
  check('控えは最初「なし」', (await p.$$eval('.bl-where-v', es => es.map(e => e.textContent)))[1] === 'なし');
  await p.click('.bl-where .btn-sub:has-text("控えを選択")'); await p.waitForTimeout(800);
  check('控えを選ぶと今あるボードと画像を写す', JSON.stringify(await opfs('boards', 'Backup')) === JSON.stringify([id + '.excalidraw']) && JSON.stringify(await opfs('images', 'Backup')) === '["img1.png"]', [await opfs('boards', 'Backup'), await opfs('images', 'Backup')]);
  check('控えの行に名前', (await p.$$eval('.bl-where-v', es => es.map(e => e.textContent)))[1].startsWith('Backup'));
  await p.screenshot({ path: path.join(__dirname, '.out', 'board-backup.png') });
  await p.click('.tab:has-text("ボード 1")'); await p.waitForTimeout(300);
  await p.evaluate(i => { const a = window['__board_' + i]; const el = a.getSceneElements()[0]; a.updateScene({ elements: [...a.getSceneElements(), { ...el, id: 'added1', x: el.x + 300, version: 1, versionNonce: 7 }] }); }, id);
  await p.waitForTimeout(2500);
  const bkFile = await p.evaluate(async i => JSON.parse(await (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Backup')).getDirectoryHandle('boards')).getFileHandle(i + '.excalidraw')).getFile()).text()), id);
  check('描き足すと控えにも書く', bkFile.elements.length === 3, bkFile.elements.length);

  // 名前の変更・削除
  await p.click('.tab:has-text("ホワイトボード")'); await p.waitForTimeout(200);
  await p.click('.bl-card', { button: 'right' }); await p.click('.menu button:has-text("名前を変更")');
  await p.fill('.bl-rename', '企画の流れ'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  check('名前を変えると一覧とタブに出る', (await p.textContent('.bl-card .bl-name')) === '企画の流れ' && (await tabs(p)).includes('企画の流れ'), await tabs(p));
  await p.click('.bl-card', { button: 'right' }); await p.click('.menu button:has-text("削除")'); await p.waitForTimeout(500);
  check('削除すると trash/ に移る', JSON.stringify(await opfs('trash')) === JSON.stringify([id + '.excalidraw']) && JSON.stringify(await opfs('boards')) === '[]');
  check('一覧は「ボードなし」', await p.isVisible('.bl-none'));
  check('削除しても控えには残る', JSON.stringify(await opfs('boards', 'Backup')) === JSON.stringify([id + '.excalidraw']));
  await p.click('.tab:has-text("企画の流れ")'); await p.waitForTimeout(300);
  check('削除したボードのタブは「ボードなし」', (await p.textContent('.native:not([hidden]) .bd-msg')).startsWith('ボードなし'));
  await p.screenshot({ path: path.join(__dirname, '.out', 'board-list.png') });
  check('ページのエラーなし', errs.length === 0, errs);
  await b.close();
  console.log(ok ? 'ALL OK' : 'SOME NG'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
