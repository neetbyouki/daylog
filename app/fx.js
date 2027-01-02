/* ワクワクの動き（2027-01-02）。CSS の頭は fx-（今日の輪の中は dh-、朝の画面は am-）
   参考にしたもの（どれも React 用なので、考え方だけ借りて素の JS と CSS で書き直した。コードは持ってきていない）
   ・Magic UI：Number Ticker（数字が数え上がる）・Border Beam（縁を光が走る）・Confetti（紙ふぶき）・Ripple（波紋）
   ・React Bits：Shiny Text（文字に光が流れる）・Blur Text（1文字ずつぼかしから出る）・Aurora（ゆっくり動く光の背景）
   ・Aceternity UI：Glare Card（指した所が光る）・Text Flipping Board（変わった桁だけめくれる）
   ・Evil Charts：描きながら出るグラフ（輪と帯が伸びる）
   ・beUI：Like ボタンのはじけ（完了のつぶ）・Dynamic Island（お知らせが黒い島からふくらむ）
   控えめの設定（motionCalm。端末の「視差効果を減らす」も）では、数字や状態を覚えるだけで何も動かさない */
const FXS = { ticks: new Map(), clock: '', hero: false, st: '', valo: null, night: null, mode: undefined, day: '' };

function fxAfter() {
  const calm = motionCalm(); const d = S.ready ? today() : '';
  if (d !== FXS.day) { FXS.day = d; FXS.valo = null; FXS.night = null; FXS.mode = undefined; }
  fxTicks(calm); fxHero(calm); fxClock(calm);
  if (!S.ready) return;
  // 状態が変わった瞬間だけ：VALO 解禁・夜モードを締めた・体調を選んだ
  const v = valoGate(d).state === 'open', n = !!closedAt(d), m = getDay(d).mode || '';
  if (!calm && FXS.valo === false && v) { const el = $('.overlay .vg-state.open') || $('.dh-pill') || $('.vg-chip'); fxBurst(el, { n: 90, power: 1.25, kind: 'confetti' }); haptic(24); }
  if (!calm && FXS.night === false && n) fxBurst(null, { n: 60, power: 1, kind: 'star' });
  if (!calm && FXS.mode !== undefined && m && m !== FXS.mode) { const b = $(`.modes [data-arg="${m}"]`); if (b) { b.classList.remove('fx-rip'); void b.offsetWidth; b.classList.add('fx-rip'); } }
  FXS.valo = v; FXS.night = n; FXS.mode = m;
}

// 数字が変わったら、前の数から数え上げる（Magic UI の Number Ticker）。data-tick="キー" の付いた整数だけ
function fxTicks(calm) {
  document.querySelectorAll('[data-tick]').forEach(el => {
    const k = el.dataset.tick, to = parseInt(el.textContent, 10); if (!Number.isFinite(to)) return;
    const from = FXS.ticks.get(k); FXS.ticks.set(k, to);
    const start = from == null ? (!FXS.hero && el.closest('.dh') ? 0 : null) : from;
    if (calm || start == null || start === to) return;
    fxCount(el, start, to, from == null ? 900 : 500);
  });
}
function fxCount(el, from, to, dur) {
  let t0 = 0; el.textContent = from;
  const step = ts => { if (!t0) t0 = ts; const p = Math.min(1, (ts - t0) / dur); const e = 1 - Math.pow(1 - p, 3);
    if (!el.isConnected) return; el.textContent = Math.round(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); else el.textContent = to; };
  requestAnimationFrame(step);
}

// 今日の輪：開いて最初の1回だけ、輪を描き、帯を伸ばし、完了の行を順に出す（Evil Charts の出方）
// 状態（色）が変わったら、輪をひと光りさせる
function fxHero(calm) {
  const h = $('.dh'); if (!h) return;
  const st = (h.className.match(/\bst-(\w+)/) || [])[1] || '';
  if (!FXS.hero) {
    FXS.hero = true; FXS.st = st; if (calm) return;
    h.classList.add('fx-intro');
    const arc = h.querySelector('.dh-arc');
    if (arc) { const C = arc.getAttribute('stroke-dasharray'); arc.style.transition = 'none'; arc.style.strokeDashoffset = C; void arc.getBoundingClientRect();
      requestAnimationFrame(() => { arc.style.transition = 'stroke-dashoffset 1100ms cubic-bezier(.2,.8,.2,1)'; arc.style.strokeDashoffset = ''; setTimeout(() => { arc.style.transition = ''; }, 1200); }); }
    setTimeout(() => h.classList.remove('fx-intro'), 1400);
    return;
  }
  if (st !== FXS.st) { FXS.st = st; if (!calm) { h.classList.remove('fx-flash'); void h.offsetWidth; h.classList.add('fx-flash'); } }
}

// 真ん中の時刻：変わった桁だけ下からめくれる（Aceternity の Text Flipping Board）
function fxClock(calm) {
  const el = $('.dh-now'); if (!el) return;
  const cur = el.textContent, prev = FXS.clock; FXS.clock = cur;
  if (calm || !prev || prev === cur || prev.length !== cur.length) return;
  [...el.children].forEach((s, i) => { if (prev[i] !== cur[i]) s.classList.add('fx-roll'); });
}

// 紙ふぶき・星・つぶ（Magic UI の Confetti、beUI の Like ボタン）。el の真ん中から。el がなければ画面の上の方から
function fxBurst(el, { n = 16, power = 0.6, kind = 'dot' } = {}) {
  if (motionCalm()) return;
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  const x0 = r ? r.left + r.width / 2 : innerWidth / 2, y0 = r ? r.top + r.height / 2 : innerHeight * 0.35;
  const cv = document.createElement('canvas'); cv.className = 'fx-cv'; cv.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.appendChild(cv); const c = cv.getContext('2d'); c.scale(dpr, dpr);
  const cols = kind === 'star' ? ['#ffffff', '#e9e3ff', '#c4b5fd', '#8b7cf6', '#ffe9a8'] : kind === 'confetti' ? ['#ffffff', '#4ade80', '#8ec5ff', '#f4845f', '#c4b5fd', '#ffd166'] : ['#ffffff', '#8ec5ff', '#4ade80'];
  const ps = Array.from({ length: n }, () => { const a = kind === 'dot' ? Math.random() * Math.PI * 2 : -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1; const sp = (2 + Math.random() * 6) * power * (kind === 'dot' ? 0.7 : 1.6);
    return { x: x0, y: y0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: kind === 'dot' ? 1.5 + Math.random() * 2 : 3 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0], life: 0, max: kind === 'dot' ? 38 + Math.random() * 14 : 70 + Math.random() * 40 }; });
  const g = kind === 'dot' ? 0.05 : 0.16;
  const star = (x, y, s) => { c.beginPath(); for (let i = 0; i < 8; i++) { const rr = i % 2 ? s * 0.38 : s; const a = i * Math.PI / 4; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
  const loop = () => {
    c.clearRect(0, 0, innerWidth, innerHeight); let alive = 0;
    for (const p of ps) { if (p.life++ > p.max) continue; alive++;
      p.vx *= 0.985; p.vy = p.vy * 0.985 + g; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      c.globalAlpha = Math.max(0, 1 - p.life / p.max); c.fillStyle = p.c;
      if (kind === 'star') star(p.x, p.y, p.r);
      else if (kind === 'confetti') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); c.restore(); }
      else { c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill(); } }
    if (alive) requestAnimationFrame(loop); else cv.remove();
  };
  requestAnimationFrame(loop);
}

// 完了にした瞬間：チェックからつぶがはじける（タスク・小さいステップ。VALO の条件のチェックもタスクの完了）
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="taskDone"],[data-act="stepToggle"]'); if (!b || motionCalm()) return;
  const act = b.dataset.act, arg = b.dataset.arg || '';
  if (act === 'stepToggle') { const [tid, sid] = arg.split(':'); const s = ((S.tasks[tid] || {}).steps || []).find(x => x.id === sid); if (!s || s.done) return; }
  fxBurst(b, { n: act === 'stepToggle' ? 10 : 16, power: act === 'stepToggle' ? 0.45 : 0.6 });
}, true);

// 今日の輪：指した所がほんのり光る（Aceternity の Glare Card）。マウスのある端末だけ
if (typeof matchMedia === 'function' && matchMedia('(hover:hover)').matches) {
  document.addEventListener('pointermove', e => {
    const h = e.target.closest && e.target.closest('.dh'); if (!h) return;
    const r = h.getBoundingClientRect(); h.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); h.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }, { passive: true });
}
