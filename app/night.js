// Daylog 本体の部品：重ねる画面：夜モード（振り返り・締め・目標と約束・寝る前チェック・星座）、シート
// ・読み込む順は app/parts.json。全部を1つにつないで、1つの関数の中で動かす（boot.js／tools/build_claude.py）

/* ───────── 重ねる画面（夜モード・シート） ───────── */
function overHTML() {
  if (S.timerOpen) return timerHTML();
  if (S.night) return `<div class="overlay" role="dialog" aria-modal="true" aria-label="夜モード">${nightHTML()}</div>`;
  if (S.calSheet) return `<div class="overlay" role="dialog" aria-modal="true" aria-label="予定">${calSheetHTML()}</div>`;
  if (S.sheet) return `<div class="overlay" role="dialog" aria-modal="true">${sheetHTML()}</div>`;
  return '';
}
// VALO の条件の部品（VALO のシートと朝の画面で共通）：必須タスクの一覧（完了の切りかえ・外す）＋追加の候補
const valoRowHTML = t => `<div class="vg-pick ${t.status === 'done' ? 'done' : ''}">${t.gone ? '<span class="box gone" aria-hidden="true"></span>' : `<button class="box" data-act="${t.status === 'done' ? 'taskUndo' : 'taskDone'}" data-arg="${esc(t.id)}" aria-label="${esc(t.title)}を${t.status === 'done' ? '未完了に戻す' : '完了にする'}">${t.status === 'done' ? CHECK : ''}</button>`}<span class="t">${esc(t.title)}</span><button class="vg-x" data-act="valoToggle" data-arg="${esc(t.id)}" aria-label="${esc(t.title)}を条件から外す">${lu('x', 14)}</button></div>`;
function valoPickHTML(d) {
  const g = valoGate(d); const row = valoRowHTML;
  const cands = Object.values(S.tasks).filter(t => t.status === 'open' && !g.ids.includes(t.id)).sort(byDeadline).slice(0, 20);
  return `${g.list.length ? g.list.map(row).join('') : '<div class="muted" style="font-size:13px;margin-top:4px">なし</div>'}
      <div class="eyebrow" style="margin-top:12px">追加</div>
      <div class="pick-list" style="margin-top:8px">${cands.length ? cands.map(t => `<button data-act="valoToggle" data-arg="${esc(t.id)}">${lu('plus', 12)}${esc(t.title)}</button>`).join('') : '<span class="muted" style="font-size:13px">やることなし</span>'}</div>`;
}
function sheetHTML() {
  const s = S.sheet; const d = today(); const day = getDay(d);
  const modeRow = `<div class="modes" role="group" aria-label="今日の体調">${Object.entries(MODES).map(([k, m]) => `<button class="mode" style="--c:${m.c}" data-act="setMode" data-arg="${k}" aria-pressed="${day.mode === k}">${m.label}<small>${m.hint}</small></button>`).join('')}</div>`;
  if (s.kind === 'welcome') {
    return `<div class="sheet"><div class="card"><h3>Daylogへようこそ</h3>
      <ul style="margin:0 0 12px;padding-left:1.2em;color:var(--fg-2);font-size:14px"><li>日中：思いついたら1行ずつ記録</li><li>寝る前：夜モードで今日の締め</li><li>記録ごとに星が増え、1日が星座に</li></ul>
      <div class="eyebrow">今日の体調は？</div>${modeRow}<div class="row" style="margin-top:16px"><span class="spacer"></span><button class="btn primary" data-act="closeSheet">はじめる</button></div></div></div>`;
  }
  if (s.kind === 'okaeri') {
    return `<div class="sheet"><div class="card"><h3>おかえり</h3><p class="muted" style="margin:0 0 12px">${s.gap}日ぶり。</p>
      <input class="field" style="width:100%" id="okaeri-text" data-draft placeholder="今の気分" value="${esc(draft('okaeri-text'))}" data-enter="okaeriSave">
      <div class="eyebrow" style="margin-top:12px">今日の体調は？</div>${modeRow}
      <div class="row" style="margin-top:16px"><button class="btn ghost" data-act="closeSheet">スキップ</button><span class="spacer"></span><button class="btn primary" data-act="okaeriSave">記録</button></div></div></div>`;
  }
  if (s.kind === 'first') { // 朝の画面（2027-01-02 作り直し）：体調 → 今日の予定 → VALO の条件 → 約束 → 目標
    const mk = monthKey(d), wk = weekStart(d);
    const mg = activeGoals('month', mk), wg = activeGoals('week', wk); const pl = promiseList();
    const wake = wakeAt(d), sl = sleepAt(addDays(d, -1));
    const slept = wake && sl && wake - sl > 3600e3 && wake - sl < 20 * 3600e3 ? Math.round((wake - sl) / 6e4) : 0;
    const bt = day.bedtime; const bed = bt && bt.time ? bt.time : bedSetting();
    const meta = [wake ? `<span>起床 <b>${hm(wake)}</b></span>` : '', slept ? `<span>睡眠 <b>${fmtMin(slept)}</b></span>` : '', `<span>就寝予定 <b>${esc(bed)}</b></span>`].filter(Boolean).join('');
    const evs = effEvents(d).filter(x => !x.allDay && !x.canceled && !isBedEv(x)).sort((a, b) => a.start - b.start);
    const ads = effEvents(d).filter(x => x.allDay && !x.canceled);
    const evHTML = evs.length || ads.length ? `<ul class="am-ev">${ads.map(x => `<li><time>終日</time><i style="--c:${calOfKey(x.cal).color}"></i><span>${esc(x.title)}</span></li>`).join('')}${evs.map(x => `<li><time>${hm(x.start)}</time><i style="--c:${calOfKey(x.cal).color}"></i><span>${esc(x.title)}</span></li>`).join('')}</ul>` : '<div class="am-none">なし</div>';
    const goal = (l, gs) => gs.length ? `<div class="am-goal"><span class="k">${l}</span><span>${gs.map(g => esc(g.title)).join('・')}</span></div>` : '';
    const sec = (title, body, extra = '') => `<section class="am-sec"><div class="am-h"><span>${title}</span>${extra}</div>${body}</section>`;
    return `<div class="sheet"><div class="card am"><div class="eyebrow">${dayLabel(d)}</div><h3 class="fx-blur" aria-label="今日の準備">${[...'今日の準備'].map((c, i) => `<span aria-hidden="true" style="--i:${i}">${c}</span>`).join('')}</h3>
      <div class="am-meta">${meta}</div>
      ${yesterdayNightHTML()}
      ${sec('体調', modeRow)}
      ${sec('予定', evHTML, evs.length ? `<b>${evs.length}</b>` : '')}
      ${sec(`${ICON.pad}VALO の条件`, valoPickHTML(d), `<span class="vg-state sm ${valoGate(d).state}">${lu(valoGate(d).state === 'open' ? 'lock-open' : 'lock', 12)}${VALO_TX[valoGate(d).state]}</span>`)}
      ${pl.length ? sec('約束', `<div class="am-pr">${pl.map((p, i) => `<div>${PROMISE_NUM[i]} ${esc(p.title)}<span class="faint">（${esc(p.min)}）</span></div>`).join('')}</div>`) : ''}
      ${mg.length || wg.length ? sec('目標', goal('今月', mg) + goal('今週', wg)) : ''}
      <div class="row" style="margin-top:16px">${!mg.length && !wg.length ? '<button class="btn ghost" data-act="sheetGoGoals">目標の設定</button>' : ''}<span class="spacer"></span><button class="btn primary" data-act="closeSheet">閉じる</button></div></div></div>`;
  }
  if (s.kind === 'valo') {
    const g = valoGate(d);
    return `<div class="sheet"><div class="card vg-sheet"><h3>${ICON.pad} VALO の条件</h3>
      <div class="vg-state ${g.state}">${lu(g.state === 'open' ? 'lock-open' : 'lock', 16)}${VALO_TX[g.state]}${g.need ? `<b>${g.done}/${g.need}</b>` : ''}${info('今日の必須タスクがぜんぶ完了で解禁。未完了に戻すとロック。ロック中にPCで起動すると、警告して記録する')}</div>
      <div class="eyebrow" style="margin-top:12px">今日の必須タスク</div>
      ${valoPickHTML(d)}
      ${g.hits.length ? `<div class="eyebrow" style="margin-top:16px">ロック中の起動</div><div class="vg-hitlist">${g.hits.map(h => `<span>${hm(h.at)}</span>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:16px"><span class="spacer"></span><button class="btn primary" data-act="closeSheet">閉じる</button></div></div></div>`;
  }
  if (s.kind === 'which') {
    const y = addDays(d, -1);
    return `<div class="sheet"><div class="card"><h3>どの日の締め？</h3><p class="muted" style="margin:0 0 12px">朝6時を過ぎ、日付が変更済み</p>
      <div class="row"><button class="btn primary" data-act="nightFor" data-arg="${y}">昨日（${dayLabel(y)}）の分として書く</button><button class="btn" data-act="nightFor" data-arg="${d}">今日（${dayLabel(d)}）の分にする</button></div>
      <div class="row" style="margin-top:12px"><button class="btn ghost" data-act="closeSheet">やめる</button></div></div></div>`;
  }
  return '';
}

// 夜モード（2026-11-27 作り直し・2026-12-30 ペットの一言を外した・2027-01-01 5画面→3画面）：今日の振り返り → 締め → 今日の星座
// ・振り返りで約束もその場でチェックできる（前の「目標と約束」）。締めに薬のチェックも入れた（前の「寝る前チェック」）
// ・気分・体調は、日中の記録があればその平均を最初から選んでおく（押さなくても締められる）
// 明日の予定づくりと「起きる」予定を送るのはやめた。朝の「今日の予定を足す」（＋ボタン）だけが予定を作る流れ（morning）を使う
const NIGHT_STEPS = ['今日の振り返り', '締め', '今日の星座'];
const NIGHT_KEYS = ['review', 'close', 'star'];
const MORNING_KEYS = ['plan', 'send'];
const nightKey = n => (n.morning ? MORNING_KEYS : NIGHT_KEYS)[n.step];
const nightStepOf = k => NIGHT_KEYS.indexOf(k);
// 今日の振り返り：その日にあったことを、数字と短い言葉だけで並べる（書くことはない）
function nightReviewHTML(d) {
  const day = getDay(d); const ents = (day.entries || []).filter(e => e && e.t);
  const timers = ents.filter(e => /^⏱/.test(e.text || '')); const notes = ents.filter(e => !/^⏱/.test(e.text || ''));
  const w = wakeAt(d); const now = Date.now();
  const done = Object.values(S.tasks).filter(t => t.status === 'done' && t.doneAt && logicalDate(t.doneAt) === d);
  const pk = promisesKept(d); const pl = promiseList();
  const game = typeof pcGame === 'function' ? pcGame(d) : 0;
  const tmin = timers.reduce((a, e) => { const m = String(e.text).match(/（(\d+)分/); return a + (m ? Number(m[1]) : 0); }, 0);
  const moods = ents.map(e => e.mood).filter(Boolean); const mAvg = moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : null;
  const row = (k, v) => `<div class="nv-row"><span class="nv-k">${k}</span><div class="nv-v">${v}</div></div>`;
  let h = '';
  h += row('起床', w ? `${hm(w)} · ${fmtMin(Math.max(0, Math.round((Math.min(now, dayStart(d).getTime() + 24 * 3600e3) - w) / 6e4)))}経過` : '<span class="faint">起床時刻不明</span>');
  h += row('約束', pl.length ? `<span class="nv-pr">${pl.map(p => { const lv = promiseLv(day, p.id); return `<button class="nv-prb ${lv || ''}${fxc('pr' + p.id, 'pop')}" data-act="promiseTap" data-arg="${esc(p.id)}" aria-pressed="${!!lv}" aria-label="${esc(p.title)}：${promiseLvText(lv)}（押すと まだ→半分→ふつう）">${promiseDot(lv)}${esc(promiseName(p, lv))}</button>`; }).join('')}</span><span class="faint">${pk.length}/${pl.length}</span>` : '<span class="faint">なし</span>');
  const goals = [...activeGoals('month', monthKey(d)), ...activeGoals('week', weekStart(d))];
  if (goals.length) h += row('目標', goals.map(g => `<div class="ic-row${g.status === 'done' ? ' nv-gdone' : ''}">${lu('sparkle', 13, { fill: g.status === 'done' })}${esc(g.title)}</div>`).join(''));
  h += row('記録', notes.length ? `${notes.length}回${mAvg ? `<span class="faint">・気分の平均 ${mAvg}</span>` : ''}<div class="nv-last">「${esc(String(notes[notes.length - 1].text || '').slice(0, 40))}${String(notes[notes.length - 1].text || '').length > 40 ? '…' : ''}」</div>` : '<span class="faint">なし</span>');
  h += row('完了', done.length ? done.slice(0, 5).map(t => `<div class="ic-row">${lu('check', 14)}${esc(t.title)}</div>`).join('') + (done.length > 5 ? `<div class="faint">ほか${done.length - 5}つ</div>` : '') : '<span class="faint">なし</span>');
  { const g = valoGate(d); if (g.need || g.hits.length) h += row('VALO', `${VALO_TX[g.state]}${g.need ? `<span class="faint"> ${g.done}/${g.need}</span>` : ''}${g.hits.length ? `<span class="faint">・ロック中の起動 ${g.hits.length}回</span>` : ''}`); }
  if (timers.length) h += row('タイマー', `${timers.length}回${tmin ? `・${fmtMin(tmin)}` : ''}`);
  if (game) h += row('ゲーム', fmtMin(game));
  return `<div class="card nv">${h}</div>`;
}
function nightHTML() {
  const n = S.night; const d = n.date; const day = getDay(d); const key = nightKey(n);
  const dotsH = `<div class="steps-dots" aria-hidden="true">${NIGHT_STEPS.map((_, i) => `<i class="${i === n.step ? 'on' : i < n.step ? 'done' : ''}"></i>`).join('')}</div>`;
  const head = n.morning ? `<div class="nm-title">${key === 'plan' ? '今日の予定' : '送る'}</div><div class="nm-sub">${dayLabel(addDays(d, 1))}${n.adhoc ? ' · 今から足す' : ''}</div>` : `${dotsH}<div class="nm-title">${NIGHT_STEPS[n.step]}</div><div class="nm-sub">${dayLabel(d)}の夜</div>`;
  let body = '', foot = '';
  const back = n.morning ? (key === 'plan' ? `<button class="btn ghost" data-act="nightClose">やめる</button>` : `<button class="btn ghost" data-act="nightBack">戻る</button>`)
    : key === 'star' ? '' : n.step > 0 ? `<button class="btn ghost" data-act="nightBack">戻る</button>` : `<button class="btn ghost" data-act="nightClose">あとで</button>`;
  if (key === 'review') {
    body = nightReviewHTML(d);
    foot = `${back}<span class="spacer"></span><button class="btn primary" data-act="nightNext">次へ</button>`;
  } else if (key === 'close') {
    const scale = (k, label, color) => `<div style="margin-top:12px"><div class="eyebrow">${label}</div><div class="scale" role="group" aria-label="${label}">${[1, 2, 3, 4, 5].map(i => `<button style="--c:${color}" data-act="nightScore" data-arg="${k}:${i}" aria-pressed="${n[k] === i}">${i}</button>`).join('')}</div><div class="scale-l"><span>低い</span><span>高い</span></div></div>`;
    body = `${scale('mood', '今日の気分', 'var(--mood)')}${scale('body', '今日の体調', 'var(--body)')}
      <div style="margin-top:16px"><div class="eyebrow">今日のまとめ</div><textarea class="field" id="night-text" data-draft placeholder="出来事・思ったこと">${esc(draft('night-text', n.text || ''))}</textarea></div>
      <button class="bigcheck" data-act="nightMeds" aria-pressed="${!!n.meds}" style="margin-top:12px"><span class="box">${n.meds ? CHECK : ''}</span><span>薬</span></button>`;
    foot = `${back}<span class="spacer"></span><button class="btn primary" data-act="nightNext">締め</button>`;
  } else if (key === 'star') {
    const quiet = day.mode === 'rest' && S.settings.restQuiet;
    body = `<div class="rise ${quiet ? 'static' : ''}" id="rise"><canvas id="rise-canvas" aria-label="今日の星座"></canvas><div class="nm">${esc(n.name || `${shortLabel(d)}の星座`)}</div></div>
      <div class="faint" style="text-align:center;font-size:12px;margin-top:8px">星 ${starsForDay(d).length} 個${isNebula(d) ? ' · 星雲の日' : ''}</div>`;
    foot = `<span class="spacer"></span><button class="btn primary" data-act="nightFinish">おやすみ</button><span class="spacer"></span>`;
  } else if (key === 'plan') {
    const tm = addDays(d, 1); const st = S.events[tm] || {};
    const used = new Set(n.plan.map(p => p.taskId).filter(Boolean));
    const cands = [...carryTasks(tm), ...openTasks().filter(t => !(t.plannedDate && t.plannedDate < tm))].filter((t, i, a) => a.indexOf(t) === i && !used.has(t.id)).sort(byDeadline);
    const evs = (st.list || []).filter(e => !e.allDay);
    const plan = [...n.plan].sort((a, b) => slotDate(tm, a.start) - slotDate(tm, b.start));
    body = `<div class="eyebrow">タスクから選ぶ</div><div class="pick-list" style="margin-top:8px">${cands.slice(0, 14).map(t => `<button data-act="planAdd" data-arg="${t.id}">${esc(t.title)}${t.weight ? ` · ${weightLabel(t.weight)}` : ''}${t.deadline ? ` · 締切${shortLabel(t.deadline)}` : ''}</button>`).join('') || '<span class="faint" style="font-size:13px">タスクは空</span>'}</div>
      <div class="row" style="margin-top:8px"><input class="field grow" id="plan-free" data-draft placeholder="タスク外の予定" value="${esc(draft('plan-free'))}" data-enter="planFree"><button class="btn sm" data-act="planFree">追加</button></div>
      <div class="eyebrow" style="margin-top:16px">今日の予定（${plan.length}）</div>
      <div class="card" style="margin-top:8px;padding:4px 12px">${plan.map(p => `<div class="plan-item"><input class="field" type="time" id="pt-${p.id}" value="${p.start}" data-onchg="planTime" data-arg="${p.id}" aria-label="開始時刻"><select class="field" id="pm-${p.id}" data-onchg="planMin" data-arg="${p.id}" aria-label="長さ">${[15, 30, 45, 60, 90, 120, 180, 240].map(m => `<option value="${m}" ${p.minutes === m ? 'selected' : ''}>${m}分</option>`).join('')}</select><span class="nm">${esc(p.title)}</span><button class="btn ghost sm del" data-act="planDel" data-arg="${p.id}" aria-label="外す">${lu('x', 16)}</button></div>`).join('') || '<div class="faint" style="font-size:13px;padding:8px 0">なし</div>'}</div>
      ${evs.length ? `<div class="eyebrow" style="margin-top:12px">入っている予定</div><div style="font-size:13px;color:var(--fg-2);margin-top:4px">${evs.map(e => `<div>${hm(e.start)}〜${hm(e.end)} ${esc(e.title)}</div>`).join('')}</div>` : st.loading ? '<div class="thinking" style="margin-top:8px">予定を読み込み中</div>' : ''}
      ${n.check ? `<div class="${n.check.local ? 'note-local' : 'claude'}" style="margin-top:12px">${esc(n.check.note)}</div>` : ''}${S.busy.check ? '<div class="thinking" style="margin-top:12px">詰め込みチェック中</div>' : ''}${n.check && n.check.local && !n.check.ok ? '' : ''}`;
    foot = `${back}<span class="spacer"></span>${n.plan.length && !n.check ? `<button class="btn" data-act="planCheck" ${S.busy.check ? 'disabled' : ''}>詰め込みチェック</button>` : ''}<button class="btn primary" data-act="nightNext">次へ</button>`;
  } else if (key === 'send') {
    const tm = addDays(d, 1);
    const plan = [...n.plan].sort((a, b) => slotDate(tm, a.start) - slotDate(tm, b.start));
    const mark = s => s === 'ok' ? `<span style="color:var(--good)">${lu('check', 14)}</span>` : s === 'ng' ? '<span style="color:var(--warn)">!</span>' : s === 'run' ? '<span class="faint">…</span>' : '<span class="faint">·</span>';
    body = `<div class="card"><ul class="sendlist">${plan.map(p => `<li><span class="st">${mark(n.sent[p.id])}</span><span class="mono faint">${p.start}</span><span style="min-width:0;overflow-wrap:anywhere">${esc(p.title)}（${p.minutes}分）</span></li>`).join('')}</ul></div>
      ${n.sendErr ? `<div class="err" style="margin-top:8px">${esc(n.sendErr)}</div>` : ''}
      ${!S.mcp ? '<div class="err" style="margin-top:8px">Googleカレンダー未接続（予定はDaylogの中だけに保存）</div>' : ''}`;
    foot = `${back}<span class="spacer"></span>${n.sentDone ? '<button class="btn primary" data-act="nightNext">終わる</button>' : `<button class="btn ghost" data-act="nightSkipSend">送らずに終了</button><button class="btn primary" data-act="nightSend" ${n.sending || !S.mcp ? 'disabled' : ''}>${n.sending ? '送信中…' : 'カレンダーに送る'}</button>`}`;
  }
  return `<div class="sheet">${head}<div>${body}</div><div class="row" style="margin-top:16px">${foot}</div></div>`;
}
// シート
A.showGoals = () => { S.sheet = { kind: 'first' }; render(); };
A.closeSheet = () => { S.sheet = null; render(); };
// VALO の条件：今日の必須タスクに入れる／外す（sheet からもタスクの画面からも）
A.valoOpen = () => { S.sheet = { kind: 'valo' }; render(); };
A.valoToggle = id => {
  if (!id) return; const d = today(); const g = valoGate(d);
  const ids = g.ids.includes(id) ? g.ids.filter(x => x !== id) : [...g.ids, id].slice(0, 20);
  haptic(); patchDay(d, { valoGate: { ids, at: Date.now() } }); // PC へは、サーバーの pc_config が判定して渡す
};
A.sheetGoGoals = () => { S.sheet = null; A.go('tasks'); };
A.okaeriSave = () => { const text = (S.drafts['okaeri-text'] || '').trim(); if (text) { const d = today(); const day = getDay(d); patchDay(d, { entries: [...(day.entries || []), { id: uid(), t: Date.now(), text }] }); } S.drafts['okaeri-text'] = ''; S.sheet = null; render(); };

// 夜モード
A.openNight = () => {
  const d = today();
  if (yesterdayUnclosed()) { S.sheet = { kind: 'which' }; render(); return; }
  startNight(d);
};
A.nightFor = d => { S.sheet = null; startNight(d); };
function startNight(d) {
  const day = getDay(d); const c = day.close || {};
  S.night = { date: d, step: 0, mood: c.mood || moodAvg(d, 'mood') || 0, body: c.body || moodAvg(d, 'body') || 0, text: c.text || '', plan: [], sent: {}, meds: !!day.meds, comment: c.comment || '', name: c.name || '' };
  S.drafts['night-text'] = c.text || '';
  render();
}
A.nightClose = () => { if (S.night && S.night.morning) { S.night = null; render(); return; } saveNightPartial(); S.night = null; render(); };
A.nightBack = () => { const n = S.night; n.step = Math.max(0, n.step - 1); render(); };
A.nightScore = arg => { haptic(); const [k, v] = arg.split(':'); S.night[k] = S.night[k] === Number(v) ? 0 : Number(v); render(); };
function saveNightPartial() {
  const n = S.night; if (!n) return; const day = getDay(n.date);
  const text = (S.drafts['night-text'] != null ? S.drafts['night-text'] : n.text || '').trim(); n.text = text;
  const close = clean({ ...(day.close || {}), mood: n.mood || moodAvg(n.date, 'mood') || undefined, body: n.body || moodAvg(n.date, 'body') || undefined, text: text || undefined });
  return patchDay(n.date, { close, meds: !!n.meds });
}
function moodAvg(d, k) { const v = (getDay(d).entries || []).map(e => e[k]).filter(Boolean); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; }
A.nightNext = () => {
  const n = S.night; const key = nightKey(n);
  if (n.morning) {
    if (key === 'plan' && n.plan.length && !n.check && !S.busy.check) {
      if (claudeReady()) { A.planCheck(true); return; }
      n.check = localPlanCheck(n); if (!n.check.ok) { render(); return; }
    }
    if (key === 'send') { finishMorning(); return; }
    n.step++; render(); return;
  }
  if (key === 'close') saveNightPartial();
  n.step++;
  render();
};
A.planAdd = id => {
  const t = S.tasks[id]; if (!t) return; const n = S.night;
  n.plan.push({ id: uid(), taskId: id, title: t.title, start: nextSlot(), minutes: (WEIGHTS[t.weight] && WEIGHTS[t.weight].min) || t.minutes || 60 }); n.check = null; render();
};
A.planFree = () => { const title = (S.drafts['plan-free'] || '').trim(); if (!title) return; S.drafts['plan-free'] = ''; S.night.plan.push({ id: uid(), title, start: nextSlot(), minutes: 60 }); S.night.check = null; render(); };
A.planDel = id => { S.night.plan = S.night.plan.filter(p => p.id !== id); S.night.check = null; render(); };
A.planTime = (v, el) => { const p = S.night.plan.find(x => x.id === el.dataset.arg); if (p && v) { p.start = v; S.night.check = null; render(); } };
A.planMin = (v, el) => { const p = S.night.plan.find(x => x.id === el.dataset.arg); if (p) { p.minutes = Number(v); S.night.check = null; render(); } };
function nextSlot() {
  const n = S.night; const tm = addDays(n.date, 1);
  let t = n.morning ? Date.now() + 15 * 6e4 : slotDate(tm, n.wake || '10:00').getTime() + 60 * 6e4;
  for (const p of n.plan) { const e = slotDate(tm, p.start).getTime() + p.minutes * 6e4; if (e > t) t = e; }
  const d = new Date(t); const m = Math.ceil(d.getMinutes() / 15) * 15; d.setMinutes(m, 0, 0);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function localPlanCheck(n) {
  const tm = addDays(n.date, 1); const notes = [];
  const items = n.plan.map(p => { const s0 = slotDate(tm, p.start).getTime(); return { t: p.title, s: s0, e: s0 + p.minutes * 6e4, p }; }).sort((a, b) => a.s - b.s);
  const evs = ((S.events[tm] && S.events[tm].list) || []).filter(e => !e.allDay).map(e => ({ t: e.title, s: e.start, e: e.end }));
  const clash = [];
  items.forEach((a, i) => { [...items.slice(i + 1), ...evs].forEach(b => { if (a.s < b.e && b.s < a.e) clash.push(`「${a.t}」と「${b.t}」`); }); });
  if (clash.length) notes.push(`${clash.slice(0, 2).join('、')}の時間が重複`);
  const wake = slotDate(tm, n.wake).getTime(); const early = items.filter(x => x.s < wake);
  if (early.length) notes.push(n.morning ? `「${early[0].t}」がもう過ぎた時刻（${n.wake}より前）` : `「${early[0].t}」が起床予定（${n.wake}）より前になっている。`);
  const total = items.reduce((a, x) => a + (x.e - x.s) / 6e4, 0); const mode = getDay(n.date).mode;
  const limit = mode === 'bad' || mode === 'rest' ? 180 : 360;
  if (total > limit) notes.push(`入れる予定が合わせて${fmtMin(total)}。${mode === 'bad' || mode === 'rest' ? '今日の調子だと' : ''}少し多いかも。`);
  const heavy = n.plan.filter(p => p.taskId && S.tasks[p.taskId] && S.tasks[p.taskId].weight === 'heavy').length;
  if (heavy >= 2) notes.push(`重いタスクが${heavy}つ。1つにすると楽になる。`);
  return { ok: !notes.length, note: notes.length ? notes.join('\n') : 'ちょうどよい量。重複なし', local: true };
}
A.planCheck = async advanceAfter => {
  if (!claudeReady()) { S.night.check = localPlanCheck(S.night); render(); return; }
  const n = S.night; const tm = addDays(n.date, 1); S.busy.check = true; render();
  const plan = [...n.plan].sort((a, b) => slotDate(tm, a.start) - slotDate(tm, b.start)).map(p => `${p.start} ${p.minutes}分 ${p.title}`).join('\n');
  const evs = ((S.events[tm] && S.events[tm].list) || []).filter(e => !e.allDay).map(e => `${hm(e.start)}〜${hm(e.end)} ${e.title}`).join('\n') || 'なし';
  try {
    const r = await askJSON(`明日の予定が詰め込みすぎか見て。今日の体調モード: ${getDay(n.date).mode ? MODES[getDay(n.date).mode].label : '未設定'}。明日起きる予定: ${n.wake}。\n入れる予定:\n${plan}\nもともと入っている予定:\n${evs}\nJSONだけで返して: {"ok":true か false,"note":"1〜2文、70字以内。詰め込みすぎなら何を外すか具体的に。ちょうどいいならそう言う"}`, 'quick', false);
    n.check = { ok: !!(r && r.ok), note: String((r && r.note) || 'ちょうどよい量').slice(0, 140) };
  } catch (e) { const m = claudeErr(e); n.check = localPlanCheck(n); if (m) toast(m); }
  finally { S.busy.check = false; render(); }
};
A.nightSend = async () => {
  const n = S.night; if (n.sending) return; const tm = addDays(n.date, 1);
  n.sending = true; n.sendErr = null; render();
  const day = getDay(n.date); const planSaved = [...(day.plan || []).filter(p => p.eventId)];
  let failed = 0;
  for (const p of n.plan) {
    if (n.sent[p.id] === 'ok') continue;
    n.sent[p.id] = 'run'; render();
    const start = slotDate(tm, p.start); const end = new Date(start.getTime() + p.minutes * 6e4);
    try { const id = await createEvent({ summary: p.title, start, end, reminder: 15 }); n.sent[p.id] = 'ok'; planSaved.push({ ...p, eventId: id || 'unknown', date: tm }); if (p.taskId && S.tasks[p.taskId]) patchTask(p.taskId, { plannedDate: tm }); }
    catch (e) { n.sent[p.id] = 'ng'; failed++; n.sendErr = calErr(e); }
  }
  await patchDay(n.date, { plan: planSaved });
  n.sending = false; n.sentDone = failed === 0; if (failed) n.sendErr = (n.sendErr || '') + ' 失敗したものだけもう一度送れる。';
  render(); loadEvents(tm, true);
};
A.nightSkipSend = () => {
  const n = S.night; const tm = addDays(n.date, 1);
  n.plan.forEach(p => { if (p.taskId && S.tasks[p.taskId]) patchTask(p.taskId, { plannedDate: tm }); });
  patchDay(n.date, { plan: [...(getDay(n.date).plan || []).filter(p => p.eventId), ...n.plan.map(p => ({ ...p, date: tm }))] });
  finishMorning();
};
A.nightMeds = () => { S.night.meds = !S.night.meds; render(); };
A.nightFinish = async () => {
  const n = S.night; const d = n.date; const now = Date.now();
  if (!n.name) n.name = fantasyName(d);
  const close = { ...(getDay(d).close || {}), done: true, at: now, comment: n.comment || undefined, name: n.name || undefined };
  await patchDay(d, { close: clean(close), sleepAt: now, meds: !!n.meds });
  S.night = null; render(); toast('おやすみ。今日の星座が完成');
  recordBedActual(d, now);
};
// Muse で締めた日（close.by === 'muse'）は、カレンダーの「🌙 寝る時刻」を「🌙 就寝」へ動かす処理を、次に Daylog を開いたときに追いつかせる
const museBedDone = new Set();
function syncMuseBed() {
  if (!S.mcp || !canWrite()) return;
  for (const d of [today(), addDays(today(), -1)]) {
    const day = getDay(d); const bt = day.bedtime || {};
    if (day.close && day.close.done && day.close.by === 'muse' && bt.actual && !bt.recorded && !museBedDone.has(d)) { museBedDone.add(d); recordBedActual(d, bt.actual); }
  }
}
// 夜モードを終えた時刻を「実際に寝た時刻」として記録する。
// .｡oOの「🌙 寝る時刻」はその時刻へ動かして「🌙 就寝」にする（予定がなければ記録として1つ作る）
const BED_DONE_TITLE = '🌙 就寝';
async function recordBedActual(d, at) {
  const bt = getDay(d).bedtime || {};
  await patchDay(d, { bedtime: { ...bt, actual: at } });
  pushPCConfig();
  if (!S.mcp || !canWrite()) return;
  const start = new Date(at), end = new Date(at + 15 * 6e4);
  const desc = `Daylogの就寝記録（夜モードを終えた時刻）${bt.time ? `。決めた寝る時刻は${bt.time}` : ''}`;
  try {
    let id = bt.eventId && bt.eventId !== 'unknown' ? bt.eventId : null;
    if (!id) { const found = await findBedEvents(d); id = found && found[0] || null; }
    if (id) { try { await updateEvent(id, { summary: BED_DONE_TITLE, startTime: isoLocal(start), endTime: isoLocal(end), description: desc, overrideReminders: [], useDefaultReminders: false }); } catch (_) { id = null; } }
    if (!id) id = await createEvent({ summary: BED_DONE_TITLE, start, end, reminder: null, description: desc });
    await patchDay(d, { bedtime: { ...getDay(d).bedtime, actual: at, eventId: id || 'unknown', eventTime: hm(at), recorded: true } });
  } catch (e) { toast('就寝をDaylogに記録' + calWriteErr(e)); }
  loadEvents(d, true);
}
