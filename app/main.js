// Daylog 本体の部品：イベントの配線（押す・書く・キー）と起動
// ・読み込む順は app/parts.json。全部を1つにつないで、1つの関数の中で動かす（boot.js／tools/build_claude.py）

/* ───────── イベント配線 ───────── */
document.addEventListener('click', e => {
  if (e.target.closest('#sky')) { skyClick(e); return; }
  if (e.target.classList && e.target.classList.contains('wk-col')) { const col = e.target; const y = e.clientY - col.getBoundingClientRect().top; A.calNew(col.dataset.day + '@' + Math.max(0, Math.floor(y / H_PX * 2) * 30)); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  lastTap = { act: el.dataset.act, arg: el.dataset.arg, at: Date.now() };
  const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el.dataset.arg, el, e); }
});
// 入力欄は、触る・打ち始めるまで1行だけ。空のまま離れたら小さく戻る
function compSync() { const c = $('#composer'), ta = $('#composer-text'); if (!c || !ta) return; const active = c.contains(document.activeElement) || ta.value.trim() || S.comp.mood || S.comp.body || S.comp.nap; c.classList.toggle('compact', !active); }
document.addEventListener('focusin', e => { if (e.target.closest && e.target.closest('#composer')) compSync(); });
document.addEventListener('focusout', () => setTimeout(compSync, 120));
// タスクを足す欄：触れたら開き、何も書かずに外へ出たら閉じる
let taskAddTouch = 0;
document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.taskadd')) taskAddTouch = Date.now(); }, true);
document.addEventListener('focusin', e => { const box = e.target.closest && e.target.closest('.taskadd'); if (box) { S.taskAddOpen = true; box.classList.add('open'); } });
document.addEventListener('focusout', e => {
  if (!(e.target.closest && e.target.closest('.taskadd'))) return;
  setTimeout(() => {
    const box = $('.taskadd'); if (!box || box.contains(document.activeElement) || Date.now() - taskAddTouch < 400) return;
    if (String(S.drafts['task-title'] || '').trim() || S.drafts['task-w'] || S.drafts['task-dl'] || S.drafts['task-goal']) return;
    S.taskAddOpen = false; box.classList.remove('open');
  }, 150);
});
document.addEventListener('input', e => {
  const el = e.target; if (el.id && el.hasAttribute('data-draft')) S.drafts[el.id] = el.value;
  if (el.id === 'memo-q') render();
  if (el.id === 'tm-purpose') { const b = $('#tm-start'); if (b) b.setAttribute('aria-disabled', String(!el.value.trim())); const hn = $('#tm-need'); if (hn) hn.hidden = !!el.value.trim(); }
  if (el.id === 'task-title') { const box = el.closest('.taskadd'); if (box) box.classList.toggle('open', !!el.value.trim()); }
  if (el.id === 'composer-text') { el.style.height = 'auto'; el.style.height = Math.min(120, el.scrollHeight) + 'px'; }
  if (el.classList && el.classList.contains('autosize')) autosize(el);
});
document.addEventListener('change', e => {
  const el = e.target; if (el.id && el.hasAttribute('data-draft')) S.drafts[el.id] = el.value;
  const f = el.dataset.onchg && A[el.dataset.onchg]; if (f) f(el.value, el, e);
});
// iPhone の Safari は、どこかで touchstart を聞いていないと押した瞬間の :active が出ない（押した反応のため。何もしない）
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  const el = e.target;
  if (el.id === 'composer-text' && !e.shiftKey) { e.preventDefault(); A.sendEntry(); return; }
  // メモは Enter で改行。Ctrl（Macは⌘）＋Enter で置く・保存
  if (el.id === 'memo-text' || el.id === 'memo-edit') { if (e.ctrlKey || e.metaKey) { e.preventDefault(); if (el.id === 'memo-text') A.memoAdd(); else if (S.editMemo) A.memoSave(S.editMemo); } return; }
  const k = el.dataset && el.dataset.enter; if (k && A[k]) { e.preventDefault(); A[k](el.dataset.arg, el, e); }
});
// PC画面の中では、PC画面のショートカット（Ctrl+B・K・T・W・Tab・\・数字、Ctrl+Shift+T、Ctrl+Alt+数字）を PC画面に渡す
document.addEventListener('keydown', e => {
  if (!EMBED || !(e.ctrlKey || e.metaKey)) return;
  const k = e.altKey && /^Digit[1-9]$/.test(e.code) ? e.code.slice(5) : ['Backslash', 'IntlRo', 'IntlYen'].includes(e.code) ? '\\' : e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['b', 'k', 'Tab', '\\', 't', 'w'].includes(k) || /^[1-9]$/.test(k)) { e.preventDefault(); toDesk({ type: 'key', key: k, shift: e.shiftKey, alt: e.altKey }); }
}, true);
// PC画面で起きたエラー（PC画面は Supabase の鍵を持たない）を、ここからいつものエラーの記録に入れる
window.addEventListener('message', e => {
  if (!EMBED || e.source !== window.parent || e.origin !== location.origin) return;
  const d = e.data; if (!d || d.src !== 'daylog-desk' || d.type !== 'err') return;
  try { if (window.DaylogStore && window.DaylogStore.errors) window.DaylogStore.errors.report(String(d.kind || 'desk').slice(0, 40), d.msg, d.stack); } catch (_) {}
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.timerOpen) A.timerClose(); else if (S.view === 'memos' && e.target && e.target.id === 'memo-q') A.memoSearchClear(); else if (S.view === 'memos' && S.nOpen) A.noteClose(); else if (S.calSheet) { S.calSheet = null; render(); } else if (S.sheet) { S.sheet = null; render(); } else if (S.view === 'settings' && !S.night) A.goBack(); } });
document.addEventListener('toggle', e => { const el = e.target; if (el.dataset && el.dataset.fold) S[el.dataset.fold] = el.open; }, true);
const tip = $('#tip');
function placeTip(x0, y0) { const x = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, x0 + 12)); tip.style.left = x + 'px'; tip.style.top = Math.max(8, y0 - tip.offsetHeight - 10) + 'px'; }
// マウスは乗せただけで、指はタップで出す（もう一度タップするかほかをタップで消す）
let tipFrom = null;
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; } tip.textContent = el.dataset.tip; tip.hidden = false; placeTip(e.clientX, e.clientY); });
document.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; const el = e.target.closest('[data-tip]'); if (!el || (tipFrom === el && !tip.hidden)) { tip.hidden = true; tipFrom = null; return; } tipFrom = el; tip.textContent = el.dataset.tip; tip.hidden = false; placeTip(e.clientX, e.clientY); });
document.addEventListener('scroll', () => { tip.hidden = true; }, true);
document.addEventListener('pointermove', e => { if (tip.hidden || e.pointerType !== 'mouse') return; const x = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 12); tip.style.left = x + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px'; });
document.documentElement.addEventListener('mouseleave', () => { tip.hidden = true; });
let rzT = 0; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (S.view === 'sky') drawSky(); render(); }, 150); });

/* ───────── 起動 ───────── */
function markLoaded(k) { S.loaded[k] = true; if (S.loadFailed) return; if (!S.ready && S.loaded.settings && S.loaded.days && S.loaded.tasks && S.loaded.goals) { S.ready = true; onReady(); } render(); }
function onReady() {
  tmSync(); // 動いているタイマーがあれば、閉じていても終わりを知らせられるようにサーバーへ
  runDaily(); loadEvents(today()); syncPC(); syncMuseBed();
}
function runDaily() {
  const d = today(); if (S.dailyDone === d) return; S.dailyDone = d;
  // 3日たった予定のタスクを保留箱へ
  for (const t of openTasks()) if (t.plannedDate && diffDays(t.plannedDate, d) >= 3) patchTask(t.id, { status: 'held', heldAt: Date.now() });
  const lastOpen = S.settings.lastOpenDay;
  if (lastOpen !== d) {
    if (!lastOpen) S.sheet = { kind: 'welcome' };
    else if (S.settings.okaeri && diffDays(lastOpen, d) >= 3) S.sheet = { kind: 'okaeri', gap: diffDays(lastOpen, d) };
    else S.sheet = { kind: 'first' };
    patchSettings({ lastOpenDay: d, lastOpenAt: Date.now() });
  }
  maybeBed(); // 今日の寝る時刻（設定の時刻）を置く
}
setInterval(() => {
  const d = today();
  if (d !== S.lastDay) { S.lastDay = d; S.sky.day = d; if (S.ready) { runDaily(); loadEvents(d); } }
  remindSoon();
  render();
}, 60000);
const reminded = new Set();
function remindSoon() {
  const now = Date.now();
  for (const k of [today(), addDays(today(), 1)]) for (const e of ((S.events[k] && S.events[k].list) || [])) {
    if (e.allDay || reminded.has(e.cal + e.id + e.start)) continue;
    const m = (e.start - now) / 6e4;
    if (m > 0 && m <= 10) { reminded.add(e.cal + e.id + e.start); S.toast = { msg: `${Math.ceil(m)}分後に「${e.title}」が始まる（${hm(e.start)}）`, id: uid() }; const id = S.toast.id; setTimeout(() => { if (S.toast && S.toast.id === id) { S.toast = null; render(); } }, 5 * 60000); }
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.ready) { const d = today(); if (d !== S.lastDay) { S.lastDay = d; runDaily(); } loadEvents(d); } });

// 開いている間は、5分ごとにPCのゲーム時間などを取り直す
setInterval(() => { if (S.ready && S.pcStatus !== 'none' && document.visibilityState === 'visible') syncPC(); }, 5 * 60000);
function subscribe(path, key, toMap, opts = {}) {
  let q = S.db.collection(path); if (opts.where) q = q.where(...opts.where);
  q.onSnapshot(snap => {
    const m = {}; snap.docs.forEach(doc => { const v = doc.data(); if (v) m[doc.id] = toMap ? toMap(doc.id, v) : v; });
    // あとから読み込んだ古い日（読み込み範囲より前）は消さずに残す
    if (opts.keepBefore) for (const [id, v] of Object.entries(S[key] || {})) if (id < opts.keepBefore && !(id in m)) m[id] = v;
    if (opts.keepLocal) for (const [id, v] of Object.entries(S[key] || {})) if (v && v.local && !(id in m)) m[id] = v; // まだ送っていない新しいノート
    S[key] = m; markLoaded(key);
  }, err => loadErr(key, err));
}
// 最初の読み込みに失敗したとき：空の状態で始めると「毎回体調を聞かれる・記録が消える・就寝目安が増える」が起きるので、止めて知らせる
function loadErr(key, err) {
  if (err && err.code === 'revoked') { S.fatal = 'ログイン切れ（要開き直し）'; render(); return; }
  if (S.loaded[key]) { toast('記録の一部の読み込み失敗（開き直しで戻る場合あり）'); render(); return; }
  S.loadFailed = true; S.ready = false;
  S.fatal = '記録の読み込み失敗（今の記録は無事。読み込めるまで書き込み停止）';
  console.error('Daylog load failed', key, err); render();
}
async function boot() {
  render();
  if (!window.claude || typeof window.claude.use !== 'function') { S.fatal = 'Daylogの読み込み失敗（要開き直し）'; render(); return; }
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  S.user = user;
  if (!db) { S.fatal = '保存先に接続できず（要開き直し）'; render(); return; }
  S.owner = user ? await user.isOwner().catch(() => false) : false;
  if (!S.owner) { S.fatal = 'Daylogは持ち主専用'; render(); return; }
  S.db = db;
  window.claude.use('mcp').then(m => { S.mcp = m; if (S.ready) { loadEvents(today()); syncPC(); syncMuseBed(); } render(); });
  db.doc('settings/main').onSnapshot(snap => { const v = snap.exists ? snap.data() : null; S.settings = { ...DEFAULTS, ...(v || {}), cals: { ...DEFAULTS.cals, ...((v && v.cals) || {}) } }; markLoaded('settings'); }, err => loadErr('settings', err));
  const cutoff = addDays(today(), -400); S.oldFrom = cutoff;
  subscribe('days', 'days', null, { where: ['date', '>=', cutoff], keepBefore: cutoff });
  subscribe('tasks', 'tasks');
  subscribe('goals', 'goals');
  subscribe('memos', 'memos');
  subscribe('notes', 'notes', null, { keepLocal: true });
  subscribe('nfolders', 'nfolders');
  subscribe('pc', 'pc', null, { where: ['date', '>=', cutoff], keepBefore: cutoff });
  subscribe('reviews', 'reviews');
  subscribe('notify', 'notify', null, { where: ['day', '>=', addDays(logicalDate(), -3)] });
  subscribe('meta', 'meta');
  if (window.DaylogStore && window.DaylogStore.errors) window.DaylogStore.errors.context({ view: () => S.view + (S.view === 'memos' && S.nOpen ? '/note' : '') });
  // 起動が落ち着いてから、銀河の部品を裏で読んでおく（星空タブを開いたときに待たせない）
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 1)))(() => loadGalaxy()), 5000);
}
boot();
// 右クリックのメニュー（マウスのときだけ。PC画面の枠のメニューと同じ形）：タスク・メモ・ノートの行
const CM = { el: null };
function cmClose() { if (CM.el) { CM.el.remove(); CM.el = null; } }
function cmOpen(x, y, items) {
  cmClose(); const el = document.createElement('div'); el.className = 'cm'; el.setAttribute('role', 'menu');
  el.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${esc(it.label)}${it.key ? `<span class="cm-k">${esc(it.key)}</span>` : ''}</button>`).join('');
  document.body.appendChild(el); CM.el = el;
  const r = el.getBoundingClientRect(); el.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px'; el.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
  el.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = items[+b.dataset.i]; cmClose(); it.run(); });
  const f = el.querySelector('button'); if (f) f.focus({ preventScroll: true });
}
document.addEventListener('contextmenu', e => {
  if (!matchMedia('(pointer:fine)').matches || !S.ready) return;
  if (e.target.closest('input,textarea,[contenteditable="true"]')) return;
  const arg = (row, act) => { const b = row.querySelector(`[data-act="${act}"]`); return b && b.dataset.arg; };
  let items = null;
  const task = e.target.closest('li.task');
  if (task) {
    const id = arg(task, 'taskOpen'); const t = id && S.tasks[id]; if (!t) return;
    items = [{ label: S.openTask === id ? '閉じる' : '開く', run: () => A.taskOpen(id) }];
    if (t.status === 'open') items.push({ label: '完了', run: () => A.taskDone(id) }, { label: '保留箱へ', run: () => A.taskHold(id) });
    else if (t.status === 'held') items.push({ label: 'やることに戻す', run: () => A.taskRestore(id) });
    else if (t.status === 'done') items.push({ label: '未完了に戻す', run: () => A.taskUndo(id) });
    items.push('-', { label: '削除', danger: true, run: () => A.taskDelete(id) });
  }
  const memo = !items && e.target.closest('li.memo:not(.editing)');
  if (memo) {
    const id = arg(memo, 'memoFav') || arg(memo, 'memoMenu'); const m = id && S.memos[id]; if (!m) return;
    items = [{ label: m.fav ? 'お気に入り解除' : 'お気に入り', run: () => A.memoFav(id) }, { label: '直す', run: () => A.memoEdit(id) }, { label: 'タスクにする', run: () => A.memoToTask(id) }, { label: 'ノートにする', run: () => A.memoToNote(id) }, '-', { label: '削除', danger: true, run: () => A.memoDelete(id) }];
  }
  const nrow = !items && e.target.closest('[data-act="noteOpen"][data-arg]');
  if (nrow) {
    const id = nrow.dataset.arg; const n = S.notes[id]; if (!n || n.deletedAt) return;
    items = [{ label: '開く', run: () => A.noteOpen(id) }];
    if (EMBED) items.push({ label: '新しいタブで開く', key: 'Ctrl+クリック', run: () => toDesk({ type: 'open', item: 'note:' + id }) }, { label: '右に分割', key: 'Ctrl+Shift+クリック', run: () => toDesk({ type: 'open', item: 'note:' + id, split: true }) });
    items.push({ label: n.fav ? 'お気に入り解除' : 'お気に入り', run: () => A.noteFav(id) }, '-', { label: 'ゴミ箱へ', danger: true, run: () => A.noteTrash(id) });
  }
  if (!items) return;
  e.preventDefault(); cmOpen(e.clientX, e.clientY, items);
});
document.addEventListener('pointerdown', e => { if (CM.el && !CM.el.contains(e.target)) cmClose(); }, true);
document.addEventListener('keydown', e => { if (CM.el && e.key === 'Escape') { e.stopPropagation(); cmClose(); } }, true);
addEventListener('scroll', cmClose, true); addEventListener('blur', cmClose);
