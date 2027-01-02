// Daylog 本体の部品：タスク：タスクの画面、目標、タイマー、タスクの並べかえ
// ・読み込む順は app/parts.json。全部を1つにつないで、1つの関数の中で動かす（boot.js／tools/build_claude.py）

/* ── タスク ── */
const WEIGHTS = { light: { label: '軽い', n: 1, min: 30 }, mid: { label: 'ふつう', n: 2, min: 60 }, heavy: { label: '重い', n: 3, min: 120 } };
const weightLabel = w => (WEIGHTS[w] ? WEIGHTS[w].label : '');
const weightMark = w => WEIGHTS[w] ? `<span class="wmark" title="重さ：${WEIGHTS[w].label}" aria-label="重さ：${WEIGHTS[w].label}">${[1, 2, 3].map(i => `<i class="${i <= WEIGHTS[w].n ? 'on' : ''}"></i>`).join('')}</span>` : '';
const weightSeg = (cur, act, arg) => `<span class="wseg" role="group" aria-label="重さ">${Object.entries(WEIGHTS).map(([k, w]) => `<button data-act="${act}" data-arg="${arg ? arg + ':' : ''}${k}" aria-pressed="${cur === k}">${weightMark(k)}${w.label}</button>`).join('')}</span>`;
// 締切が近い／前の日にやる予定だったもの を、欄を分けずにアイコンと色で示す
function taskFlags(t) {
  const d = today(); const f = { cls: '', icons: '' };
  if (t.status !== 'open') return f;
  if (t.deadline) {
    const left = diffDays(d, t.deadline);
    if (left < 0) { f.cls += ' late'; f.icons += `<span class="flag late" title="締切を過ぎている">${lu('hourglass', 12)}${-left}日過ぎ</span>`; }
    else if (left <= 2) { f.cls += ' soon'; f.icons += `<span class="flag soon" title="締切が近い">${lu('hourglass', 12)}${left === 0 ? '今日まで' : left === 1 ? '明日まで' : 'あさってまで'}</span>`; }
  }
  if (t.plannedDate && t.plannedDate < d) { f.cls += ' past'; f.icons += `<span class="flag past" title="${shortLabel(t.plannedDate)}にやる予定だった">${lu('undo-2', 12)}${shortLabel(t.plannedDate)}</span>`; }
  return f;
}
const byDeadline = (a, b) => (a.deadline || '9999') < (b.deadline || '9999') ? -1 : (a.deadline || '9999') > (b.deadline || '9999') ? 1 : (a.createdAt || 0) - (b.createdAt || 0);
function deadlinePill(t) {
  if (!t.deadline) return '';
  const left = diffDays(today(), t.deadline);
  if (t.status === 'open' && left <= 2) return ''; // 近いものは ⏳ の印で出す
  const txt = left < 0 ? `${shortLabel(t.deadline)}（${-left}日過ぎ）` : left === 0 ? '今日' : shortLabel(t.deadline);
  return `<span class="pill ${left <= 1 ? 'warn' : ''}" title="締切 ${shortLabel(t.deadline)}（あと${left}日）">${lu('clock', 12)}${txt}</span>`;
}
function taskHTML(t) {
  const steps = t.steps || []; const done = steps.filter(s => s.done).length;
  const goal = t.goalId && S.goals[t.goalId];
  const open = S.openTask === t.id;
  const fl = taskFlags(t);
  return `<li class="task ${t.status === 'done' ? 'done' : ''}${fl.cls}${fxc('new' + t.id, 'new')}${fxc('drop' + t.id, 'dropped')}"${t.status === 'open' ? ` data-sort="${t.id}"` : ''}>
    <div class="head"><button class="check ${t.status === 'done' ? 'on' + fxc('task' + t.id) : ''}" data-act="${t.status === 'done' ? 'taskUndo' : 'taskDone'}" data-arg="${t.id}" aria-label="完了にする">${t.status === 'done' ? CHECK : ''}</button>
      <div class="title" data-act="taskOpen" data-arg="${t.id}" style="cursor:pointer">${esc(t.title)}
        <div class="chips">${valoReq(t.id) ? `<span class="pill vg-tag" title="VALOの条件">${ICON.pad}VALO</span>` : ''}${fl.icons}${weightMark(t.weight)}${deadlinePill(t)}${goal ? `<span class="pill gold">${lu('sparkle', 12)}${esc(goal.title)}</span>` : ''}${t.plannedDate && t.status === 'open' && !(t.plannedDate < today()) ? `<span class="pill" title="${shortLabel(t.plannedDate)}にやる予定">▸ ${shortLabel(t.plannedDate)}</span>` : ''}${steps.length ? `<span class="pill">${done}/${steps.length}</span>` : ''}</div>
      </div>
      ${t.status === 'open' ? `<span class="grip" aria-hidden="true" title="ドラッグで並べかえ"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>` : ''}<button class="iconbtn chev ${open ? 'open' : ''}" data-act="taskOpen" data-arg="${t.id}" aria-expanded="${open}" aria-label="${open ? '閉じる' : '開く'}">${ICON.chev}</button></div>
    ${steps.length ? `<div class="bar" aria-hidden="true"><i style="width:${Math.round(done / steps.length * 100)}%"></i></div>` : ''}
    ${open ? `<ul class="steps${fxc('open' + t.id, 'fx')}">${steps.map(s => `<li class="${s.done ? 'done' : ''}"><button class="check ${s.done ? 'on' + fxc('step' + s.id) : ''}" style="width:18px;height:18px" data-act="stepToggle" data-arg="${t.id}:${s.id}" aria-label="ステップを完了">${s.done ? CHECK : ''}</button><span>${esc(s.title)}</span><span class="spacer"></span><button class="btn ghost sm" data-act="stepDel" data-arg="${t.id}:${s.id}" aria-label="ステップを消す">${lu('x', 14)}</button></li>`).join('')}
      <li><input class="field grow" id="step-${t.id}" data-draft placeholder="ステップを追加" value="${esc(draft('step-' + t.id))}" data-enter="stepAdd" data-arg="${t.id}"><button class="btn sm" data-act="stepAdd" data-arg="${t.id}">追加</button></li></ul>
      <div class="row" style="margin-top:8px;padding-left:32px">
        ${weightSeg(t.weight, 'taskWeight', t.id)}
        <input class="field" type="date" id="tdl-${t.id}" value="${t.deadline || ''}" data-onchg="taskDeadline" data-arg="${t.id}" aria-label="締切">
        <select class="field" id="tgoal-${t.id}" data-onchg="taskGoal" data-arg="${t.id}" aria-label="目標">${goalOpts(t.goalId)}</select>
        <span class="spacer"></span>
        ${t.status !== 'held' ? `<button class="btn sm vg-btn" data-act="valoToggle" data-arg="${t.id}" aria-pressed="${valoReq(t.id)}">${ICON.pad}VALOの条件</button>` : ''}
        ${t.status === 'held' ? `<button class="btn sm" data-act="taskRestore" data-arg="${t.id}">保留箱から復帰</button>` : t.status === 'open' ? `<button class="btn ghost sm" data-act="taskHold" data-arg="${t.id}">保留箱へ</button>` : ''}
        <button class="btn ghost sm" data-act="taskDelete" data-arg="${t.id}">消す</button>
      </div>` : ''}
  </li>`;
}
function goalOpts(cur) {
  const d = today(); const gs = [...activeGoals('month', monthKey(d)), ...activeGoals('week', weekStart(d))];
  if (cur && S.goals[cur] && !gs.find(g => g.id === cur)) gs.push(S.goals[cur]);
  return `<option value="">目標なし</option>` + gs.map(g => `<option value="${g.id}" ${g.id === cur ? 'selected' : ''}>${g.scope === 'month' ? '月' : '週'}：${esc(g.title)}</option>`).join('');
}
function tasksView() {
  const d = today();
  const f = S.taskFilter && S.goals[S.taskFilter] ? S.taskFilter : null;
  const byF = t => !f || t.goalId === f;
  const all = Object.values(S.tasks).filter(byF);
  const mode = getDay(d).mode; const easy = mode === 'bad' || mode === 'rest';
  const wv = t => (WEIGHTS[t.weight] ? WEIGHTS[t.weight].n : 2);
  const urgent = t => t.deadline && diffDays(d, t.deadline) <= 0;
  // 自分で並べかえたあとは、その順（order）。並べかえる前は締切順（不調・休養の日は軽い順）
  const manual = all.some(t => t.status === 'open' && t.order != null);
  const autoSort = (a, b) => easy ? (urgent(b) - urgent(a)) || (wv(a) - wv(b)) || byDeadline(a, b) : byDeadline(a, b);
  const open = all.filter(t => t.status === 'open').sort(manual ? (a, b) => (a.order ?? -Infinity) - (b.order ?? -Infinity) || (b.createdAt || 0) - (a.createdAt || 0) : autoSort);
  const held = all.filter(t => t.status === 'held').sort(byDeadline);
  const done = all.filter(t => t.status === 'done').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 20);
  let h = headerHTML('タスク', `<span>やること ${num('todo', open.length)} 件</span>${held.length ? `<span>保留箱 ${held.length} 件</span>` : ''}`);
  const dense = !!S.settings.taskDense;
  const densBtn = `<button class="iconbtn t-dense" data-act="toggleSetting" data-arg="taskDense" aria-pressed="${dense}" aria-label="${dense ? '行の間隔：詰める' : '行の間隔：ふつう'}" title="${dense ? '行の間隔：詰める' : '行の間隔：ふつう'}">${lu(dense ? 'list' : 'rows-3', 16)}</button>`;
  h += `<h2 class="sec"><span>タスク</span><span class="r row" style="gap:8px">${manual ? `<button class="link" data-act="taskAutoOrder">締切順</button>` : easy ? `<span class="faint">${MODES[mode].label}の日は軽い順</span>` : ''}${densBtn}</span></h2>`;
  if (f) h += `<div class="filterbar"><span>△ ${esc(S.goals[f].title)} のタスクだけ表示中</span><button class="link" data-act="taskFilter" data-arg="">すべて表示</button></div>`;
  // 書き込むまでは1行だけ。書き始める（または欄に触れる）と、重さ・締切・目標が出る
  const tOpen = S.taskAddOpen || !!String(draft('task-title')).trim() || !!draft('task-w') || !!draft('task-dl') || !!draft('task-goal');
  h += `<div class="taskadd ${tOpen ? 'open' : ''}"><div class="line"><span class="plus" aria-hidden="true">${lu('plus', 16)}</span><input class="field grow" id="task-title" data-draft placeholder="タスクを追加" value="${esc(draft('task-title'))}" data-enter="taskAdd" aria-label="タスク名"><button class="btn primary sm add" data-act="taskAdd">追加</button></div>
    <div class="more">${weightSeg(draft('task-w'), 'newWeight')}<input class="field" type="date" id="task-dl" data-draft value="${esc(draft('task-dl'))}" aria-label="締切" title="締切"><select class="field" id="task-goal" data-draft aria-label="目標">${goalOpts(draft('task-goal'))}</select></div>
  </div>`;
  const ul = `<ul class="tasks${dense ? ' dense' : ''}"`;
  h += open.length ? `${ul}>${open.map(taskHTML).join('')}</ul>` : `<div class="empty">${f ? 'この目標のタスクなし' : 'やることなし'}</div>`;
  h += `<details class="fold" ${S.foldHeld ? 'open' : ''} data-fold="foldHeld"><summary>保留箱（${held.length}）</summary>${held.length ? `${ul} style="margin-top:8px">${held.map(taskHTML).join('')}</ul>` : '<div class="faint" style="margin-top:8px;font-size:13px">保留箱は空</div>'}</details>`;
  h += goalsSection();
  h += `<details class="fold" ${S.foldDone ? 'open' : ''} data-fold="foldDone"><summary>終わったタスク（最近${done.length}件）</summary>${done.length ? `${ul} style="margin-top:8px">${done.map(taskHTML).join('')}</ul>` : ''}</details>`;
  return h;
}

/* ── 目標（タスクの画面の上に出す） ── */
function goalsSection() {
  const d = today(); const mk = monthKey(d), wk = weekStart(d);
  const month = activeGoals('month', mk), week = activeGoals('week', wk);
  const day = getDay(d);
  const prDays = id => Object.keys(S.days).filter(x => x.startsWith(mk) && promiseLv(S.days[x], id)).length;
  const block = (label, list, scope, canAdd, ph, extra = '') => {
    const open = S.goalAddOpen === scope;
    const plus = canAdd ? `<button class="gplus" data-act="goalAddOpen" data-arg="${scope}" aria-expanded="${open}" aria-label="${ph}">${open ? lu('x', 16) : lu('plus', 16)}</button>` : '';
    const input = canAdd && open ? `<div class="row gadd"><input class="field grow" id="goal-${scope}" data-draft placeholder="${ph}" value="${esc(draft('goal-' + scope))}" data-enter="goalAdd" data-arg="${scope}" aria-label="${ph}"><button class="btn ghost sm" data-act="goalAdd" data-arg="${scope}">置く</button></div>` : '';
    return `<div class="gblock"><div class="gk"><span>${label}</span><span class="row" style="gap:8px">${extra}${plus}</span></div>${list.map(goalRow).join('') || (open ? '' : '<div class="faint gempty">なし</div>')}${input}</div>`;
  };
  // 自分との約束（編集のとき）：名前・半分地点を直す・消す・足す（3つまで）と、まだの約束のお知らせ
  const prEditor = p => `<div class="habit-ed" role="group" aria-label="${p ? '約束を直す' : '約束を足す'}">
      <label class="hb-l">名前<input class="field" id="pr-title" maxlength="20" placeholder="例：外に出る" value="${esc(p ? p.title : '')}" data-enter="promiseSave" data-arg="${p ? esc(p.id) : ''}"></label>
      <label class="hb-l">半分<input class="field" id="pr-min" maxlength="20" placeholder="最低ライン（例：すこし）" value="${esc(p ? p.min : '')}" data-enter="promiseSave" data-arg="${p ? esc(p.id) : ''}"></label>
      <div class="row hb-btns">${p ? `<button class="link danger" data-act="promiseDel" data-arg="${esc(p.id)}">この約束を消す</button>` : ''}<span class="spacer"></span><button class="btn ghost sm" data-act="promiseEdit" data-arg="">やめる</button><button class="btn primary sm" data-act="promiseSave" data-arg="${p ? esc(p.id) : ''}">${p ? '保存' : '足す'}</button></div></div>`;
  const pl = promiseList();
  let promise = pl.map((p, i) => {
    if (S.promiseEdit === p.id) return prEditor(p);
    const lv = promiseLv(day, p.id);
    return `<div class="goal habit yk-row ${lv || ''}"><button class="check gold yk-ck ${lv ? 'on' : ''}" data-act="promiseTap" data-arg="${esc(p.id)}" aria-pressed="${!!lv}" aria-label="${esc(p.title)}：${promiseLvText(lv)}（タップで変える）">${promiseDot(lv)}</button><div class="title">${PROMISE_NUM[i]} ${esc(p.title)}<span class="faint">（${esc(p.min)}）</span><span class="hb-n">今月 ${prDays(p.id)} 日</span></div><button class="link hb-edit" data-act="promiseEdit" data-arg="${esc(p.id)}" aria-label="${esc(p.title)}を直す">直す</button></div>`;
  }).join('') || (S.promiseEdit === 'new' ? '' : '<div class="faint gempty">なし</div>');
  if (S.promiseEdit === 'new') promise += prEditor(null);
  const pon = S.settings.promiseNotify !== false;
  const notify = `<div class="row yk-notify"><span>未達成の約束の通知</span><span class="spacer"></span><input class="field" type="time" id="pr-at" value="${esc(S.settings.promiseAt || '18:00')}" data-onchg="promiseAtSet" aria-label="知らせる時刻" ${pon ? '' : 'disabled'}><button class="btn ghost sm" data-act="promiseNotify" aria-pressed="${pon}">${pon ? 'オン' : 'オフ'}</button></div>`;
  const past = Object.values(S.goals).filter(g => !(g.scope === 'month' && g.period === mk) && !(g.scope === 'week' && g.period === wk)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 30);
  if (!S.goalEdit) {
    // ふだんは眺めるだけのコンパクト表示。操作は「編集」ひとつ
    const line = list => list.length ? list.map(g => `<span class="gc-g ${g.status === 'done' ? 'done' : ''}"><i aria-hidden="true">${lu('sparkle', 12, { fill: g.status === 'done' })}</i>${esc(g.title)}</span>`).join('') : '<span class="faint">なし</span>';
    const prs = !pl.length ? '<span class="faint">なし</span>' : pl.map(p => { const lv = promiseLv(day, p.id); return `<span class="gc-g ${lv ? 'done' : ''}">${promiseDot(lv)}${esc(promiseName(p, lv))}</span>`; }).join('');
    return `<section class="card goals compact" aria-label="目標"><div class="gc-head"><span class="goals-title">目標</span><button class="gedit" data-act="goalEdit">編集</button></div>
      <div class="gc-row"><span class="gc-k">${Number(mk.slice(5))}月</span><div class="gc-v">${line(month)}</div></div>
      <div class="gc-row"><span class="gc-k">今週</span><div class="gc-v">${line(week)}</div></div>
      <div class="gc-row"><span class="gc-k">約束</span><div class="gc-v">${prs}</div></div></section>`;
  }
  return `<section class="card goals" aria-label="目標"><div class="gc-head"><span class="goals-title">目標</span><button class="gedit on" data-act="goalEdit">閉じる</button></div>
    ${block(`${Number(mk.slice(5))}月の目標`, month, 'month', month.length < 3, '今月、大事にしたいこと（3つまで）', month.length ? `${month.length}/3` : '')}
    ${block('今週の目標', week, 'week', true, '今週、大事にしたいこと')}
    <div class="gblock"><div class="gk"><span>自分との約束</span><span class="row" style="gap:8px">${pl.length ? `<span class="faint">${pl.length}/${PROMISE_MAX}</span>` : ''}${pl.length < PROMISE_MAX && !S.promiseEdit ? '<button class="gplus" data-act="promiseEdit" data-arg="new" aria-label="約束を足す">＋</button>' : ''}</span></div>${promise}${notify}</div>
    ${past.length ? `<details class="fold"><summary>前の目標（${past.length}）</summary>${past.map(g => `<div class="goal ${g.status === 'done' ? 'done' : ''}"><span class="pill">${g.scope === 'month' ? g.period.replace('-', '年') + '月' : shortLabel(g.period) + '〜の週'}</span><div class="title">${esc(g.title)}</div>${g.status === 'done' ? '<span class="pill gold">達成</span>' : ''}</div>`).join('')}</details>` : ''}
  </section>`;
}
function goalRow(g) {
  const linked = Object.values(S.tasks).filter(t => t.goalId === g.id);
  const dn = linked.filter(t => t.status === 'done').length;
  const on = S.taskFilter === g.id; const done = g.status === 'done'; const menu = S.goalMenu === g.id;
  const tl = linked.length ? `<button class="link gtask" data-act="taskFilter" data-arg="${g.id}" aria-pressed="${on}">関わるタスク ${dn}/${linked.length}${on ? '（表示中）' : ''}</button>` : '';
  return `<div class="goal concept ${done ? 'done' : ''}"><span class="gmark" aria-hidden="true">${lu('sparkle', 14, { fill: done })}</span>
    <div class="title">${esc(g.title)}${tl ? `<div>${tl}</div>` : ''}</div>
    <button class="gmore" data-act="goalMenu" data-arg="${g.id}" aria-expanded="${menu}" aria-label="この目標のメニュー">${lu('ellipsis', 16)}</button></div>
    ${menu ? `<div class="gmenu"><button class="link" data-act="goalToggle" data-arg="${g.id}">${done ? '達成の取り消し' : '達成にする'}</button>${linked.length ? '' : `<button class="link" data-act="taskFilter" data-arg="${g.id}">タスクと連携</button>`}<button class="link danger" data-act="goalDelete" data-arg="${g.id}">消す</button></div>` : ''}`;
}
/* ── タイマー（ポモドーロ。タスクの画面の右上から開く。全画面。端末ごとに覚え、閉じても・開き直しても進み続ける）
   ・作業 → 休憩 → 作業 …。4回目の作業のあとは長い休憩（15分）
   ・次は勝手に始めない。終わったら次を出して、押したら始まる
   ・作業が終わったら（途中でやめても1分以上なら）、やった分を今日の流れに残す。休憩は残さない ── */
const TM_KEY = 'daylog-timer';
const TM_PRESETS = { std: { name: '標準', work: 25, brk: 5 }, deep: { name: '集中', work: 50, brk: 10 }, lite: { name: '軽め', work: 15, brk: 3 } };
const TM_LONG = 15 * 60, TM_EVERY = 4;
const TM = Object.assign({ state: 'idle', phase: 'work', preset: 'std', work: 1500, dur: 1500, cycle: 0, purpose: '', endAt: 0, left: 0, spent: 0, early: false, sound: true, pid: '', logged: false, pend: null }, (() => { try { return JSON.parse(localStorage.getItem(TM_KEY)) || {}; } catch (_) { return {}; } })());
if (!TM_PRESETS[TM.preset]) TM.preset = 'std';
if (!['work', 'short', 'long'].includes(TM.phase)) TM.phase = 'work';
if (!(TM.work >= 300)) TM.work = TM_PRESETS[TM.preset].work * 60;
if (!TM.pid) TM.pid = uid();
if (TM.state === 'idle') TM.dur = TM.work;
// 閉じていても終わりを知らせるため、動いているタイマーの終わりの時刻を timer/<この端末> に置く（サーバーの daylog-push が通知を送る）
const TM_DEV = (() => { try { let v = localStorage.getItem('daylog-dev'); if (!v) { v = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('daylog-dev', v); } return v; } catch (_) { return 'd0'; } })();
const tmShort = () => TM_PRESETS[TM.preset].brk * 60;
const tmNextBrk = () => ((TM.cycle + (TM.phase === 'work' && TM.state !== 'done' ? 1 : 0)) % TM_EVERY === 0 ? TM_LONG : tmShort()); // この作業（または終わった作業）のあとの休憩
const tmIsBrk = () => TM.phase !== 'work';
let tmSynced = '';
function tmSync() {
  if (!S.db || !S.ready) return;
  tmFlush();
  const run = TM.state === 'run';
  const doc = { state: TM.state, phase: TM.phase, endAt: run ? Math.round(TM.endAt) : 0, purpose: String(TM.purpose || '').slice(0, 80), dur: TM.dur, next: tmIsBrk() ? TM.work : tmNextBrk(), sound: TM.sound !== false };
  const key = JSON.stringify(doc); if (key === tmSynced) return; tmSynced = key;
  putDoc('timer/' + TM_DEV, { ...doc, at: Date.now() });
}
const tmSave = () => { try { localStorage.setItem(TM_KEY, JSON.stringify(TM)); } catch (_) {} tmSync(); };
const tmLeft = () => (TM.state === 'run' ? Math.max(0, (TM.endAt - Date.now()) / 1000) : TM.state === 'pause' ? TM.left : TM.state === 'done' ? 0 : TM.dur);
const tmFmt = sec => { const t = Math.ceil(sec - 0.001), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), ss = t % 60; return h ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`; };
const tmMin = sec => (sec < 60 ? `${Math.max(1, Math.round(sec))}秒` : sec >= 3600 && sec % 3600 === 0 ? `${sec / 3600}時間` : sec >= 3600 ? `${Math.floor(sec / 3600)}時間${Math.round(sec % 3600 / 60)}分` : `${Math.round(sec / 60)}分`);
// 作業の記録：id は作業ごとに決まっているので、タブを2つ開いていても二重にならない（entries は id で足し合わせる）
function tmRecord(sec, early, t) {
  if (TM.phase !== 'work' || TM.logged || sec < 60) return;
  TM.logged = true;
  TM.pend = { id: 'tm' + TM.pid, t: Math.round(t), text: `⏱ ${TM.purpose}（${tmMin(sec)}${early ? ` / 予定${tmMin(TM.dur)}` : ''}）` };
}
function tmFlush() { // 記録の読み込みが終わってから書く（開き直した直後に終わっていた作業も）
  const e = TM.pend; if (!e || !S.ready) return;
  TM.pend = null; try { localStorage.setItem(TM_KEY, JSON.stringify(TM)); } catch (_) {}
  const d = logicalDate(e.t), day = getDay(d);
  if (!(day.entries || []).some(x => x.id === e.id)) patchDay(d, { entries: [...(day.entries || []), e] });
}
const TM_R = 132, TM_C = 2 * Math.PI * TM_R;
const TM_ICON = lu('timer', 16);
// 右上のボタン：タスクの画面ではいつも出す。ほかの画面では、タイマーが動いている間だけ残り時間を小さく出す
function timerChipHTML() {
  const active = TM.state !== 'idle';
  if (S.view !== 'tasks' && !active) return '';
  const label = TM.state === 'done' ? (tmIsBrk() ? '作業へ' : '休憩へ') : active ? `<span class="mono" id="tm-chip-t">${tmFmt(tmLeft())}</span>` : (S.view === 'tasks' ? 'タイマー' : '');
  const aria = TM.state === 'done' ? (tmIsBrk() ? '休憩おわり' : '作業おわり') : '残り ' + tmFmt(tmLeft());
  return `<button class="night-btn tm-btn ${active ? 'on ' + TM.state : ''}${active && tmIsBrk() ? ' brk' : ''}${S.view !== 'tasks' ? ' mini' : ''}" data-act="timerOpen" aria-label="タイマーを開く${active ? '（' + aria + '）' : ''}">${active && tmIsBrk() ? lu('coffee', 16) : TM_ICON}${label}</button>`;
}
// タイマーの画面のアイコン（文字の代わり。押せるものには必ず aria-label と title を付ける）
const TMI = {
  back: lu('chevron-left', 24),
  snd: lu('volume-2', 24, { sw: 1.75 }),
  mute: lu('volume-x', 24, { sw: 1.75 }),
  play: lu('play', 24, { sw: 1 }),
  pause: lu('pause', 24, { sw: 1 }),
  stop: lu('square', 20, { sw: 1 }),
  skip: lu('skip-forward', 22, { sw: 1.75 }),
  coffee: lu('coffee', 18),
  aim: lu('target', 16),
};
const tmBtn = (act, icon, label, cls = '', arg = '', extra = '') => `<button class="tm-ic ${cls}" data-act="${act}"${arg !== '' ? ` data-arg="${arg}"` : ''} aria-label="${label}" title="${label}" ${extra}>${icon}</button>`;
function tmCycleHTML() { // 4つの点：終わった作業の数（4つそろうと長い休憩）
  const n = TM.cycle > 0 && TM.cycle % TM_EVERY === 0 ? TM_EVERY : TM.cycle % TM_EVERY;
  const lb = `作業 ${n}/${TM_EVERY}（${TM_EVERY}回目のあとは${TM_LONG / 60}分休憩）`;
  return `<div class="tm-cyc" data-tip="${lb}" aria-label="${lb}" role="img">${Array.from({ length: TM_EVERY }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
}
function timerHTML() {
  const st = TM.state, left = tmLeft(), brk = tmIsBrk();
  const frac = st === 'idle' || st === 'done' ? 1 : TM.dur ? left / TM.dur : 0;
  const purpose = st === 'idle' ? draft('tm-purpose', '') : TM.purpose;
  const ok = !!String(purpose).trim();
  const name = brk ? (TM.phase === 'long' ? '長い休憩' : '休憩') : '作業';
  let digits = tmFmt(left), stateTx = '', center = '';
  if (st === 'idle') stateTx = `作業 ${tmMin(TM.work)}`;
  else if (st === 'run') stateTx = `${name} · ${hm(TM.endAt)} まで`;
  else if (st === 'pause') stateTx = `${name} · 一時停止中`;
  else if (!brk) { digits = tmFmt(TM.spent); stateTx = TM.early ? `予定 ${tmMin(TM.dur)}` : '作業完了'; if (!TM.early) center = `<span class="tm-ok${fxc('tmdone', 'in')}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M6 12.5l4 4 8-9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`; }
  else { digits = tmFmt(TM.work); stateTx = '次の作業'; center = `<span class="tm-ok brk" aria-hidden="true">${TMI.coffee}</span>`; }
  const ring = `<div class="tm-ring ${st}${brk ? ' brk' : ''}${st === 'done' && TM.early ? ' early' : ''}"><svg viewBox="0 0 300 300" aria-hidden="true"><circle class="tm-track" cx="150" cy="150" r="${TM_R}"/><circle class="tm-arc" id="tm-arc" cx="150" cy="150" r="${TM_R}" stroke-dasharray="${TM_C.toFixed(2)}" stroke-dashoffset="${(TM_C * (1 - frac)).toFixed(2)}" transform="rotate(-90 150 150)"/></svg>
    <div class="tm-center">${center}<div class="tm-digits mono${fxc('tmadd', 'bump')}" id="tm-digits" role="timer" aria-live="off">${digits}</div><div class="tm-state" id="tm-state">${stateTx}</div></div></div>`;
  let top, bottom;
  if (st === 'idle') {
    top = `<input class="field tm-purpose" id="tm-purpose" data-draft maxlength="60" placeholder="この時間の目的" value="${esc(purpose)}" data-enter="timerStart" autocomplete="off" aria-label="この時間の目的（書くと始められる）">`;
    bottom = `<div class="tm-presets" role="group" aria-label="ペースをえらぶ">${Object.entries(TM_PRESETS).map(([k, p]) => `<button data-act="timerPreset" data-arg="${k}" aria-pressed="${TM.preset === k}" data-tip="作業${p.work}分・休憩${p.brk}分">${p.name}<small>${p.work}/${p.brk}</small></button>`).join('')}</div>
      <div class="tm-adj" role="group" aria-label="作業の時間">${tmBtn('timerAdj', '−5', '作業を5分へらす', 'sm', -300, TM.work <= 300 ? 'disabled' : '')}${tmBtn('timerAdj', '＋5', '作業を5分ふやす', 'sm', 300, TM.work >= 3 * 3600 ? 'disabled' : '')}</div>
      <div class="tm-row">${tmBtn('timerStart', TMI.play, '始める', 'big primary', '', `id="tm-start" aria-disabled="${!ok}"`)}</div><div class="tm-need" id="tm-need" ${ok ? 'hidden' : ''}>目的を入力</div>`;
  } else {
    top = `<div class="tm-what"><span class="tm-aim">${TMI.aim}</span>${esc(TM.purpose)}</div>${tmCycleHTML()}`;
    if (st === 'done' && !brk) {
      const b = tmNextBrk();
      bottom = `<button class="btn primary tm-go" data-act="timerBreak">${TMI.coffee}${tmMin(b)}休憩</button>
        <div class="tm-row2"><button class="btn ghost" data-act="timerWork">もう1回作業</button><button class="btn ghost" data-act="timerReset">終了</button></div>${TM.logged ? '<div class="tm-need">今日の流れに記録</div>' : ''}`;
    } else if (st === 'done') {
      bottom = `<button class="btn primary tm-go" data-act="timerWork">${lu('play', 18, { sw: 1 })}作業 ${tmMin(TM.work)}</button>
        <div class="tm-row2"><button class="btn ghost" data-act="timerReset">終了</button></div>`;
    } else if (!brk) bottom = `<div class="tm-row">${tmBtn('timerStop', TMI.stop, 'ここでやめる（やった分を残す）')}${st === 'run' ? tmBtn('timerPause', TMI.pause, '一時停止', 'big primary') : tmBtn('timerPause', TMI.play, '再開', 'big primary')}${tmBtn('timerAdd', '＋5', '5分延長', '', 300)}</div>`;
    else bottom = `<div class="tm-row">${tmBtn('timerSkip', TMI.skip, '休憩を終了')}${st === 'run' ? tmBtn('timerPause', TMI.pause, '一時停止', 'big primary') : tmBtn('timerPause', TMI.play, '再開', 'big primary')}<span class="tm-ic-gap" aria-hidden="true"></span></div>`;
  }
  return `<div class="overlay tm${brk && st !== 'idle' ? ' brk' : ''}" role="dialog" aria-modal="true" aria-label="タイマー"><div class="tm-top">${(EMBED === 'timer' ? '<span class="tm-ic-gap" aria-hidden="true"></span>' : tmBtn('timerClose', TMI.back, '戻る', 'flat'))}${tmBtn('timerSound', TM.sound ? TMI.snd : TMI.mute, `終わりの音：${TM.sound ? 'あり' : 'なし'}（押すと切りかえ）`, 'flat' + (TM.sound ? '' : ' off'), '', `aria-pressed="${TM.sound}"`)}</div>
    <div class="tm-body"><div class="tm-head">${top}</div>${ring}<div class="tm-foot">${bottom}</div></div></div>`;
}
let tmTimer = 0, tmAudio = null, tmLock = null;
function tmPaint() { // 毎秒の更新は、画面を作り直さずに数字と円だけ書きかえる
  const left = tmLeft(), t = tmFmt(left);
  const dg = $('#tm-digits'); if (dg && dg.textContent !== t) dg.textContent = t;
  const arc = $('#tm-arc'); if (arc) arc.setAttribute('stroke-dashoffset', (TM_C * (1 - (TM.dur ? left / TM.dur : 0))).toFixed(2));
  const chip = $('#tm-chip-t'); if (chip && chip.textContent !== t) chip.textContent = t;
}
function tmTick() {
  if (TM.state !== 'run') { clearInterval(tmTimer); tmTimer = 0; return; }
  if (Date.now() >= TM.endAt) { if (tmAdopt()) return; tmFinish(Date.now() - TM.endAt < 60000); return; }
  tmPaint();
}
// ほかのタブ・PC画面のほかのパネルで動かしたタイマーに合わせる（端末の控え daylog-timer を共有している）
function tmAdopt() { // 終わりの直前：ほかのタブがもう終わらせていたら、それに合わせて二重に鳴らさない
  try { const v = JSON.parse(localStorage.getItem(TM_KEY) || 'null'); if (v && (v.state !== 'run' || v.endAt !== TM.endAt)) { Object.assign(TM, v); clearInterval(tmTimer); tmTimer = 0; if (TM.state === 'run') tmRun(); render(); return true; } } catch (_) {}
  return false;
}
window.addEventListener('storage', e => {
  if (e.key !== TM_KEY || !e.newValue) return;
  try { const v = JSON.parse(e.newValue); if (!v) return; Object.assign(TM, v); if (TM.state === 'run') tmRun(); else { clearInterval(tmTimer); tmTimer = 0; } render(); } catch (_) {}
});
function tmRun() { clearInterval(tmTimer); tmTimer = setInterval(tmTick, 250); tmWake(); }
async function tmWake() { // 全画面で動いている間は、画面が勝手に消えないようにする（対応している端末だけ）
  const want = S.timerOpen && TM.state === 'run';
  try { if (want && !tmLock && navigator.wakeLock) { tmLock = await navigator.wakeLock.request('screen'); tmLock.addEventListener('release', () => { tmLock = null; }); } else if (!want && tmLock) { const l = tmLock; tmLock = null; await l.release(); } } catch (_) { tmLock = null; }
}
function tmAudioOn() { try { const AC = window.AudioContext || window.webkitAudioContext; if (AC && !tmAudio) tmAudio = new AC(); if (tmAudio && tmAudio.state === 'suspended') tmAudio.resume(); } catch (_) {} }
function tmChime(brk) { // 終わりの合図：作業のあとは上がる3音、休憩のあとは下がる2音
  if (!TM.sound || !tmAudio) return;
  try {
    const ctx = tmAudio, t0 = ctx.currentTime + 0.05;
    (brk ? [783.99, 587.33] : [659.25, 783.99, 1046.5]).forEach((hz, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * 0.32; o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 1.6); });
  } catch (_) {}
}
// フェーズの終わり（live：いま画面の前で終わった。false：閉じている間に終わっていた）
function tmFinish(live, quiet) {
  const end = Math.min(TM.endAt || Date.now(), Date.now()), brk = tmIsBrk();
  clearInterval(tmTimer); tmTimer = 0; TM.state = 'done'; TM.left = 0; TM.spent = TM.dur; TM.early = false;
  if (!brk) { tmRecord(TM.dur, false, end); TM.cycle++; }
  else if (TM.phase === 'long') TM.cycle = 0;
  tmSave();
  if (live) { fx('tmdone'); tmChime(brk); try { if (navigator.vibrate) navigator.vibrate([200, 120, 200]); } catch (_) {} S.timerOpen = true; }
  if (!quiet) { tmWake(); render(); }
}
function tmGo(phase, dur) { // 次のフェーズを始める（押したときだけ）
  tmAudioOn();
  if (phase === 'work') { TM.pid = uid(); TM.logged = false; }
  Object.assign(TM, { state: 'run', phase, dur, endAt: Date.now() + dur * 1000, left: 0, spent: 0, early: false }); tmSave(); tmRun(); render();
}
A.timerOpen = () => { S.timerOpen = true; render(); tmWake(); if (TM.state === 'idle') setTimeout(() => { const el = $('#tm-purpose'); if (el && !el.value) el.focus(); }, 60); };
A.timerClose = () => { if (EMBED === 'timer') return; S.timerOpen = false; render(); tmWake(); }; // PC画面のタイマーのパネルは閉じない
A.timerPreset = k => { if (TM.state !== 'idle' || !TM_PRESETS[k]) return; TM.preset = k; TM.work = TM.dur = TM_PRESETS[k].work * 60; tmSave(); render(); };
A.timerAdj = v => { if (TM.state !== 'idle') return; TM.work = TM.dur = clamp(TM.work + Number(v), 300, 3 * 3600); fx('tmadd'); tmSave(); render(); };
A.timerStart = () => {
  if (TM.state !== 'idle') return;
  const purpose = String(S.drafts['tm-purpose'] || '').trim();
  if (!purpose) { shake($('#tm-purpose')); const n = $('#tm-need'); if (n) { n.hidden = false; n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash'); } return; }
  TM.purpose = purpose; TM.cycle = 0; delete S.drafts['tm-purpose']; tmGo('work', TM.work);
};
A.timerPause = () => {
  if (TM.state === 'run') { TM.left = tmLeft(); TM.state = 'pause'; clearInterval(tmTimer); tmTimer = 0; }
  else if (TM.state === 'pause') { TM.endAt = Date.now() + TM.left * 1000; TM.state = 'run'; tmRun(); }
  tmSave(); tmWake(); render();
};
// 作業をのばす（今の1回だけ。決めた作業の時間は変えない）
A.timerAdd = v => { if (tmIsBrk()) return; fx('tmadd'); const n = Number(v); if (TM.state === 'run') TM.endAt += n * 1000; else if (TM.state === 'pause') TM.left += n; else return; TM.dur += n; tmSave(); render(); };
// 作業を途中でやめる：やった分を残して、休憩を出す
A.timerStop = () => {
  if (tmIsBrk() || (TM.state !== 'run' && TM.state !== 'pause')) return;
  const left = tmLeft(), spent = Math.max(0, Math.round(TM.dur - left)); clearInterval(tmTimer); tmTimer = 0;
  Object.assign(TM, { state: 'done', left: 0, spent, early: left > 0.5 });
  tmRecord(spent, TM.early, Date.now()); TM.cycle++; tmSave(); tmWake(); render();
};
A.timerSkip = () => { // 休憩を切り上げる
  if (!tmIsBrk() || (TM.state !== 'run' && TM.state !== 'pause')) return;
  clearInterval(tmTimer); tmTimer = 0; if (TM.phase === 'long') TM.cycle = 0;
  Object.assign(TM, { state: 'done', left: 0 }); tmSave(); tmWake(); render();
};
A.timerBreak = () => { if (TM.state !== 'done' || tmIsBrk()) return; tmGo(TM.cycle % TM_EVERY === 0 ? 'long' : 'short', tmNextBrk()); };
A.timerWork = () => { if (TM.state !== 'done') return; if (!tmIsBrk() && TM.cycle % TM_EVERY === 0) TM.cycle = 0; tmGo('work', TM.work); };
A.timerReset = () => { // 終わる
  clearInterval(tmTimer); tmTimer = 0; S.drafts['tm-purpose'] = '';
  Object.assign(TM, { state: 'idle', phase: 'work', cycle: 0, endAt: 0, left: 0, spent: 0, early: false, logged: false, dur: TM.work }); tmSave(); tmWake(); render();
};
A.timerSound = () => { TM.sound = !TM.sound; tmSave(); render(); };
// 開き直したとき：動いていたタイマーを続ける（もう時間が過ぎていたら、そのフェーズを終わりにする。次は始めない）
if (TM.state === 'run') { if (Date.now() >= TM.endAt) tmFinish(false, true); else tmRun(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tmTick(); tmWake(); } });

// タスク
A.taskAdd = () => {
  const title = (S.drafts['task-title'] || '').trim(); if (!title) return;
  const id = uid();
  const t = clean({ id, title, weight: S.drafts['task-w'] || undefined, deadline: S.drafts['task-dl'] || undefined, goalId: S.drafts['task-goal'] || undefined, status: 'open', steps: [], createdAt: Date.now() });
  S.drafts['task-title'] = ''; S.drafts['task-w'] = ''; S.drafts['task-dl'] = ''; S.drafts['task-goal'] = ''; S.taskAddOpen = false; S.tasks[id] = t; fx('new' + id); render(); putDoc('tasks/' + id, t);
};
A.taskAutoOrder = () => { const ids = Object.values(S.tasks).filter(t => t.order != null).map(t => t.id); for (const id of ids) { const t = { ...S.tasks[id] }; delete t.order; S.tasks[id] = t; putDoc('tasks/' + id, t); } render(); toast('締切順に並べ替え'); };
A.taskOpen = id => { S.openTask = S.openTask === id ? null : id; if (S.openTask) fx('open' + id); render(); };
A.taskDone = id => { const t = S.tasks[id]; if (!t) return; fx('task' + id); haptic(12); patchTask(id, { status: 'done', doneAt: Date.now() }); toast('完了。青い星 +1'); };
A.taskUndo = id => patchTask(id, { status: 'open', doneAt: null });
A.taskHold = id => patchTask(id, { status: 'held', heldAt: Date.now() });
A.taskRestore = id => patchTask(id, { status: 'open', plannedDate: null, heldAt: null });
A.taskDelete = (id, el) => { if (leaveThen(el, 'li.task', () => A.taskDelete(id))) return; const t = S.tasks[id]; if (!t) return; delete S.tasks[id]; S.openTask = null; render(); delDoc('tasks/' + id); S.undo = () => { S.tasks[id] = t; render(); putDoc('tasks/' + id, t); }; toast('タスクを削除', true); };
A.taskWeight = arg => { const [id, w] = arg.split(':'); const t = S.tasks[id]; if (!t) return; patchTask(id, { weight: t.weight === w ? null : w }); };
A.newWeight = w => { S.drafts['task-w'] = S.drafts['task-w'] === w ? '' : w; render(); };
A.taskDeadline = (v, el) => patchTask(el.dataset.arg, { deadline: v || null });
A.taskGoal = (v, el) => patchTask(el.dataset.arg, { goalId: v || null });
A.stepAdd = id => { const k = 'step-' + id; const title = (S.drafts[k] || '').trim(); if (!title) return; S.drafts[k] = ''; const t = S.tasks[id]; patchTask(id, { steps: [...(t.steps || []), { id: uid(), title, done: false }] }); };
A.stepToggle = arg => { const [tid, sid] = arg.split(':'); const t = S.tasks[tid]; fx('step' + sid); haptic(); patchTask(tid, { steps: (t.steps || []).map(s => s.id === sid ? { ...s, done: !s.done, doneAt: !s.done ? Date.now() : null } : s) }); };
A.stepDel = arg => { const [tid, sid] = arg.split(':'); const t = S.tasks[tid]; patchTask(tid, { steps: (t.steps || []).filter(s => s.id !== sid) }); };
// 目標
A.taskFilter = id => { S.taskFilter = id && S.taskFilter !== id ? id : null; if (S.taskFilter) S.drafts['task-goal'] = S.taskFilter; render(); };
A.goalAddOpen = scope => { S.goalAddOpen = S.goalAddOpen === scope ? null : scope; render(); if (S.goalAddOpen) setTimeout(() => { const el = document.getElementById('goal-' + scope); if (el) el.focus(); }, 0); };
A.goalEdit = () => { S.goalEdit = !S.goalEdit; S.goalMenu = null; S.goalAddOpen = null; S.promiseEdit = null; render(); };
// 約束を直す・足す・消す（settings.promises。3つまで）
A.promiseEdit = id => { S.promiseEdit = id || null; render(); if (id) setTimeout(() => { const el = $('#pr-title'); if (el) el.focus(); }, 30); };
A.promiseSave = id => {
  const v = k => String(($('#' + k) || {}).value || '').trim();
  const title = v('pr-title'), min = v('pr-min');
  if (!title) { toast('名前が未入力'); return; }
  const list = promiseList().map(p => ({ ...p }));
  if (id) { const p = list.find(x => x.id === id); if (!p) return; Object.assign(p, { title, full: title, min: min || title }); }
  else { if (list.length >= PROMISE_MAX) return; list.push({ id: 'p' + Date.now().toString(36), title, full: title, min: min || title }); }
  S.promiseEdit = null; patchSettings({ promises: list }); toast(id ? '約束を編集' : '約束を追加');
};
A.promiseDel = id => {
  const before = promiseList().map(p => ({ ...p })); const p = before.find(x => x.id === id); if (!p) return;
  S.promiseEdit = null; patchSettings({ promises: before.filter(x => x.id !== id) });
  S.undo = () => patchSettings({ promises: before }); toast(`「${p.title}」を消した（今までの記録は残る）。`, true);
};
A.promiseNotify = () => patchSettings({ promiseNotify: S.settings.promiseNotify === false });
A.promiseAtSet = (v, el) => { const t = String((el && el.value) || v || ''); if (/^\d{2}:\d{2}$/.test(t)) patchSettings({ promiseAt: t }); };
A.goalMenu = id => { S.goalMenu = S.goalMenu === id ? null : id; render(); };
A.goalAdd = scope => {
  const k = scope === 'month' ? 'goal-month' : 'goal-week'; const title = (S.drafts[k] || '').trim(); if (!title) return;
  const d = today(); const period = scope === 'month' ? monthKey(d) : weekStart(d);
  if (scope === 'month' && activeGoals('month', period).length >= 3) { toast('今月の目標は3つまで'); return; }
  const id = uid(); const g = { id, title, scope, period, status: 'active', createdAt: Date.now() }; S.drafts[k] = ''; S.goalAddOpen = null; S.goals[id] = g; render(); putDoc('goals/' + id, g);
};
A.goalToggle = id => { const g = S.goals[id]; if (!g) return; S.goalMenu = null; const done = g.status !== 'done'; patchGoal(id, { status: done ? 'done' : 'active', doneAt: done ? Date.now() : null }); if (done) toast('目標達成。星座が1つ完成'); };
A.goalDelete = id => { const g = S.goals[id]; if (!g) return; S.goalMenu = null; delete S.goals[id]; render(); delDoc('goals/' + id); S.undo = () => { S.goals[id] = g; render(); putDoc('goals/' + id, g); }; toast('目標を削除', true); };
// 並べかえた順を order に書く（前後の間の数を入れる。間がなくなったら全部を振り直す）
function taskReorder(ids, moved) {
  const T = id => S.tasks[id], has = ids.every(i => T(i) && T(i).order != null);
  fx('drop' + moved);
  if (!has) { ids.forEach((i, k) => { if (T(i) && T(i).order !== (k + 1) * 1024) patchTask(i, { order: (k + 1) * 1024 }); }); return; }
  const k = ids.indexOf(moved), a = k > 0 ? T(ids[k - 1]).order : null, b = k < ids.length - 1 ? T(ids[k + 1]).order : null;
  let o = a == null ? b - 1024 : b == null ? a + 1024 : (a + b) / 2;
  if (a != null && b != null && b - a < 1e-6) { ids.forEach((i, j) => patchTask(i, { order: (j + 1) * 1024 })); return; }
  patchTask(moved, { order: o });
}
