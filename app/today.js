// Daylog 本体の部品：今日：今日の画面（終日・今日の流れ・記録を書く）、寝る時刻、予定の終了・キャンセル、時刻の手直し、朝の予定
// ・読み込む順は app/parts.json。全部を1つにつないで、1つの関数の中で動かす（boot.js／tools/build_claude.py）

/* ───────── Claude ───────── */
function claudeErr(e) {
  const c = e && e.code;
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c)) { S.claudeOff = true; return null; }
  if (c === 'rate_limited') return 'Claudeが混雑中か上限間近（少し時間をおいて）';
  if (c === 'session_expired') return 'Claude未接続（claude.aiに再ログイン）';
  if (c === 'cancelled') return null;
  return 'Claudeの返事なし（再試行）';
}
async function askJSON(prompt, tier = 'default', cache) {
  if (!S.sample || S.claudeOff) throw { code: 'not_granted' };
  const opts = { modelTier: tier }; if (cache !== undefined) opts.cache = cache;
  return S.sample.json(PERSONA + '\n\n' + prompt, opts);
}
async function askText(prompt, tier = 'default', cache) {
  if (!S.sample || S.claudeOff) throw { code: 'not_granted' };
  const opts = { modelTier: tier }; if (cache !== undefined) opts.cache = cache;
  const r = await S.sample(PERSONA + '\n\n' + prompt, opts);
  return r.text.trim();
}
const claudeReady = () => !!S.sample && !S.claudeOff && S.settings.useClaude !== false;
function entriesText(d, max = 30) {
  return (getDay(d).entries || []).slice(-max).map(e => `${hm(e.t)} ${e.nap ? '[💤昼寝] ' : ''}${e.text || ''}${e.mood ? ` (気分${e.mood})` : ''}${e.body ? ` (体調${e.body})` : ''}`).join('\n') || '（記録なし）';
}

/* 寝る時刻（2026-12-30〜）：自分で決める。設定の「寝る時刻」がその日の寝る時刻になり、今日の分は今日の流れの🌙の行から変えられる
   前は「目安」を計算や Claude で出していたが、毎日ほぼ同じで当てにならなかったのでやめた */
const bedSetting = () => (/^\d{2}:\d{2}$/.test(S.settings.bedTime || '') ? S.settings.bedTime : '02:30');
async function setBedtime(d, time, by) {
  await patchDay(d, { bedtime: { ...(getDay(d).bedtime || {}), time, by, at: Date.now(), reason: null } });
  schedulePCPush(); autoBedEvent(d);
}
const SUG = {
  good: { k: 'プラスの一言', ask: '今日の体調モードは「好調」。今日の調子を活かせるプラスの提案を1つだけ。1〜2文、70字以内。' },
  normal: { k: 'ひとこと', ask: '今日の体調モードは「普通」。いつも通りの一日に合う、さりげない一言を1つだけ。提案するなら小さく1つ。1〜2文、70字以内。' },
  bad: { k: '気楽にの一言', ask: '今日の体調モードは「不調」。気が楽になるような小さい提案を1つだけ。やることを増やす提案はしない。1〜2文、70字以内。' },
  rest: { k: '休む日の一言', ask: '今日の体調モードは「休養」。何もしなくていいと思えるような一言だけ。やることの提案はしない。1〜2文、60字以内。' },
};
async function modeSuggestion(d, mode, manual) {
  if (!claudeReady() || !SUG[mode]) return;
  S.busy.sug = true; render();
  const evs = effEvents(d).filter(e => !e.allDay && !e.canceled).map(e => `${hm(e.start)} ${e.title}`).join(' / ') || 'なし';
  const tasks = openTasks().sort(byDeadline).slice(0, 4).map(t => t.title).join(' / ') || 'なし';
  const goals = activeGoals('month', monthKey(d)).filter(g => g.status !== 'done').map(g => g.title).join(' / ') || 'なし';
  try {
    const text = await askText(`${SUG[mode].ask}\n参考: 今の時刻 ${hm(Date.now())}\n今日の予定 ${evs}\n未完了のタスク ${tasks}\n今月の目標（概念的な言葉） ${goals}\n本文だけ返して。`, 'quick', manual ? false : undefined);
    await patchDay(d, { suggest: { mode, text: text.slice(0, 160), at: Date.now() } });
  } catch (e) { const m = claudeErr(e); if (m) toast(m); }
  finally { S.busy.sug = false; render(); }
}

/* ── 今日 ── */
function todayView() {
  const d = today(); const day = getDay(d); const mode = day.mode;
  const mk = monthKey(d); const age = moonAge(new Date());
  const blank = S.pc[d] ? pcBlank(d) : 0;
  const sub = `<button class="gamechip ichip" data-tip="今月 ${monthWroteCount(mk)} 日書いた" aria-label="今月 ${monthWroteCount(mk)} 日書いた">${ICON.pen}<b class="mono">${monthWroteCount(mk)}</b></button>${blank ? `<button class="gamechip ichip" data-tip="空白時間 ${fmtMin(blank)}" aria-label="空白時間 ${fmtMin(blank)}">${ICON.wave}<b class="mono">${fmtMin(blank)}</b></button>` : ''}<button class="gamechip ichip" data-tip="${esc(moonName(age))}" aria-label="${esc(moonName(age))}">${moonSVG(age, 14)}</button>`;
  const ns = nightState(d);
  const actions = ns === 'done'
    ? `<button class="night-btn done" data-act="openNight" aria-label="夜モード（締め済み。押すと直せる）">${lu('check', 16)}締め済み</button>`
    : ns === 'open' ? `<button class="night-btn open" data-act="openNight">${lu('moon', 16)}夜モード</button>`
    : `<button class="night-btn ${ns}" data-act="openNight" aria-label="夜モード（未完了${ns === 'over' ? '・寝る時刻を過ぎた' : ''}）">${lu('moon', 16)}夜モード<span class="nb-st">未完了</span></button>`;
  let h = headerHTML(dayLabel(d), sub, actions);
  h += yesterdayNightHTML();
  h += alldayHTML(d);
  h += todayHeroHTML(d);
  h += `<div class="modes" role="group" aria-label="今日の体調">${Object.entries(MODES).map(([k, m]) => `<button class="mode" style="--c:${m.c}" data-act="setMode" data-arg="${k}" aria-pressed="${mode === k}" title="${m.hint}">${m.label}</button>`).join('')}</div>`;
  h += promiseBarHTML(d);
  h += valoChipHTML(d);
  h += timelineHTML(d);
  const cl = claudeCard(d); if (cl) h += `<div class="stack today-cl">${cl}</div>`;
  // PCで広く開いたとき：右にタスクを並べる（今日の流れを見ながら、タスクを足す・終える）
  if (todayWide()) return `<div class="t2-grid"><div class="t2-main">${h}</div><aside class="t2-side" aria-label="タスク">${tasksView({ side: true })}</aside></div>`;
  return h;
}
// 夜モードの状態（2027-01-02）：done 締め済み／due 寝る時刻の2時間前から／over 寝る時刻を過ぎた／open まだ（昼間）
function nightState(d) {
  if (closedAt(d)) return 'done';
  if (d !== today()) return 'open';
  const bt = getDay(d).bedtime; const bed = slotDate(d, bt && bt.time ? bt.time : bedSetting()).getTime(); const now = Date.now();
  return now >= bed ? 'over' : now >= bed - 2 * 3600e3 ? 'due' : 'open';
}
// 朝（6〜12時）に、記録か体調がある昨日を締めていなければ、その日付
const yesterdayUnclosed = () => { const y = addDays(today(), -1), hr = new Date().getHours(); const yd = getDay(y); return hr >= 6 && hr < 12 && !(yd.close && yd.close.done) && ((yd.entries || []).length || yd.mode) ? y : null; };
const yesterdayNightHTML = () => { const yu = yesterdayUnclosed(); return yu ? `<button class="nb-yest" data-act="nightFor" data-arg="${yu}">${lu('moon', 16)}<span>昨日の夜モード<b>未完了</b></span><span class="nb-go">締める${lu('chevron-right', 14)}</span></button>` : ''; };
// ── 今日の輪（2027-01-02 作り直し）：起床から寝る時刻までのうち、どこまで来たか。色で今日の状態を見せる
// 上：輪（真ん中に今の時刻と就寝までの残り）＋起床から今までの時間の使い方（ゲーム・予定・それ以外）
// 下：今日完了したタスクの一覧・ひとことメモ（メモ画面の「ひとこと」と同じ置き場）。CSS の頭は dh-
function dayMix(d, from, to) { // 起床から今までを1分ずつ：ゲーム＞予定＞それ以外
  const timed = effEvents(d).filter(x => !x.allDay && !x.canceled && !isBedEv(x)).map(x => [x.start, x.endedAt || x.end]);
  const games = gameSessions(d).map(g => [g.from, g.to]);
  const m = { ev: 0, gm: 0, etc: 0 };
  for (let t = from; t < to; t += 6e4) { const inn = ([a, b]) => a <= t && t < b; if (games.some(inn)) m.gm++; else if (timed.some(inn)) m.ev++; else m.etc++; }
  return m;
}
// 輪の状態：締め済み＞就寝時刻超過＞夜モードの時間＞体調まだ＞VALO 解禁＞ふつう
function heroState(d) {
  const ns = nightState(d);
  if (ns === 'done') return { k: 'done', label: '締め済み', act: 'openNight' };
  if (ns === 'over') return { k: 'over', label: '夜モード 未完了', act: 'openNight' };
  if (ns === 'due') return { k: 'due', label: '夜モード 未完了', act: 'openNight' };
  if (!getDay(d).mode) return { k: 'wake', label: '体調 未選択', act: 'heroMode' };
  const g = valoGate(d);
  if (g.state === 'open') return { k: 'valo', label: 'VALO 解禁', act: 'valoOpen' };
  return { k: 'day', label: g.need ? `VALO ${g.done}/${g.need}` : '', act: g.need ? 'valoOpen' : '' };
}
const doneToday = d => Object.values(S.tasks).filter(t => t.status === 'done' && t.doneAt && logicalDate(t.doneAt) === d).sort((a, b) => a.doneAt - b.doneAt);
const memosToday = d => Object.values(S.memos).filter(m => m.createdAt && logicalDate(m.createdAt) === d).sort((a, b) => a.createdAt - b.createdAt);
function todayHeroHTML(d) {
  const now = Date.now(); const day = getDay(d); const wake = wakeAt(d); const closed = closedAt(d);
  const bt = day.bedtime;
  const bedPlan = slotDate(d, bt && bt.time ? bt.time : bedSetting()).getTime();
  const bed = closed || bedPlan;
  const from = wake || dayStart(d).getTime();
  const st = heroState(d);
  const frac = st.k === 'wake' && !wake ? 0 : Math.max(0, Math.min(1, (now - from) / Math.max(6e4, bed - from)));
  const R = 46, C = 2 * Math.PI * R, ang = frac * 2 * Math.PI - Math.PI / 2;
  const left = bed - now;
  const hmm = ms => { const m = Math.round(ms / 6e4); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  const sub = closed ? `就寝 ${hm(closed)}` : left >= 0 ? `就寝まで ${hmm(left)}` : `超過 ${hmm(-left)}`;
  const ring = `<svg class="dh-ring" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="dh-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="dh-s0"/><stop offset="1" class="dh-s1"/></linearGradient></defs>
    <circle cx="60" cy="60" r="${R}" class="dh-track"/><circle cx="60" cy="60" r="${R}" class="dh-arc" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(1)}" transform="rotate(-90 60 60)"/>
    ${frac > 0.01 ? `<circle cx="${(60 + R * Math.cos(ang)).toFixed(1)}" cy="${(60 + R * Math.sin(ang)).toFixed(1)}" r="4.5" class="dh-dot"/>` : ''}</svg>`;
  const pill = st.label ? (st.act ? `<button class="dh-pill" data-act="${st.act}"><span class="dh-pl">${esc(st.label)}</span></button>` : `<span class="dh-pill"><span class="dh-pl">${esc(st.label)}</span></span>`) : '';
  // 起床から今まで（締めたらそこまで）
  const mix = dayMix(d, from, Math.min(now, closed || now));
  const tot = mix.ev + mix.gm + mix.etc;
  const seg = (k, v) => v ? `<i class="dh-${k}" style="flex:${v}"></i>` : '';
  const row = (k, l, v, tip) => `<div class="dh-row"${tip ? ` data-tip="${esc(tip)}"` : ''}><i class="dh-${k}"></i><span>${l}</span><b>${v ? fmtMin(v) : '0分'}</b></div>`;
  const gmTip = S.pc[d] ? gameTip(d) : '';
  const span = `<div class="dh-span"><span>起床 <b>${wake ? hm(wake) : '—'}</b></span><span>${closed ? '就寝' : '就寝予定'} <b>${hm(bed)}</b></span></div>`;
  const use = tot ? `<div class="dh-bar" role="img" aria-label="起床から今まで：ゲーム ${fmtMin(mix.gm)}・予定 ${fmtMin(mix.ev)}・それ以外 ${fmtMin(mix.etc)}">${seg('gm', mix.gm)}${seg('ev', mix.ev)}${seg('etc', mix.etc)}</div>
      ${row('gm', 'ゲーム', mix.gm, gmTip)}${row('ev', '予定', mix.ev)}${row('etc', 'それ以外', mix.etc)}` : `<div class="dh-empty">起床の記録なし</div>`;
  // 完了したタスク
  const done = doneToday(d);
  const doneHTML = `<div class="dh-sec"><div class="dh-h"><span>完了</span><b data-tick="done">${done.length}</b></div>${done.length ? `<ul class="dh-done">${done.map((t, i) => `<li style="--i:${i}"><span class="dh-ck">${lu('check', 12)}</span><span class="t">${esc(t.title)}</span><time>${hm(t.doneAt)}</time></li>`).join('')}</ul>` : '<div class="dh-empty">なし</div>'}</div>`;
  // ひとことメモ
  const ms = memosToday(d);
  const memoHTML = `<div class="dh-sec"><div class="dh-h"><span>メモ</span>${ms.length ? `<b data-tick="memo">${ms.length}</b>` : ''}${info('メモ画面の「ひとこと」に入る')}</div>
    ${ms.length ? `<ul class="dh-memo">${ms.map(m => `<li><time>${hm(m.createdAt)}</time><span class="t">${esc(m.text)}</span></li>`).join('')}</ul>` : ''}
    <div class="dh-in"><input class="field" id="dh-memo" data-draft placeholder="ひとこと" value="${esc(draft('dh-memo'))}" data-enter="heroMemo" aria-label="ひとことメモ"><button class="iconbtn" data-act="heroMemo" aria-label="メモを追加">${lu('plus', 18)}</button></div></div>`;
  return `<section class="dh st-${st.k}" aria-label="今日の進み具合"><i class="dh-glare" aria-hidden="true"></i>
    <div class="dh-top"><div class="dh-dial">${ring}<div class="dh-c"><b class="dh-now">${[...hm(now)].map(c => `<span class="dg">${c}</span>`).join('')}</b><span>${sub}</span></div>${pill}</div>
      <div class="dh-use">${span}${use}</div></div>
    <div class="dh-low">${doneHTML}${memoHTML}</div>
  </section>`;
}
A.heroMemo = () => { const text = String(S.drafts['dh-memo'] || '').trim(); if (!text) { shake($('#dh-memo')); return; } const id = uid(); const m = { id, text, createdAt: Date.now() }; S.drafts['dh-memo'] = ''; S.memos[id] = m; haptic(); render(); putDoc('memos/' + id, m); setTimeout(() => { const el = $('#dh-memo'); if (el) el.focus(); }, 30); };
A.heroMode = () => { const el = document.querySelector('.modes'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); shake(el); } };
// 自分との約束：体調ボタンの下に細いピルを1行（案A・2026-11-27b）。タップ1回で半分、2回でふつう、3回で戻す
// ふだんは名前だけ。半分地点は、押して半分になった瞬間だけ小さな吹き出しで出す（S.ykFlash）
const YK_FLASH_MS = 1800;
function promiseHint(p) { return `（${p.min}）`; }
function promiseBarHTML(d) {
  const day = getDay(d); const list = promiseList(); if (!list.length) return '';
  const kept = list.filter(p => promiseLv(day, p.id)).length;
  const fl = S.ykFlash && S.ykFlash.d === d && Date.now() - S.ykFlash.at < YK_FLASH_MS ? S.ykFlash : null;
  return `<section class="yk-bar${kept === list.length ? ' all' : ''}" aria-label="自分との約束（${kept}/${list.length}）">${list.map((p, i) => {
    const lv = promiseLv(day, p.id); const hint = promiseHint(p);
    const tip = fl && fl.id === p.id && lv === 'min' ? `<span class="yk-tip" aria-hidden="true" style="animation-delay:-${Date.now() - fl.at}ms">${esc(p.min)}でOK</span>` : '';
    return `<button class="yk-b ${lv || ''}${fxc('pr' + p.id)}" data-act="promiseTap" data-arg="${esc(p.id)}" title="${esc(p.title + hint)}" aria-label="${esc(PROMISE_NUM[i] + ' ' + p.title + hint)}：${promiseLvText(lv)}。タップ1回で半分、2回でふつう">${promiseDot(lv)}<span class="yk-t">${esc(p.title)}</span>${tip}</button>`;
  }).join('')}</section>`;
}
// VALO の解禁：約束の下に小さく1つ。押すと条件（今日の必須タスク）を選ぶシート
function valoChipHTML(d) {
  const g = valoGate(d);
  const label = `VALO ${VALO_TX[g.state]}${g.need ? ` ${g.done}/${g.need}` : ''}`;
  return `<div class="vg-row"><button class="vg-chip ${g.state}" data-act="valoOpen" aria-label="${esc(label)}（押すと条件を選ぶ）">${ICON.pad}<span>VALO</span>${lu(g.state === 'open' ? 'lock-open' : 'lock', 13)}<b>${g.need ? `${g.done}/${g.need}` : VALO_TX.unset}</b></button>${g.hits.length ? `<span class="vg-hits" data-tip="ロック中の起動 ${g.hits.length}回">${lu('alert-triangle', 12)}${g.hits.length}</span>` : ''}</div>`;
}
// PC の見張り役の記録：ロック中に VALO を起動した時刻
function vgLineHTML(h) {
  return `<span class="vg-line"><span class="ic-lead">${ICON.pad}</span><span>VALO 起動（ロック中）<span class="faint">${h.need ? `（必須タスク ${h.done || 0}/${h.need}）` : '（必須タスク未設定）'}</span></span></span>`;
}
// 終日の予定（Googleカレンダー）：日付のすぐ下に1行。色の線＋名前で、時刻の流れとは分けて置く
const calOfKey = k => CFG.CALS.find(c => c.key === k) || { name: '', color: 'var(--fg-3)' };
function alldayHTML(d) {
  const list = effEvents(d).filter(x => x.allDay && !x.canceled);
  if (!list.length) return '';
  return `<div class="allday-band" aria-label="今日の終日の予定"><span class="ad-lb">終日</span><div class="ad-list">${list.map(x => {
    const c = calOfKey(x.cal), more = x.span > 1 ? `${x.nth}/${x.span}日目` : '';
    return `<button class="ad" style="--c:${c.color}" data-act="calOpen" data-arg="${x.cal}|${esc(x.id)}" aria-label="終日の予定：${esc(x.title)}${more ? '（' + more + '）' : ''}・${esc(c.name)}"><i class="ad-bar" aria-hidden="true"></i><span class="ad-t">${esc(x.title)}</span>${more ? `<span class="ad-n mono">${more}</span>` : ''}<span class="ad-c" aria-hidden="true">${esc(c.name)}</span></button>`;
  }).join('')}</div></div>`;
}
// Claudeの一言（Claudeが使えるときだけ）。寝る時刻は今日の流れの最後の行に出す
function claudeCard(d) {
  if (!claudeReady()) return '';
  const day = getDay(d); const mode = day.mode; if (!mode) return '';
  let say;
  if (S.busy.sug) say = '<div class="cl-say thinking">考え中</div>';
  else if (day.suggest && day.suggest.mode === mode) say = `<div class="cl-say">${esc(day.suggest.text)}</div>`;
  else return '';
  const again = day.suggest && day.suggest.mode === mode ? '別の一言' : '一言をもらう';
  return `<section class="card clcard" aria-label="Claudeから"><div class="cl-h"><span class="cl-badge">${lu('sparkles', 14)}Claude</span><span class="spacer"></span><button class="iconbtn sm" data-act="reSuggest" ${S.busy.sug ? 'disabled' : ''} aria-label="${again}" title="${again}">${ICON.reload}</button></div>${say}</section>`;
}
// 記録の文：タイマーの記録（先頭の ⏱）はアイコンにする。記録そのもの（data）は書きかえない
function entryTextHTML(text) {
  const t = String(text || '');
  if (/^⏱\s*/.test(t)) return `<span class="ic-lead">${lu('timer', 14)}</span>${esc(t.replace(/^⏱\s*/, ''))}`;
  return esc(t);
}
const entryMeta = e => (e.mood || e.body) ? `<span class="meta">${e.mood ? `<span title="気分 ${e.mood}" aria-label="気分 ${e.mood}">${dots(e.mood, 'var(--mood)')}</span>` : ''}${e.body ? `<span title="体調 ${e.body}" aria-label="体調 ${e.body}">${dots(e.body, 'var(--body)')}</span>` : ''}</span>` : '';
const napMark = e => e.nap ? `<span class="nap" title="昼寝" aria-label="昼寝">${lu('bed', 14)}</span>` : '';
function entryBody(e, ro) {
  if (ro) return `<div class="en-t">${napMark(e)}${entryTextHTML(e.text)}</div>${entryMeta(e)}`; // 見るだけ（カレンダーの月の画面で選んだ日）
  if (S.editEntry === e.id) return entryEditor(e);
  const open = S.openEntry === e.id;
  return `<button class="more" data-act="entryMenu" data-arg="${e.id}" aria-label="この記録の操作" aria-expanded="${open}">${lu('ellipsis', 16)}</button><div class="en-t">${napMark(e)}${entryTextHTML(e.text)}</div>${entryMeta(e)}${open ? `<div class="en-menu"><button class="btn sm" data-act="entryEdit" data-arg="${e.id}">直す</button><button class="btn ghost sm" data-act="entryDelete" data-arg="${e.id}">消す</button><button class="btn ghost sm" data-act="entryMenu" data-arg="">閉じる</button></div>` : ''}`;
}
// 今日の流れの1行：記録か、守れた約束（約束は押した時刻に「◐ ② 外に出る（すこし）」）
function itemBody(e, ro) {
  if (e.sd) return sdLineHTML(e.s);
  if (e.vg) return vgLineHTML(e.h);
  if (!e.pr) return entryBody(e, ro);
  const p = e.p; return `<span class="yk-line ${p.lv}">${promiseDot(p.lv)}<span>${esc(p.n)} ${esc(p.title)}${p.lv === 'min' ? `<span class="faint">（${esc(p.min)}）</span>` : ''}</span></span>`;
}
// PCの自動シャットダウンの記録（見張り役が days/<日付>.shutdown に書く）
function sdLineHTML(s) {
  const how = s.how === 'hibernate' ? '休止状態' : 'シャットダウン';
  const note = [how, s.ext ? '15分延長' : '延長なし', s.obs ? 'OBSを閉じた30分後' : ''].filter(Boolean).join('・');
  return `<span class="sd-line"><span class="ic-lead">${lu('power', 14)}</span><span>PCを自動で終了<span class="faint">（${note}${s.planned ? `・設定 ${esc(s.planned)}` : ''}）</span></span></span>`;
}
function entryEditor(e) {
  const sel = (k, label) => `<label class="ee-f">${label}<select class="field" id="ee-${k}" data-draft>${['', 1, 2, 3, 4, 5].map(v => `<option value="${v}" ${String(draft('ee-' + k, e[k] || '')) === String(v) ? 'selected' : ''}>${v || '－'}</option>`).join('')}</select></label>`;
  return `<div class="ee"><textarea class="field" id="ee-text" data-draft rows="2" aria-label="記録を直す">${esc(draft('ee-text', e.text || ''))}</textarea>
    <div class="ee-row">${sel('mood', '気分')}${sel('body', '体調')}<label class="ee-f"><input type="checkbox" id="ee-nap" ${draft('ee-nap', e.nap ? 'on' : '') ? 'checked' : ''} data-onchg="eeNap">${lu('bed', 14)}昼寝</label><span class="spacer"></span><button class="btn ghost sm" data-act="entryEditCancel">やめる</button><button class="btn primary sm" data-act="entrySave" data-arg="${e.id}">保存</button></div></div>`;
}
// 就寝・寝る時刻の予定（今日の流れでは控えめな1行にする。時間の幅は持たせない）
const isBedEv = x => /^🌙\s*(就寝|寝る時刻)/.test(x.title || ''); // 🌙 寝る時刻（予定）・🌙 就寝（締めたあと）・🌙 就寝の目安（前の名前）
// 予定の名前：先頭の 🌙／☀（Daylogが入れる予定の印）はアイコンにする。カレンダーの名前そのものは変えない
function evTitleHTML(title) {
  const t = String(title || '');
  if (/^🌙\s*/.test(t)) return `<span class="ic-lead">${lu('moon', 14)}</span>${esc(t.replace(/^🌙\s*/, ''))}`;
  if (/^☀️?\s*/.test(t)) return `<span class="ic-lead">${lu('sunrise', 14)}</span>${esc(t.replace(/^☀️?\s*/, ''))}`;
  return esc(t);
}
/* 今日の流れ（2026-11-28 作り直し）
   ・行は3種類だけ：目印（起きた・いま・就寝）、記録（日記・約束）、まとまり（睡眠・予定。左の列に始まりと終わりを縦に並べる）
   ・時刻はすべて左の列。間の時間は「空き」（これから＝押して予定を入れる／過ぎた＝長さだけ）
   ・高さは 8px きざみ（空きは 32/40/48/64、過ぎた空きは 16/24） */
const GAP_MIN = 15 * 6e4;
const durText = ms => { const m = Math.round(ms / 6e4); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}時間${r ? r + '分' : ''}` : `${r}分`; };
const gapPx = (mins, fut, gameIn) => {
  if (gameIn) return Math.min(144, Math.max(48, Math.round((16 + mins * 0.5) / 8) * 8));
  if (fut) return mins < 45 ? 32 : mins < 90 ? 40 : mins < 180 ? 48 : 64;
  return mins < 60 ? 16 : 24;
};
// 就寝の行の右側：寝る時刻を変える・通知の印・寝る時刻との差（夜モードの後）
function bedSideHTML(d, done) {
  if (d !== today()) return '';
  const day = getDay(d); const bt = day.bedtime; const out = [];
  if (done) {
    const act = (bt && bt.actual) || closedAt(d);
    if (act && bt && bt.time) { const diff = Math.round((act - slotDate(d, bt.time).getTime()) / 6e4); out.push(`<span class="fl-sub">${Math.abs(diff) < 5 ? '決めた時刻どおり' : diff > 0 ? `決めた時刻+${fmtMin(diff)}` : `決めた時刻−${fmtMin(-diff)}`}</span>`); }
    if (act) out.push(fixBtn('sleep:' + d, '就寝時刻を直す'));
    return out.join('');
  }
  if (bt && bt.eventId && day.mode !== 'rest') out.push(`<span class="bell" data-tip="45分前に通知" aria-label="45分前に通知">${ICON.bell}</span>`);
  if (bt && !closedAt(d)) out.push(fixBtn('bed:' + d, '今日の寝る時刻を変える'));
  return out.join('');
}
// o.ro：見るだけ（カレンダーの月の画面で選んだ日の流れ。記録の⋯・時刻の直し・予定の⋯は出さない）、o.title：見出し
function timelineHTML(d, o = {}) {
  const ro = !!o.ro; const st = S.events[d] || {};
  const evs = effEvents(d);
  const timed = evs.filter(x => !x.allDay);
  const calOf = k => CFG.CALS.find(c => c.key === k) || CFG.CALS[0];
  const now = Date.now(); const isToday = d === today();
  const isOn = x => isToday && !x.canceled && x.start <= now && now < x.end;
  // 予定の時間内に書いた記録は、その予定のまとまりの中に入れる
  // （重なっていたら、今進んでいる予定を優先。なければ後から始まった予定の中）
  const kids = new Map(); const loose = [];
  const sdRec = getDay(d).shutdown;
  const items = [...(getDay(d).entries || []), ...promisesKept(d).filter(p => p.at).map(p => ({ pr: true, id: 'pr' + p.id, t: p.at, p })), ...(sdRec && sdRec.at ? [{ sd: true, id: 'sd' + d, t: sdRec.at, s: sdRec }] : []), ...valoGate(d).hits.map(h => ({ vg: true, id: 'vg' + h.at, t: h.at, h }))];
  for (const e of items) {
    let host = null;
    for (const x of timed) {
      if (x.canceled || isBedEv(x) || !(x.start <= e.t && e.t < x.end)) continue;
      if (!host || (isOn(x) && !isOn(host)) || (isOn(x) === isOn(host) && x.start > host.start)) host = x;
    }
    if (host) { const k = host.cal + '|' + host.id; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(e); } else loose.push(e);
  }
  const rng = dayRange(d, timed, loose);
  const games = gameSessions(d); // ゲームをした時間（重ねる帯）
  if (rng && games.length) rng.to = Math.max(rng.to, ...games.map(g => g.to)); // 寝る時刻より後までゲームをしていたら、その分まで流れを伸ばす
  const ongoing = timed.filter(isOn);
  const y = addDays(d, -1);
  const prevSleep = rng && rng.wake ? sleepAt(y) : null;
  const rows = [];
  if (rng && rng.wake) rows.push({ kind: 'sleep', t: prevSleep && prevSleep < rng.wake ? prevSleep : rng.wake, o: 0, busy: rng.wake });
  for (const x of timed) rows.push({ kind: isBedEv(x) && !x.canceled ? 'bed' : 'ev', t: x.start, o: 1, x, busy: !x.canceled && !isBedEv(x) ? x.end : 0 });
  for (const e of loose) rows.push({ kind: 'en', t: e.t, o: 2, e });
  if (isToday && !ongoing.length) rows.push({ kind: 'now', t: now, o: 3 });
  rows.sort((a, b) => a.t - b.t || a.o - b.o);
  const grid = !ro && flowGrid();
  const gridBtn = ro ? '' : `<button class="iconbtn" data-act="flowGrid" aria-pressed="${grid}" aria-label="${grid ? 'ふつうの流れに戻す' : '1時間1ますで見る'}" title="${grid ? 'ふつうの流れ' : '1時間1ます'}">${lu(grid ? 'list' : 'rows-3', 18)}</button>`;
  const tools = st.loading ? '<span class="thinking">読み込み中</span>'
    : ro ? (evSnapped(d) ? `<span class="faint snapnote" data-tip="その日の終わりの予定の形で残している">${lu('clock', 14)}その日のまま</span>` : '')
    : gridBtn + (S.mcp ? `<button class="iconbtn plusbtn" data-act="todayPlan" aria-label="今日の予定を足す" title="今日の予定を足す">${lu('plus', 18)}</button><button class="iconbtn" data-act="reloadEvents" aria-label="予定を読み込み直す" title="読み込み直す">${ICON.reload}</button>` : '');
  let h = `<h2 class="sec"><span>${esc(o.title || '今日の流れ')}</span><span class="r">${tools}</span></h2>`;
  if (!S.mcp) h += `<div class="err">Googleカレンダー未接続</div>`;
  if (st.error) h += `<div class="err">${esc(st.error.msg)}${st.error.code === 'approval_required' ? ' <button class="btn sm" data-act="reloadEvents">許可して読み込む</button>' : ''}</div>`;
  if (grid) return h + hourGridHTML(d, { timed, items, rng, games, prevSleep, calOf, isOn });
  if (!rows.some(r => r.kind !== 'now')) {
    h += `<div class="empty">${ro ? (d > today() ? '予定なし' : '記録なし') : 'なし'}</div>`;
    return h;
  }
  const fixOr = (key, label, inner) => ro ? inner : S.timeFix && S.timeFix.key === key ? timeFixHTML() : inner + fixBtn(key, label);
  const nowFr = () => `<div class="fr fr-now" data-ts="${now}"><time>${hm(now)}</time><div class="c2"><span>いま</span></div></div>`;
  const kidRows = (list, withNow) => {
    let out = ''; let placed = !withNow;
    for (const e of list) {
      if (!placed && e.t > now) { out += nowFr(); placed = true; }
      out += `<div class="fr fr-k${e.pr || e.sd || e.vg ? ' fr-yk' : ''}${fxc('ent' + e.id, 'new')}" data-ts="${e.t}"><time>${hm(e.t)}</time><div class="c2">${itemBody(e, ro)}</div></div>`;
    }
    if (!placed) out += nowFr();
    return out;
  };
  // 空き：これから（いまより後）なら押せる帯、過ぎた分は長さだけ
  const gapLI = (from, to) => {
    const ms = to - from; const fut = isToday && from >= now - 6e4;
    if (ms < (fut ? GAP_MIN : 2 * GAP_MIN)) return ''; // 過ぎた時間は30分以上あいたときだけ
    const mins = ms / 6e4;
    // 過ぎた空きでも、ゲームをしていた時間を含むときは、帯と札が見えるように長さに合わせて伸ばす
    const gameIn = !fut && games.some(g => Math.min(g.to, to) - Math.max(g.from, from) >= GAP_MIN);
    const px = gapPx(mins, fut, gameIn);
    if (!fut) return `<li class="gap past" style="--h:${px}px" data-ts="${from}" data-te="${to}" aria-label="${durText(ms)}、予定も記録もない時間"><span class="g-t">${durText(ms)}</span></li>`;
    const m = Math.ceil((from - dayStart(d).getTime()) / (15 * 6e4)) * 15;
    const inner = `<b>空き</b><span class="g-d">${durText(ms)}</span>`;
    return `<li class="gap fut" style="--h:${px}px" data-ts="${from}" data-te="${to}">${S.mcp && !ro ? `<button class="g-pill" data-act="calNew" data-arg="${d}@${m}" aria-label="${hm(from)}から${durText(ms)}空いている。この時間に予定を入れる">${inner}${lu('plus', 14)}</button>` : `<span class="g-pill">${inner}</span>`}</li>`;
  };
  const lis = []; let mark = rng ? Math.min(rng.from, rows[0].t) : rows[0].t;
  for (const r of rows) {
    lis.push(gapLI(mark, r.t));
    if (r.kind === 'sleep') {
      // 睡眠のまとまり：左の列に寝た時刻と起きた時刻。睡眠の長さは寝た時刻の行に
      const w = rng.wake; const slept = prevSleep && prevSleep < w; const long = slept && w - prevSleep > 20 * 3600e3;
      const sRow = slept
        ? `<div class="fr fr-s"><time>${hm(prevSleep)}</time><div class="c2"><span class="sl-d"${long ? ' data-tip="前夜の就寝時刻、要確認"' : ''}>睡眠 ${durText(w - prevSleep)}${long ? '？' : ''}</span>${fixOr('sleep:' + y, '前夜の就寝時刻を直す', '')}</div></div>`
        : '';
      const wRow = `<div class="fr fr-w"><time>${hm(w)}</time><div class="c2"><span class="fl-lb">${lu('sunrise', 14)}起床</span>${fixOr('wake:' + d, '起床時刻を直す', '')}${slept ? '' : `<span class="fl-sub">前の晩の就寝 —</span>${fixOr('sleep:' + y, '前夜の就寝時刻を直す', '')}`}</div></div>`;
      lis.push(`<li class="fl-sleep${slept ? '' : ' solo'}" data-ts="${slept ? prevSleep : w}" data-te="${w}">${sRow}${wRow}</li>`);
    } else if (r.kind === 'now') {
      lis.push(`<li class="fl fl-now" data-ts="${now}"><time>${hm(now)}</time><div class="c2"><span>いま</span></div></li>`);
    } else if (r.kind === 'en') {
      lis.push(`<li class="fl ${r.e.pr || r.e.sd || r.e.vg ? 'fl-yk' : 'fl-en'}${fxc('ent' + r.e.id, 'new')}" data-ts="${r.e.t}"><time>${hm(r.e.t)}</time><div class="c2">${itemBody(r.e, ro)}</div></li>`);
    } else if (r.kind === 'bed') {
      const x = r.x; const key = x.cal + '|' + x.id; const done = !/目安|寝る時刻/.test(x.title);
      lis.push(`<li class="fl fl-bed${done ? ' done' : ''}" data-ts="${x.start}"><time>${hm(x.start)}</time><div class="c2"><span class="fl-lb bl-t" ${x.ghost ? '' : `data-act="calOpen" data-arg="${esc(key)}"`}>${lu('moon', 14)}${done ? '就寝' : '寝る時刻'}</span>${ro ? '' : S.timeFix && S.timeFix.key === (done ? 'sleep:' : 'bed:') + d ? timeFixHTML() : bedSideHTML(d, done)}</div></li>`);
    } else {
      const x = r.x; const c = calOf(x.cal); const key = x.cal + '|' + x.id; const on = isOn(x);
      const list = (kids.get(key) || []).sort((a, b) => a.t - b.t);
      const state = x.canceled ? '<span class="evstate">キャンセル</span>' : x.endedAt ? `<span class="evstate">早めに終了</span>` : '';
      const meta = state + (x.canceled ? '' : bellHTML(x));
      // 中に記録がない予定は1行：左に「始まり／終わり」を縦に並べる。記録があるときは終わりをまとまりの一番下に
      const solo = !list.length && !on && S.evMenu !== key;
      const endT = x.canceled ? '' : hm(x.end);
      // 今日の流れでは予定をドラッグで動かさない（動かすのはカレンダーの週の画面だけ）
      lis.push(`<li class="ev ${on ? 'is-now' : ''} ${x.canceled ? 'canceled' : ''} ${x.endedAt ? 'ended' : ''}${fxc('moved' + key, 'moved')}" style="--c:${c.color}" data-t="${x.start}" data-ts="${x.start}" data-te="${x.canceled ? x.start : x.end}">`
        + `<div class="fr fr-h"><time${solo && endT ? ` aria-label="${hm(x.start)}から${endT}"` : ''}>${hm(x.start)}${solo && endT ? `<span class="te">${endT}</span>` : ''}</time><div class="c2 ev-head" ${x.ghost ? '' : `data-act="calOpen" data-arg="${esc(key)}"`}>${isToday && !ro ? `<button class="evmore" data-act="evMenu" data-arg="${esc(key)}" aria-label="この予定を終える・キャンセルする" aria-expanded="${S.evMenu === key}">${lu('ellipsis', 16)}</button>` : ''}<div class="t">${evTitleHTML(x.title)}</div>${solo ? `<div class="m">${endT ? `<span class="dur">${durText(x.end - x.start)}</span>` : ''}${meta}</div>` : ''}</div></div>`
        + (S.evMenu === key ? `<div class="fr"><span></span><div class="c2">${evMenuHTML(d, x, key)}</div></div>` : '')
        + kidRows(list, on)
        + (solo ? '' : `<div class="fr fr-e"><time${endT ? ` aria-label="終わり ${endT}"` : ''}>${endT}</time><div class="c2 m">${meta}</div></div>`)
        + `</li>`);
    }
    mark = Math.max(mark, r.t, r.busy || 0);
  }
  // 最後の行から寝るまで。就寝の予定がないときは、寝る時刻（夜モードの後は寝た時刻）の行を出す
  const bedRow = rows.some(r => r.kind === 'bed');
  const bt = getDay(d).bedtime; const closed = closedAt(d);
  if (rng && rng.to > mark) lis.push(gapLI(mark, rng.to));
  if (!bedRow && rng) {
    const act = closed ? ((bt && bt.actual) || closed) : null;
    if (act) lis.push(`<li class="fl fl-bed done" data-ts="${act}"><time>${hm(act)}</time><div class="c2"><span class="fl-lb bl-t">${lu('moon', 14)}就寝</span>${ro ? '' : S.timeFix && S.timeFix.key === 'sleep:' + d ? timeFixHTML() : bedSideHTML(d, true)}</div></li>`);
    else if (bt && bt.time && Math.abs(slotDate(d, bt.time).getTime() - rng.to) < 6e4) lis.push(`<li class="fl fl-bed" data-ts="${rng.to}"><time>${bt.time}</time><div class="c2"><span class="fl-lb bl-t">${lu('moon', 14)}寝る時刻</span>${ro ? '' : S.timeFix && S.timeFix.key === 'bed:' + d ? timeFixHTML() : bedSideHTML(d, false)}</div></li>`);
  }
  // ゲームをした時間は、その時間の上に重ねるうすいオレンジの帯（予定にもかぶる）。位置は描いたあとに gameLinesLayout() が決める
  h += `<ul class="flow${games.length ? ' has-games' : ''}${ro ? ' ro' : ''}" data-day="${d}">${lis.join('')}</ul>`;
  return h;
}
// ── 1時間1ます（2027-01-02・ためし）：起床（なければ最初の予定・記録）の時から、寝る時刻（または今）の時まで、1時間ずつ1行
// ・左端の細い帯：その1時間のうち、予定（カレンダーの色）・ゲーム（オレンジ）・睡眠（灰色）だった分を長さで塗る
// ・中身：その1時間に始まった予定と、書いた記録（記録はふつうの流れと同じく押して直せる）。今の時刻は線
// ・これからの空いたますは押すとその時刻で予定を作る。どちらで見るかは端末ごとに覚える（daylog-flow-grid）
// ・2027-01-02 から最初の表示はこちら（ふつうの流れを選んだ端末は '0' を覚える）
const FLOW_GRID_KEY = 'daylog-flow-grid';
const flowGrid = () => { try { return localStorage.getItem(FLOW_GRID_KEY) !== '0'; } catch (_) { return true; } };
A.flowGrid = () => { try { localStorage.setItem(FLOW_GRID_KEY, flowGrid() ? '0' : '1'); } catch (_) {} render(); };
function hourGridHTML(d, c) {
  const H = 3600e3, now = Date.now(), isToday = d === today();
  const live = c.timed.filter(x => !x.canceled);
  const bed = live.find(isBedEv);
  const bt = getDay(d).bedtime; const closed = closedAt(d);
  const bedAt = closed ? ((bt && bt.actual) || closed) : bed ? bed.start : bt && bt.time ? slotDate(d, bt.time).getTime() : null;
  const wake = c.rng && c.rng.wake;
  const ts = [...live.filter(x => !isBedEv(x)).flatMap(x => [x.start, x.end]), ...c.items.map(e => e.t), ...c.games.flatMap(g => [g.from, g.to]), wake, bedAt, isToday ? now : null].filter(Boolean);
  if (!ts.length) return '<div class="empty">なし</div>';
  const floorH = t => { const x = new Date(t); x.setMinutes(0, 0, 0); return x.getTime(); };
  const d0 = dayStart(d).getTime(), d1 = d0 + 24 * H;
  let from = Math.max(d0, floorH(wake || Math.min(...ts))), to = Math.min(d1, floorH(Math.max(...ts) - 1) + H);
  if (to <= from) to = from + H;
  const segs = []; // 左端の帯に塗るもの
  if (wake && c.prevSleep && c.prevSleep < wake) segs.push({ a: c.prevSleep, b: wake, cls: 'sl' });
  for (const x of live) if (!isBedEv(x)) segs.push({ a: x.start, b: x.end, col: c.calOf(x.cal).color });
  for (const g of c.games) segs.push({ a: g.from, b: g.to, cls: 'gm' });
  if (bedAt && (!isToday || closed)) segs.push({ a: bedAt, b: d1, cls: 'sl' });
  // 予定は「枠」：始まりから終わりまで、時をまたいでも枠が続く（2027-01-02）。予定の時間の中の記録・ゲーム・「いま」は枠の中
  // 枠は重ならない：開いている枠の中で始まる予定は、その枠の中の小さいカードにする
  const evs = live.filter(x => !isBedEv(x)).sort((a, b) => a.start - b.start || b.end - a.end);
  const boxes = [], inner = [];
  for (const x of evs) { const open = boxes.find(bx => bx.s <= x.start && x.start < bx.e); if (open) inner.push({ x, box: open }); else boxes.push({ s: x.start, e: x.end, x }); }
  const boxOf = t => boxes.find(bx => bx.s <= t && t < bx.e) || null;
  const evCard = (x, head) => { const key = x.cal + '|' + x.id; const on = c.isOn(x);
    return `<div class="hg-it hg-ev${head ? ' hg-bh' : ''}${on ? ' is-now' : ''}${x.endedAt ? ' ended' : ''}" style="--c:${c.calOf(x.cal).color}" ${x.ghost ? '' : `data-act="calOpen" data-arg="${esc(key)}"`}><time>${hm(x.start)}</time><span class="t">${evTitleHTML(x.title)}</span><span class="dur">${durText(x.end - x.start)}</span></div>`; };
  const out = [];
  for (let h0 = from; h0 < to; h0 += H) {
    const h1 = h0 + H; const past = isToday ? h1 <= now : d < today(); const cur = isToday && h0 <= now && now < h1;
    const bar = segs.filter(s => s.a < h1 && s.b > h0).map(s => `<i class="${s.cls || ''}" style="top:${((Math.max(s.a, h0) - h0) / H * 100).toFixed(1)}%;height:${((Math.min(s.b, h1) - Math.max(s.a, h0)) / H * 100).toFixed(1)}%${s.col ? ';--c:' + s.col : ''}"></i>`).join('');
    const pts = []; // この時の中の点（時刻のある行）
    if (wake && wake >= h0 && wake < h1) pts.push({ t: wake, html: `<div class="hg-it hg-mark"><time>${hm(wake)}</time><span>${lu('sunrise', 14)}起床</span></div>` });
    for (const { x } of inner) if (x.start >= h0 && x.start < h1) pts.push({ t: x.start, html: evCard(x, false) });
    for (const x of c.timed) if (x.canceled && x.start >= h0 && x.start < h1) pts.push({ t: x.start, html: `<div class="hg-it hg-ev canceled" style="--c:${c.calOf(x.cal).color}"><time>${hm(x.start)}</time><span class="t">${evTitleHTML(x.title)}</span><span class="evstate">キャンセル</span></div>` });
    for (const g of c.games) if (g.from >= h0 && g.from < h1) pts.push({ t: g.from, html: `<div class="hg-it hg-gm"><time>${hm(g.from)}</time><span>${ICON.pad}${esc(g.name)}</span><span class="dur">${fmtMin(g.min)}</span></div>` });
    for (const e of c.items) if (e.t >= h0 && e.t < h1) pts.push({ t: e.t, html: `<div class="hg-it hg-en${e.pr || e.sd || e.vg ? ' hg-yk' : ''}"><time>${hm(e.t)}</time><div class="c2">${itemBody(e, false)}</div></div>` });
    if (bedAt && bedAt >= h0 && bedAt < h1) pts.push({ t: bedAt, html: `<div class="hg-it hg-mark"><time>${hm(bedAt)}</time><span>${lu('moon', 14)}${closed ? '就寝' : '寝る時刻'}</span>${!closed && isToday ? `<button class="hg-nb" data-act="openNight">夜モード 未完了</button>` : ''}</div>` });
    const here = boxes.filter(bx => bx.s < h1 && bx.e > h0);
    if (cur && (pts.length || here.length)) pts.push({ t: now, now: true, html: `<div class="hg-it hg-nowrow"><time>${hm(now)}</time><span>いま</span></div>` }); // 中身があるますは、並びの中に「いま」の行（線が文字にかからないように）
    // 並べる：枠の外の点と、この時にかかる枠（枠の中の点は枠の中へ）
    const rows = pts.filter(q => !here.includes(boxOf(q.t))).map(q => ({ k: q.t, o: q.now ? 1 : 0, html: q.html }));
    for (const bx of here) {
      const st = bx.s >= h0, en = bx.e <= h1, edge = bx.e === h1;
      const mine = pts.filter(q => boxOf(q.t) === bx).sort((a, b) => a.t - b.t || (a.now ? 1 : 0) - (b.now ? 1 : 0));
      const on = c.isOn(bx.x);
      rows.push({ k: Math.max(bx.s, h0), o: -1, html: `<div class="hg-box${st ? ' st' : ''}${en ? ' en' : ''}${edge || !en ? ' fill' : ''}${on ? ' is-now' : ''}${bx.x.endedAt ? ' ended' : ''}" style="--c:${c.calOf(bx.x.cal).color}">${st ? evCard(bx.x, true) : ''}${mine.map(q => q.html).join('')}</div>` });
    }
    rows.sort((a, b) => a.k - b.k || a.o - b.o);
    const busy = segs.some(s => !s.cls && s.a < h1 && s.b > h0);
    const add = !rows.length && !busy && isToday && h1 > now && S.mcp ? `<button class="hg-add" data-act="calNew" data-arg="${d}@${Math.round((Math.max(h0, now) - d0) / (15 * 6e4)) * 15}" aria-label="${hm(h0)}からの1時間に予定を入れる">${lu('plus', 14)}</button>` : '';
    const nowLine = cur && !rows.length ? `<div class="hg-now" style="top:${((now - h0) / H * 100).toFixed(1)}%"><span>${hm(now)}</span></div>` : '';
    out.push(`<li class="hg-h${past ? ' past' : ''}${cur ? ' cur' : ''}${here.some(bx => bx.s < h0) ? ' cont' : ''}" data-ts="${h0}"><time>${new Date(h0).getHours()}</time><div class="hg-cell"><div class="hg-bar" aria-hidden="true">${bar}</div>${nowLine}${rows.map(x => x.html).join('')}${add}</div></li>`);
  }
  return `<ul class="hg" data-day="${d}" aria-label="1時間ごとの流れ">${out.join('')}</ul>`;
}
// ゲームの帯：今日の流れは時間に比例していないので、行の「時刻→高さ」を並べて、その間を按分して線の上下を決める
function gameLinesLayout() { document.querySelectorAll('ul.flow[data-day]').forEach(gameLinesFor); }
function gameLinesFor(ul) { // ゲームの帯（今日の画面と、カレンダーの月の画面で選んだ日）
  ul.querySelectorAll('.gm-band, .gm-chip').forEach(el => el.remove());
  const d = ul.dataset.day; const games = gameSessions(d); if (!games.length) return;
  const base = ul.getBoundingClientRect().top;
  const pts = [];
  ul.querySelectorAll('[data-ts]').forEach(el => {
    const r = el.getBoundingClientRect(); const ts = Number(el.dataset.ts), te = Number(el.dataset.te);
    if (!ts) return;
    if (te && te > ts) { pts.push([ts, r.top - base]); pts.push([te, r.bottom - base]); }
    else pts.push([ts, r.top - base + Math.min(11, r.height / 2)]);
  });
  if (!pts.length) return;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (let i = 1; i < pts.length; i++) if (pts[i][1] < pts[i - 1][1]) pts[i][1] = pts[i - 1][1]; // 下へ向かうだけ（重なる予定があっても逆戻りしない）
  const yAt = t => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [t1, y1] = pts[i]; const [t0, y0] = pts[i - 1];
      if (t <= t1) return t1 === t0 ? y1 : y0 + (y1 - y0) * (t - t0) / (t1 - t0);
    }
    return pts[pts.length - 1][1];
  };
  // うすいオレンジの帯を、その時間の上に重ねる（予定のカードにもかぶる）。右下に「🎮 名前 長さ」の札
  const now = Date.now(); const isToday = d === today(); let lastChip = -1e9;
  // 寝る時刻（その日の寝る時刻。なければ「🌙 寝る時刻」の予定の始まり）。過ぎてからの部分は帯を濃く
  const bt = getDay(d).bedtime; const bedEv = effEvents(d).find(x => !x.canceled && /^🌙\s*(就寝の目安|寝る時刻)/.test(x.title || ''));
  const target = bt && bt.time ? slotDate(d, bt.time).getTime() : bedEv ? bedEv.start : null;
  for (const g of games) {
    const y1 = yAt(g.from), y2 = Math.max(y1 + 26, yAt(g.to)); const live = isToday && now - g.to < 7 * 6e4;
    const dur = durText(g.min * 6e4);
    const lateFrom = target && g.to > target ? Math.max(g.from, target) : null;
    const lateTxt = lateFrom ? `\nうち寝る時刻（${hm(target)}）を過ぎてから ${durText(g.to - lateFrom)}` : '';
    const tip = `${g.name}\n${hm(g.from)}〜${live ? 'いま' : hm(g.to)}（${dur}${live ? '・継続中' : ''}）${lateTxt}`;
    const band = document.createElement('div');
    band.className = 'gm-band' + (live ? ' live' : ''); band.setAttribute('aria-hidden', 'true');
    band.style.top = y1 + 'px'; band.style.height = (y2 - y1) + 'px';
    ul.appendChild(band);
    if (lateFrom) { // 寝る時刻を過ぎてからの部分：同じ帯の上に、もう一段濃い帯を重ねる
      const ly = Math.max(y1, Math.min(y2, yAt(lateFrom)));
      if (y2 - ly >= 2) { const late = document.createElement('div'); late.className = 'gm-band late'; late.setAttribute('aria-hidden', 'true'); late.style.top = ly + 'px'; late.style.height = (y2 - ly) + 'px'; ul.appendChild(late); }
    }
    // 札は帯の右下（行の「⋯」は右上にあるので、かぶりにくい）。前の札と重なるときは少し下へ
    const chipTop = Math.max(y2 - 26, lastChip + 26); lastChip = chipTop;
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'gm-chip' + (live ? ' live' : '') + (lateFrom ? ' late' : '');
    chip.style.top = chipTop + 'px'; chip.dataset.tip = tip; chip.setAttribute('aria-label', tip.replace('\n', ' '));
    chip.innerHTML = `<span class="gm-ic" aria-hidden="true">${lu('gamepad-2', 14)}</span><span class="gm-n">${esc(g.name)}</span><b>${live ? 'プレイ中 ' : ''}${dur}</b>`;
    ul.appendChild(chip);
  }
}
let gameLinesT = 0;
window.addEventListener('resize', () => { clearTimeout(gameLinesT); gameLinesT = setTimeout(gameLinesLayout, 120); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.view === 'today' || S.view === 'cal') gameLinesLayout(); });

/* ── 予定の終了・キャンセル（Daylogの記録。.｡oOの予定はカレンダーにも反映） ── */
const evKey = x => x.cal + '|' + x.id;
// その日の予定の控え（days の evsnap）：その日のうちは読むたびに写し直し、日が終わったら固定する。
// 過ぎた日は控えを使うので、あとでカレンダーで予定を動かしたり消したりしても、その日の流れは当時のまま
const evSnapped = d => d < today() && !!(getDay(d).evsnap && Array.isArray(getDay(d).evsnap.list));
const evSource = d => evSnapped(d) ? getDay(d).evsnap.list : ((S.events[d] && S.events[d].list) || []);
function snapEvents(d, list) {
  if (!canWrite() || d > today() || (!S.days[d] && d !== today())) return; // 記録のない昔の日には作らない
  const old = getDay(d).evsnap;
  if (old && d < today()) return;
  const slim = list.map(x => ({ id: x.id, cal: x.cal, title: x.title, start: x.start, end: x.end, allDay: !!x.allDay, ...(x.allDay ? { date: x.date, ed: x.ed, span: x.span, nth: x.nth } : {}) }));
  if (old && JSON.stringify(old.list) === JSON.stringify(slim)) return;
  patchDay(d, { evsnap: { at: Date.now(), list: slim, ...(d < today() ? { late: true } : {}) } });
}
function effEvents(d) {
  const list = evSource(d).map(x => ({ ...x }));
  const log = getDay(d).evlog || {};
  for (const x of list) {
    const l = log[evKey(x)]; if (!l) continue;
    if (l.canceled) x.canceled = true;
    else if (l.endedAt) { x.plannedEnd = l.end || x.end; x.endedAt = l.endedAt; x.end = Math.min(x.end, l.endedAt); }
  }
  // カレンダーから消した（.｡oOでキャンセルした）予定も、記録として残して見せる
  for (const [k, l] of Object.entries(log)) if (l.canceled && !list.some(x => evKey(x) === k)) list.push({ id: l.id, cal: l.cal, title: l.title, start: l.start, end: l.end, allDay: false, canceled: true, ghost: true });
  return list.sort((a, b) => a.start - b.start);
}
function evMenuHTML(d, x, key) {
  const now = Date.now(); const started = x.start <= now; const over = x.end <= now;
  const b = [];
  if (x.canceled) b.push(`<button class="link" data-act="evRestore" data-arg="${esc(key)}">キャンセル取り消し</button>`);
  else if (x.endedAt) b.push(`<button class="link" data-act="evRestore" data-arg="${esc(key)}">終了取り消し</button>`);
  else {
    if (started && !over) b.push(`<button class="link" data-act="evEnd" data-arg="${esc(key)}">いま終わった（${hm(now)}）</button>`);
    b.push(`<button class="link danger" data-act="evCancel" data-arg="${esc(key)}">${over || started ? '未実施（キャンセル）' : 'キャンセル'}</button>`);
  }
  const note = '';
  return `<div class="evmenu">${b.join('')}${note}</div>`;
}
// Claudeの通知係が残した記録：予約したら「🔔予約済み」、送ったら「🔔✓」（控えめに）
function bellHTML(x) {
  const n = x.cal === 'app' && S.notify[x.id]; if (!n) return '';
  const at = n.notifyAt ? hm(Date.parse(n.notifyAt)) : '';
  if (n.status === 'sent') return `<span class="bell sent" data-tip="${esc(`${n.sentAt ? hm(Date.parse(n.sentAt)) : at}に通知を送信`)}">${lu('bell', 14)}${lu('check', 12)}</span>`;
  return `<span class="bell" data-tip="${esc(`${at}にスマホへ通知する予定`)}">${ICON.bell}</span>`;
}
// 時の線を引く範囲：起きた時刻〜寝る時刻（夜モード後はその時刻）。今日はそれを過ぎても「いま」まで伸ばす
function dayRange(d, timed, loose) {
  const day = getDay(d); const now = Date.now(); const isToday = d === today();
  const wake = wakeAt(d);
  const firstT = Math.min(...timed.filter(x => !x.canceled).map(x => x.start), ...loose.map(e => e.t), isToday ? now : Infinity);
  const from = wake || (isFinite(firstT) ? firstT : null);
  if (!from) return null;
  const bt = day.bedtime; const closed = closedAt(d);
  let to = closed || (bt && bt.time ? slotDate(d, bt.time).getTime() : (sleepAt(d) || null));
  if (!to) to = isToday ? Math.max(now, slotDate(d, '02:00').getTime()) : from;
  if (isToday && !closed) to = Math.max(to, now);
  to = Math.min(to, dayStart(addDays(d, 1)).getTime() + 6 * 3600e3);
  return { from, to, wake };
}
const dots = (n, c) => `<span class="dots" style="--c:${c}" aria-label="${n}/5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= Math.round(n) ? 'on' : ''}"></i>`).join('')}</span>`;
function composerToolsHTML() {
  const c = S.comp;
  const pick = (key, label, color) => `<span class="pick" style="--c:${color}" role="group" aria-label="${label}">${label}${[1, 2, 3, 4, 5].map(i => `<button data-act="pick" data-arg="${key}:${i}" class="${c[key] >= i ? 'on' : ''}" aria-label="${label}${i}"><i></i></button>`).join('')}</span>`;
  return `<button class="toggle" data-act="toggleNap" aria-pressed="${c.nap}">${lu('bed', 14)}昼寝</button>${pick('mood', '気分', 'var(--mood)')}${pick('body', '体調', 'var(--body)')}`;
}
A.setMode = async m => {
  haptic();
  const d = today(); const day = getDay(d); const patch = { mode: m, modeAt: Date.now() };
  if (!day.wakeAt && !day.mode) patch.wakeAt = Date.now();
  await patchDay(d, patch);
  if (m !== day.mode) { modeSuggestion(d, m); maybeBed(true); schedulePCPush(); if (m === 'rest') dropBedEvent(d); else autoBedEvent(d); }
};
// 今日の寝る時刻がまだなら、設定の寝る時刻を置く（前の「目安」が残っている今日の分も、設定の時刻に置きかえる）
function maybeBed() {
  const d = today(); const day = getDay(d);
  if (!S.ready || !day.mode || closedAt(d)) return;
  if (!day.bedtime || !day.bedtime.time || day.bedtime.by === 'calc' || day.bedtime.by === 'claude') setBedtime(d, bedSetting(), 'set');
}
A.pick = arg => { const [k, v] = arg.split(':'); const n = Number(v); S.comp[k] = S.comp[k] === n ? 0 : n; render(); };
A.toggleNap = () => { S.comp.nap = !S.comp.nap; render(); };
A.sendEntry = () => {
  const ta = $('#composer-text'); const text = (ta ? ta.value : '').trim(); const c = S.comp;
  if (!text && !c.mood && !c.body && !c.nap) { toast('1行かスコアで記録'); return; }
  const d = today(); const day = getDay(d);
  const e = clean({ id: uid(), t: Date.now(), text, mood: c.mood || undefined, body: c.body || undefined, nap: c.nap || undefined });
  S.comp = { mood: 0, body: 0, nap: false };
  if (ta) { ta.value = ''; ta.style.height = 'auto'; ta.blur(); }
  setTimeout(compSync, 150);
  fx('ent' + e.id); patchDay(d, { entries: [...(day.entries || []), e] });
};
A.entryMenu = id => { S.openEntry = id || null; render(); };
A.entryEdit = id => { const e = (getDay(today()).entries || []).find(x => x.id === id); if (!e) return; S.editEntry = id; S.openEntry = null; Object.assign(S.drafts, { 'ee-text': e.text || '', 'ee-mood': e.mood || '', 'ee-body': e.body || '', 'ee-nap': e.nap ? 'on' : '' }); render(); setTimeout(() => { const t = $('#ee-text'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 50); };
A.entryEditCancel = () => { S.editEntry = null; render(); };
A.eeNap = (v, el) => { S.drafts['ee-nap'] = el.checked ? 'on' : ''; };
/* ── 起きた・寝た時刻を手で直す（さりげない ✎ から） ── */
const fixBtn = (key, label) => `<button class="fixbtn" data-act="timeFix" data-arg="${key}" aria-label="${label}" title="${label}">${lu('pencil', 12)}</button>`;
function timeFixHTML() {
  const f = S.timeFix; const label = f.kind === 'wake' ? '起床時刻' : '就寝時刻';
  return `<span class="timefix" role="group" aria-label="${label}を直す"><span class="faint">${label}</span><input type="time" class="field" id="tf-time" value="${esc(f.value || '')}" aria-label="${label}"><button class="btn primary sm" data-act="timeFixSave">保存</button><button class="btn ghost sm" data-act="timeFixCancel">やめる</button></span>`;
}
A.timeFix = key => {
  const [kind, d] = key.split(':');
  if (kind === 'bed') { const bt = getDay(d).bedtime; S.timeFix = { key, kind, d, value: (bt && bt.time) || bedSetting() }; render(); setTimeout(() => { const el = $('#tf-time'); if (el) el.focus(); }, 30); return; }
  const t = kind === 'wake' ? wakeAt(d) : sleepAt(d);
  S.timeFix = { key, kind, d, value: t ? hm(t) : '' }; render();
  setTimeout(() => { const el = $('#tf-time'); if (el) el.focus(); }, 30);
};
A.timeFixCancel = () => { S.timeFix = null; render(); };
A.timeFixSave = async () => {
  const f = S.timeFix; const el = $('#tf-time'); const v = el ? el.value : '';
  if (!f || !/^\d{1,2}:\d{2}$/.test(v)) { toast('時刻が未入力'); return; }
  S.timeFix = null;
  if (f.kind === 'bed') {
    // 今日の寝る時刻だけ変える（設定の毎日の寝る時刻はそのまま）
    const t = v.padStart(5, '0'); await setBedtime(f.d, t, 'user');
    toast(`今日の寝る時刻：${t}`); render(); return;
  }
  if (f.kind === 'wake') {
    // 起きた時刻：その日の朝（6時より前を選んだら、その日の早朝として扱う）
    const [h, m] = v.split(':').map(Number); const t = parseYmd(f.d); t.setHours(h, m, 0, 0);
    await patchDay(f.d, { wakeAt: t.getTime(), wakeFix: true });
    toast(`起床時刻：${v}`);
  } else {
    // 寝た時刻：その日の夜（0〜6時は次の日の深夜、起きた時刻より前の朝は次の日の朝）
    const t = sleepSlot(f.d, v); const day = getDay(f.d); const bt = day.bedtime;
    const patch = { sleepAt: t, sleepFix: true };
    if (bt && (bt.actual || closedAt(f.d))) patch.bedtime = { ...bt, actual: t, eventTime: bt.recorded ? v : bt.eventTime };
    await patchDay(f.d, patch);
    // カレンダーの「🌙 就寝」の記録も動かす
    if (bt && bt.recorded && bt.eventId && bt.eventId !== 'unknown' && S.mcp) {
      try { await updateEvent(bt.eventId, { startTime: isoLocal(new Date(t)), endTime: isoLocal(new Date(t + 15 * 6e4)) }); loadEvents(f.d, true); } catch (e) { toast(calWriteErr(e)); }
    }
    toast(`就寝時刻：${v}`);
  }
  render();
};
A.entrySave = id => {
  const d = today(); const day = getDay(d); const g = k => S.drafts[k];
  const entries = (day.entries || []).map(e => e.id !== id ? e : clean({ ...e, text: String(g('ee-text') || '').trim(), mood: Number(g('ee-mood')) || undefined, body: Number(g('ee-body')) || undefined, nap: g('ee-nap') ? true : undefined, editedAt: Date.now() }));
  S.editEntry = null; patchDay(d, { entries }); toast('記録を編集');
};
A.entryDelete = (id, el) => { if (leaveThen(el, '.fl-en, .fr-k', () => A.entryDelete(id))) return;
  const d = today(); const day = getDay(d); const e = (day.entries || []).find(x => x.id === id); if (!e) return;
  patchDay(d, { entries: day.entries.filter(x => x.id !== id) }); S.openEntry = null;
  S.undo = () => { const cur = getDay(d); patchDay(d, { entries: [...(cur.entries || []), { ...e, id: uid() }].sort((a, b) => a.t - b.t) }); };
  toast('記録を削除', true);
};
A.reloadEvents = () => loadEvents(S.view === 'today' ? today() : today(), true);
A.evMenu = key => { S.evMenu = S.evMenu === key ? null : key; render(); };
function findTodayEv(key) { return effEvents(today()).find(x => evKey(x) === key); }
async function writeEvLog(key, val) {
  const d = today(); const log = { ...(getDay(d).evlog || {}) };
  if (val) log[key] = val; else delete log[key];
  await patchDay(d, { evlog: log });
}
A.evEnd = async key => {
  const x = findTodayEv(key); if (!x) return; S.evMenu = null; const now = Date.now();
  await writeEvLog(key, { id: x.id, cal: x.cal, title: x.title, start: x.start, end: x.plannedEnd || x.end, endedAt: now, at: now });
  toast(`「${x.title}」：${hm(now)}に終了`);
  if (x.cal === 'app' && S.mcp) { try { await updateEvent(x.id, { startTime: isoLocal(new Date(x.start)), endTime: isoLocal(new Date(now)) }); afterCalWrite(); } catch (e) { toast(calWriteErr(e)); } }
};
A.evCancel = async key => {
  const x = findTodayEv(key); if (!x) return; S.evMenu = null; const now = Date.now();
  await writeEvLog(key, { id: x.id, cal: x.cal, title: x.title, start: x.start, end: x.plannedEnd || x.end, canceled: true, at: now });
  toast(`「${x.title}」：キャンセル`);
  if (x.cal === 'app' && S.mcp && x.start > now) { try { await deleteEvent(x.id); afterCalWrite(); } catch (e) { toast(calWriteErr(e)); } }
};
A.evRestore = async key => {
  const d = today(); const l = (getDay(d).evlog || {})[key]; if (!l) return; S.evMenu = null;
  const wasGhost = l.canceled && l.cal === 'app' && !((S.events[d] && S.events[d].list) || []).some(x => evKey(x) === key);
  await writeEvLog(key, null);
  if (l.cal === 'app' && S.mcp) {
    try {
      if (wasGhost) await createEvent({ summary: l.title, start: new Date(l.start), end: new Date(l.end), reminder: 15 });
      else if (l.endedAt) await updateEvent(l.id, { startTime: isoLocal(new Date(l.start)), endTime: isoLocal(new Date(l.end)) });
      afterCalWrite();
    } catch (e) { toast(calWriteErr(e)); }
  }
  toast('取り消し完了');
};

A.reSuggest = () => { const d = today(); const mode = getDay(d).mode; if (mode) modeSuggestion(d, mode, true); };
// 寝る時刻が決まったら、自動で.｡oOに「🌙 寝る時刻」を入れる（Claudeの予定済みタスクが45分前にスマホへ通知する）
function autoBedEvent(d) {
  const day = getDay(d); const bt = day.bedtime;
  if (!bt || !S.mcp || !canWrite() || !S.settings.bedtimeNotify || day.mode === 'rest' || S.busy.bedEv || d !== today() || closedAt(d)) return;
  if (bt.eventId && bt.eventTime === bt.time) return;
  A.bedEvent(true);
}
async function dropBedEvent(d) {
  const bt = getDay(d).bedtime; if (!bt || !bt.eventId || !S.mcp || bt.eventId === 'unknown') return;
  try { await deleteEvent(bt.eventId); } catch (_) {}
  await patchDay(d, { bedtime: { ...getDay(d).bedtime, eventId: null, eventTime: null } }); loadEvents(d, true);
}
const BED_TITLE = '🌙 寝る時刻';
const BED_TITLES = ['🌙 寝る時刻', '🌙 就寝の目安']; // 前の名前の予定も同じものとして扱う
// その夜（論理日の6時〜翌日の昼）の.｡oOにある寝る時刻の予定を探す。読めなかったら null
async function findBedEvents(d) {
  try {
    const r = await S.mcp.callTool(CFG.GCAL, 'list_events', { calendarId: CFG.APP_CAL, startTime: isoLocal(dayStart(d)), endTime: isoLocal(new Date(dayStart(addDays(d, 1)).getTime() + 6 * 3600e3)), pageSize: 100, orderBy: 'startTime' }, { cache: { staleTime: 0, gcTime: 60000, refresh: true } });
    const list = (r && r.payload && r.payload.events) || [];
    return list.filter(e => e && e.status !== 'cancelled' && BED_TITLES.includes((e.summary || '').trim())).map(e => e.id);
  } catch (_) { return null; }
}
A.bedEvent = async quiet => {
  const d = today(); const bt = getDay(d).bedtime; if (!bt || !S.mcp || !canWrite() || closedAt(d)) return; quiet = quiet === true;
  if (S.busy.bedEv) return;
  S.busy.bedEv = true; render();
  const start = slotDate(d, bt.time); const end = new Date(start.getTime() + 15 * 6e4);
  try {
    const found = await findBedEvents(d);
    if (found) {
      // 1つだけ残す（今の記録が指している予定を優先）。残りは重複なので消す
      const keep = found.includes(bt.eventId) ? bt.eventId : (found[0] || null);
      for (const id of found) if (id !== keep) { try { await deleteEvent(id); } catch (_) {} }
      if (keep !== bt.eventId) await patchDay(d, { bedtime: { ...getDay(d).bedtime, eventId: keep, eventTime: null } });
    } else if ((!bt.eventId || bt.eventId === 'unknown') && quiet) return; // カレンダーを確かめられないときは、重複を作らないよう自動では入れない
    const evId = getDay(d).bedtime.eventId;
    if (evId && evId !== 'unknown') { await updateEvent(evId, { startTime: isoLocal(start), endTime: isoLocal(end), summary: BED_TITLE, overrideReminders: pushCoversPhone() ? [] : [{ method: 'popup', minutes: 45 }] }); await patchDay(d, { bedtime: { ...getDay(d).bedtime, eventTime: bt.time } }); if (!quiet) toast(`通知を${bt.time}に合わせた。`); }
    else { const id = await createEvent({ summary: BED_TITLE, start, end, reminder: 45, description: 'Daylogの寝る時刻' }); await patchDay(d, { bedtime: { ...getDay(d).bedtime, eventId: id || 'unknown', eventTime: bt.time } }); if (!quiet) toast(`${bt.time}の就寝目安をカレンダーに入れた。45分前に通知が来る。`); }
    pushPCConfig();
  } catch (e) { if (!quiet) toast(calErr(e)); }
  finally { S.busy.bedEv = false; render(); loadEvents(d, true); }
};
A.habitToggle = id => { if (!id) return; fx('habit' + id); const d = S.night ? S.night.date : today(); const day = getDay(d); const on = !habitDone(day, id); patchDay(d, { habits: { ...(day.habits || {}), [id]: on, [id + 'At']: on ? Date.now() : null } }); };
A.bathToggle = () => A.habitToggle('bath');
// 約束：まだ → 半分 → ふつう → まだ。半分からふつうにしても、守れた時刻は最初のまま
A.promiseTap = id => {
  if (!id) return; const d = S.night ? S.night.date : today(); const day = getDay(d);
  const cur = promiseLv(day, id); const next = cur === null ? 'min' : cur === 'min' ? 'full' : null;
  const at = next ? (cur ? promiseAt(day, id) || Date.now() : Date.now()) : null;
  if (next) { fx('pr' + id); haptic(); }
  if (next === 'min' && !S.night) { const f = S.ykFlash = { id, d, at: Date.now() }; setTimeout(() => { if (S.ykFlash === f) { S.ykFlash = null; render(); } }, YK_FLASH_MS + 50); }
  patchDay(d, { promises: { ...(day.promises || {}), [id]: next, [id + 'At']: at } });
  const all = promiseList().every(p => (p.id === id ? next : promiseLv(day, p.id)));
  if (next && all && !promiseList().every(p => promiseLv(day, p.id))) toast('今日の約束、全達成');
};
function startMorning(d, adhoc) {
  const y = addDays(d, -1); const now = new Date(Date.now() + 15 * 6e4);
  S.sheet = null;
  S.night = { morning: true, adhoc: !!adhoc, date: y, step: 0, mood: 0, body: 0, text: '', plan: [], sent: { wake: 'ok' }, wake: `${pad(now.getHours())}:${pad(now.getMinutes())}`, meds: false, comment: '', name: '' };
  render(); loadEvents(d);
}
A.todayPlan = () => startMorning(today(), true);
function finishMorning() { const d = today(); const n = S.night; if (!getDay(d).morningPlan) patchDay(d, { morningPlan: { done: true, at: Date.now(), count: (n && n.plan.length) || 0 } }); S.night = null; render(); loadEvents(d, true); toast('今日の予定に追加'); }
