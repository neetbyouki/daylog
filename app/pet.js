/* ═══ ペット：Daylog の星空に住む小さな子 ═══
   ・たまご → ちび → おとな（ほしドラ／ゆきうさ／ひだまりオン）。白1色のドット絵（20×20）
   ・ごはんは3種類：おにく（タスク・タイマー）→ ちから、やさい（記録・日記・夜モード・習慣）→ かしこさ、おやつ（早起き・早寝）→ ひかり
     その場で自動で食べる。食べた分は部屋の棚にもたまり、3つで1回「おかわり」をあげられる（1日3回まで）
   ・おとなの姿は能力で決まる：ちから→ほしドラ／かしこさ→ゆきうさ／ひかり→ひだまりオン（よるコウモリは、夜ふかしを誘わないよう今は出さない）
   ・夜モードを終えると寝て、次の日は起きている。就寝の目安を過ぎてからのゲームは、眠そうな顔に出るだけ（叱らない）
   ・不調・休養の日は「何もしない」を肯定する。エサの催促はしない。連続記録は数えない（数えるのは会いに来た日）
   ・3日以上あいたら、旅に出ていたことにして、おみやげ（行った星座の名前）を持って帰る
   ・置き場所：今日のタブ（今日の流れの見出しか、これからの空きのどちらか。開くたびにランダム）と、星空タブの銀河の左下
   データ：pet/main（名前・生まれた日・進化した姿・旅・ステータスの控え）、days/<日付>.pet（seen：会いに来た／snacks：おやつの数）、petmail（チャットのClaudeからの手紙） */
const PET_SPR = {"chibi-happy":".........#........../........#o#........./.........#........../.........#........../.........#........../.........#........../.......######......./......#oooooo#....../.....#oooooooo#...../....#oooooooooo#..../...##ooooooooo#o#.../...#o#o#o#o#o#oo#.../...##ooo#o#ooo#o#.../...#oooooooooooo#.../...#oooooooooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......##....##......","dora-happy":"....#..........#..../....############..../.....##oooooo##...../.....#oooooooo#...../....#oooooooooo#..../...##ooooooooo#o#.../...#o#o#o#o#o#oo#.../.#.##ooo#o#ooo#o#.#./.###oooooooooooo###./.#o##oooooooooo##o#./.#oo##oooooooo##oo#./.#ooo##oooooo##ooo#./.####.########.####./....##ooo#oooo##..../.....#oo###ooo#...../.....#o#####oo#...../.....#oo#o#ooo#...../.....##oooooo##...../.....#o#oooo#o#...../.....##########.....","usa-happy":"......#......#....../.....#o#....#o#...../....#ooo#..#ooo#..../....#o#o#..#o#o#..../#...#o#o#..#o#o#..../....#ooo#..#ooo#.#.#/....#oo######oo#..#./.#..#o#oooooo#o#.#.#/....##oooooooo##..../....#oooooooooo#..../...##ooooooooo#o#.../...#o#o#o#o#o#oo#.../...##ooo#o#ooo#o#.../...#oooooooooooo#.../...#oooooooooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......###..###......","lion-happy":"...#.....#.....#..../...#############..../...#############..../...#####oooo####..../...###oooooooo##..../#####oooooooooo####./#####oooooooooo####./.####ooooooooo#o##../.###o#o#o#o#o#oo##../.####ooo#o#ooo#o##../####oooooooooooo###./#####oooo##oooo####./...##oooooooooo#.##./...###oooooooo######/...#####oooo########/...#############.##./...#..#####.##.#..#./.....#oo##.#oo####../.....#oo#..#oo#...../.....####..####.....","chibi-normal":".........#........../........#o#........./.........#........../.........#........../.........#........../.........#........../.......######......./......#oooooo#....../.....#oooooooo#...../....#oooooooooo#..../...#oooooooooooo#.../...#oo#ooooo#ooo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......##....##......","dora-normal":"....#..........#..../....############..../.....##oooooo##...../.....#oooooooo#...../....#oooooooooo#..../...#oooooooooooo#.../...#oo#ooooo#ooo#.../.#.#oooooooooooo#.#./.###ooo#o#o#oooo###./.#o##ooo#o#oooo##o#./.#oo##oooooooo##oo#./.#ooo##oooooo##ooo#./.####.########.####./....##ooo#oooo##..../.....#oo###ooo#...../.....#o#####oo#...../.....#oo#o#ooo#...../.....##oooooo##...../.....#o#oooo#o#...../.....##########.....","usa-normal":"......#......#....../.....#o#....#o#...../....#ooo#..#ooo#..../....#o#o#..#o#o#..../#...#o#o#..#o#o#..../....#ooo#..#ooo#.#.#/....#oo######oo#..#./.#..#o#oooooo#o#.#.#/....##oooooooo##..../....#oooooooooo#..../...#oooooooooooo#.../...#oo#ooooo#ooo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......###..###......","lion-normal":"...#.....#.....#..../...#############..../...#############..../...#####oooo####..../...###oooooooo##..../#####oooooooooo####./#####oooooooooo####./.###oooooooooooo##../.###oo#ooooo#ooo##../.###oooooooooooo##../####ooo#o#o#oooo###./#####ooo###oooo####./...##oooooooooo#.##./...###oooooooo######/...#####oooo########/...#############.##./...#..#####.##.#..#./.....#oo##.#oo####../.....#oo#..#oo#...../.....####..####.....","chibi-blink":".........#........../........#o#........./.........#........../.........#........../.........#........../.........#........../.......######......./......#oooooo#....../.....#oooooooo#...../....#oooooooooo#..../...#oooooooooooo#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......##....##......","dora-blink":"....#..........#..../....############..../.....##oooooo##...../.....#oooooooo#...../....#oooooooooo#..../...#oooooooooooo#.../...#o##ooooo##oo#.../.#.#oooooooooooo#.#./.###ooo#o#o#oooo###./.#o##ooo#o#oooo##o#./.#oo##oooooooo##oo#./.#ooo##oooooo##ooo#./.####.########.####./....##ooo#oooo##..../.....#oo###ooo#...../.....#o#####oo#...../.....#oo#o#ooo#...../.....##oooooo##...../.....#o#oooo#o#...../.....##########.....","usa-blink":"......#......#....../.....#o#....#o#...../....#ooo#..#ooo#..../....#o#o#..#o#o#..../#...#o#o#..#o#o#..../....#ooo#..#ooo#.#.#/....#oo######oo#..#./.#..#o#oooooo#o#.#.#/....##oooooooo##..../....#oooooooooo#..../...#oooooooooooo#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......###..###......","lion-blink":"...#.....#.....#..../...#############..../...#############..../...#####oooo####..../...###oooooooo##..../#####oooooooooo####./#####oooooooooo####./.###oooooooooooo##../.###o##ooooo##oo##../.###oooooooooooo##../####ooo#o#o#oooo###./#####ooo###oooo####./...##oooooooooo#.##./...###oooooooo######/...#####oooo########/...#############.##./...#..#####.##.#..#./.....#oo##.#oo####../.....#oo#..#oo#...../.....####..####.....","chibi-sleepy":".........#........../........#o#........./.........#........../.........#........../.........#........../.........#........../.......######......./......#oooooo#....../.....#oooooooo#...../....#oooooooooo#..../...##ooooooooo#o#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......##....##......","dora-sleepy":"....#..........#..../....############..../.....##oooooo##...../.....#oooooooo#...../....#oooooooooo#..../...##ooooooooo#o#.../...#o##ooooo##oo#.../.#.#oooooooooooo#.#./.###ooo#o#o#oooo###./.#o##ooo#o#oooo##o#./.#oo##oooooooo##oo#./.#ooo##oooooo##ooo#./.####.########.####./....##ooo#oooo##..../.....#oo###ooo#...../.....#o#####oo#...../.....#oo#o#ooo#...../.....##oooooo##...../.....#o#oooo#o#...../.....##########.....","usa-sleepy":"......#......#....../.....#o#....#o#...../....#ooo#..#ooo#..../....#o#o#..#o#o#..../#...#o#o#..#o#o#..../....#ooo#..#ooo#.#.#/....#oo######oo#..#./.#..#o#oooooo#o#.#.#/....##oooooooo##..../....#oooooooooo#..../...##ooooooooo#o#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#ooo#o#o#oooo#.../...#oooo#o#ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......###..###......","lion-sleepy":"...#.....#.....#..../...#############..../...#############..../...#####oooo####..../...###oooooooo##..../#####oooooooooo####./#####oooooooooo####./.####ooooooooo#o##../.###o##ooooo##oo##../.###oooooooooooo##../####ooo#o#o#oooo###./#####ooo###oooo####./...##oooooooooo#.##./...###oooooooo######/...#####oooo########/...#############.##./...#..#####.##.#..#./.....#oo##.#oo####../.....#oo#..#oo#...../.....####..####.....","chibi-sleep":".........#......####/........#o#.......#./.........#.......#../.........#......####/.........#........../.........#........../.......######......./......#oooooo#....../.....#oooooooo#...../....#oooooooooo#..../...#oooooooooooo#.../...#oooooooooooo#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#oooo###ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......##....##......","dora-sleep":"....#..........#####/....############..#./.....##oooooo##..#../.....#oooooooo#.####/....#oooooooooo#..../...#oooooooooooo#.../...#oooooooooooo#.../.#.#o##ooooo##oo#.#./.###oooooooooooo###./.#o##ooo###oooo##o#./.#oo##oooooooo##oo#./.#ooo##oooooo##ooo#./.####.########.####./....##ooo#oooo##..../.....#oo###ooo#...../.....#o#####oo#...../.....#oo#o#ooo#...../.....##oooooo##...../.....#o#oooo#o#...../.....##########.....","usa-sleep":"......#......#..####/.....#o#....#o#...#./....#ooo#..#ooo#.#../....#o#o#..#o#o#####/#...#o#o#..#o#o#..../....#ooo#..#ooo#.#.#/....#oo######oo#..#./.#..#o#oooooo#o#.#.#/....##oooooooo##..../....#oooooooooo#..../...#oooooooooooo#.../...#oooooooooooo#.../...#o##ooooo##oo#.../...#oooooooooooo#.../...#oooo###ooooo#.../....#oooooooooo#..../.....#oooooooo#...../.....##oooooo##...../.....#o######o#...../......###..###......","lion-sleep":"...#.....#.....#####/...#############..#./...#############.#../...#####oooo########/...###oooooooo##..../#####oooooooooo####./#####oooooooooo####./.###oooooooooooo##../.###oooooooooooo##../.###o##ooooo##oo##../####oooooooooooo###./#####ooo###oooo####./...##oooooooooo#.##./...###oooooooo######/...#####oooo########/...#############.##./...#..#####.##.#..#./.....#oo##.#oo####../.....#oo#..#oo#...../.....####..####.....","egg":"..................../........####......../.......#oooo#......./......#oooooo#....../......#oooooo#....../.....#oooooo#o#...../.....#oooooooo#...../.....#oooooooo#...../.....#ooo#oooo#...../....#ooo#o#oooo#..../....#oooo#ooooo#..../....#oooooooooo#..../....#oooooooooo#..../....#oooooooooo#..../....#ooooooo#oo#..../.....#o#oooooo#...../.....#oooooooo#...../......#oooooo#....../.......#oooo#......./........####........","egg-crack":"..................../........####......../.......#oooo#......./......#oooooo#....../......#oooooo#....../.....#oooooo#o#...../.....#oooooooo#...../.....#oooooooo#...../.....#ooo#oooo#...../....#ooo#o#oooo#..../....##o#o#o#o#o#..../....#o#o#o#o#o##..../....#oooooooooo#..../....#oooooooooo#..../....#ooooooo#oo#..../.....#o#oooooo#...../.....#oooooooo#...../......#oooooo#....../.......#oooo#......./........####........","plant-0":"..................../..................../..................../..................../..................../..................../..................../..................../..................../..................../...........##......./.....##...#oo#....../....#oo#.#.##......./.....##..#........../.........#........../.....##########...../.....##########...../......#oooooo#....../......#oooooo#....../......########......","plant-1":"..................../..................../..................../..................../..................../..................../..................../..................../.....##....##......./....#oo#.##oo#....../.....##..#.##......./.....##..##oo#....../....#oo#.#.##......./.....##..#........../.........#........../.....##########...../.....##########...../......#oooooo#....../......#oooooo#....../......########......","plant-2":"..................../..................../..................../..................../..................../.....##....##......./....#oo#.##oo#....../.....##..#.##......./.....##..##oo#....../....#oo#.#.##......./.....##..#.##......./.....##..##oo#....../....#oo#.#.##......./.....##..#........../.........#........../.....##########...../.....##########...../......#oooooo#....../......#oooooo#....../......########......","plant-3":".........#........../........#o#........./.......#ooo#......../........#o#........./.........#........../.....##..#.##......./....#oo#.##oo#....../.....##..#.##......./.....##..##oo#....../....#oo#.#.##......./.....##..#.##......./.....##..##oo#....../....#oo#.#.##......./.....##..#........../.........#........../.....##########...../.....##########...../......#oooooo#....../......#oooooo#....../......########......"};
const PET_FORMS = {
  dora: { name: 'ほしドラ', theme: '星 × ドラゴン', why: 'ちから（おにく：タスク・タイマー・約束）がいちばん高かった' },
  usa: { name: 'ゆきうさ', theme: '氷 × ウサギ', why: 'かしこさ（やさい：記録・日記・夜モード）がいちばん高かった' },
  lion: { name: 'ひだまりオン', theme: '太陽 × ライオン', why: 'ひかり（おやつ：早起き・早寝）がいちばん高かった' },
};
const PET_HATCH = 20, PET_ADULT = 300, PET_EXTRA = 3, PET_EXTRA_MAX = 3;
// いちばん低い能力のごはんは1.5倍（追いつくように）。前の日までの能力で決めるので、その日のうちは変わらない。前の日々には付けない
const PET_BONUS_FROM = '2026-11-27', PET_BONUS = 1.5;
// 育成の3問：答えた1問ごとに成長＋4、3問を渡したら なつき＋2（能力には入らない）
const QUIZ_XP = 4, QUIZ_BOND = 2;
const quizOf = d => { const q = getDay(d).quiz; return q && Array.isArray(q.qs) && q.qs.length === 3 ? q : null; };
const quizAnswered = q => (q && Array.isArray(q.ans) ? q.ans.filter(a => String(a || '').trim()).length : 0);
const PET_FOODS = {
  meat: { name: 'おにく', stat: 'ちから', from: 'タスク・タイマー・約束', c: 'var(--rose)', form: 'dora' },
  veg: { name: 'やさい', stat: 'かしこさ', from: '記録・日記・夜モード', c: 'var(--mint)', form: 'usa' },
  snack: { name: 'おやつ', stat: 'ひかり', from: '早起き・早寝', c: 'var(--gold)', form: 'lion' },
};
const PET_FOOD_KEYS = ['meat', 'veg', 'snack'];
const PET_FOOD_SPR = {"meat":"...####...../..#oooo#..../.#o#oooo#.../.#oo#ooo#.../.#ooo#oo#.../..#oooo##.../...####.##../........##../.......#oo#./......#ooo#./.......###../............","veg":"....#.#.#.../.....###..../....#####.../...#ooooo#../...#oo#oo#../....#ooo#.../....#o#o#.../.....#oo#.../.....#o#..../......#...../............/............","snack":"............/.#........#./.##.####.##./.#o#oooo#o#./.#oo#oo#oo#./.#o#oooo#o#./.##.####.##./.#........#./............/............/............/............"};
function petFoodSVG(k, px) {
  const rows = PET_FOOD_SPR[k].split('/'); let ink = '', pap = '';
  rows.forEach((r, y) => { let x = 0; while (x < r.length) { const ch = r[x]; let n = 1; while (x + n < r.length && r[x + n] === ch) n++; const seg = `M${x} ${y}h${n}v1h-${n}z`; if (ch === '#') ink += seg; else if (ch === 'o') pap += seg; x += n; } });
  return `<svg class="pet-food" viewBox="0 0 12 12" width="${px}" height="${px}" shape-rendering="crispEdges" aria-hidden="true"><path d="${pap}" fill="color-mix(in oklab, currentColor 22%, transparent)"/><path d="${ink}" fill="currentColor"/></svg>`;
}
const PET_PLACES = ['こぐまのランプ座', 'ねむれる時計塔座', '石積みの竪琴座', 'ほうき星の小道', '月うらの図書館', 'しずくの灯台座', 'ゆきどけの丘', 'ひだまりの屋根座', 'みずがめの井戸', '銀のつりばし座', 'あくびの雲海', 'そらいろの郵便局', 'ねこじゃらし星団', 'わたあめの入り江'];
const PET_STAGE_LABEL = { egg: 'たまご', chibi: 'ちび', adult: 'おとな' };
if (S.petSlot == null) S.petSlot = Math.random() < 0.5 ? 'sec' : 'gap'; // 今日のタブの置き場所（開くたびにランダム）

// 絵：横に続くマスを1本の線にまとめて SVG に
const petSvgCache = new Map();
function petSVG(key, px, cls = '') {
  let paths = petSvgCache.get(key);
  if (!paths) {
    const rows = (PET_SPR[key] || PET_SPR['chibi-normal']).split('/'); let ink = '', pap = '';
    rows.forEach((r, y) => { let x = 0; while (x < r.length) { const ch = r[x]; let n = 1; while (x + n < r.length && r[x + n] === ch) n++; const seg = `M${x} ${y}h${n}v1h-${n}z`; if (ch === '#') ink += seg; else if (ch === 'o') pap += seg; x += n; } });
    paths = { ink, pap }; petSvgCache.set(key, paths);
  }
  return `<svg class="pet-svg ${cls}" viewBox="0 0 20 20" width="${px}" height="${px}" shape-rendering="crispEdges" aria-hidden="true"><path d="${paths.pap}" fill="var(--pet-paper)"/><path d="${paths.ink}" fill="currentColor"/></svg>`;
}

/* ── 数える ── */
const petDoc = () => (S.pet && S.pet.main) || null;
const petOn = () => S.ready && !S.fatal && !S.settings.petHide && !!petDoc();
const petSoft = d => ['bad', 'rest'].includes(getDay(d).mode);
function petDoneByDay() { const m = {}; for (const t of Object.values(S.tasks)) if (t.status === 'done' && t.doneAt) (m[logicalDate(t.doneAt)] ||= []).push(t); return m; }
// その日のごはん（ほし）を3種類に分けて数える。あとから数え直すので、端末が2つあっても二重にならない
//  おにく：終えたタスク（軽2・ふつう4・重6）、タイマーの記録（⏱、1つ2・5つまで）、自分との約束（半分2・ふつう3。2026-11-27c にやさいから移した）
//  やさい：記録・日記（1つ2・5つまで）、夜モード（5）、前の習慣の記録（1つ3）
//  おやつ：早起き（10時までに起きた5／12時まで3）、早寝（就寝の目安までに寝た4）
function petEarned(d, doneBy) {
  const day = getDay(d); const ents = day.entries || [];
  const timer = ents.filter(e => /^⏱/.test(e.text || '')).length, diary = ents.length - timer;
  let meat = Math.min(5, timer) * 2, veg = Math.min(5, diary) * 2, snack = 0;
  for (const t of (doneBy[d] || [])) meat += ({ light: 2, mid: 4, heavy: 6 })[t.weight] || 3;
  for (const h of habitList()) if (habitDone(day, h.id)) veg += 3; // 約束の前の習慣（前の日の記録）
  for (const p of promisesKept(d)) meat += p.lv === 'full' ? 3 : 2;
  if (closedAt(d)) veg += 5;
  const w = wakeAt(d); if (w) { const h = (w - dayStart(d).getTime()) / 36e5; snack += h <= 4 ? 5 : h <= 6 ? 3 : 0; }
  const slept = closedAt(d) || getDay(d).sleepAt; const target = petBedTarget(d);
  if (slept && target && slept <= target) snack += 4;
  return { meat, veg, snack };
}
function petBedTarget(d) {
  const bt = getDay(d).bedtime; const ev = effEvents(d).find(x => !x.canceled && /^🌙\s*就寝の目安/.test(x.title || ''));
  return bt && bt.time ? slotDate(d, bt.time).getTime() : ev ? ev.start : null;
}
// 就寝の目安を過ぎてからのゲーム（分）と、いま目安を過ぎてゲーム中か
function petLate(d) {
  const target = petBedTarget(d); if (!target) return { min: 0, now: false };
  let min = 0, now = false; const t = Date.now();
  for (const g of gameSessions(d)) { if (g.to > target) min += (g.to - Math.max(g.from, target)) / 6e4; if (t > target && t - g.to < 12 * 6e4 && g.to > target) now = true; }
  return { min: Math.round(min), now };
}
// おとなの姿：能力でいちばん高いもの（同じなら ほしドラ → ゆきうさ → ひだまりオン の順）
function petFormOf(st) {
  const sc = { dora: st.power, usa: st.wisdom, lion: st.light }; const order = ['dora', 'usa', 'lion'];
  return order.slice().sort((a, b) => sc[b] - sc[a] || order.indexOf(a) - order.indexOf(b))[0];
}
const petLean = () => petFormOf(petStats());
function petStats() {
  const p = petDoc(); if (!p) return null;
  const t = today(); const doneBy = petDoneByDay();
  const eat = { meat: 0, veg: 0, snack: 0 }, extra = { meat: 0, veg: 0, snack: 0 }; let seen = 0, earnedToday = { meat: 0, veg: 0, snack: 0 }, extraToday = 0, bonusToday = null, quizXp = 0, quizBond = 0;
  for (let d = p.bornDay || t, i = 0; d <= t && i < 800; d = addDays(d, 1), i++) {
    const e = petEarned(d, doneBy); const x = getDay(d).pet || {};
    if (d >= PET_BONUS_FROM) {
      const cur = {}; for (const k of PET_FOOD_KEYS) cur[k] = eat[k] + extra[k] * PET_EXTRA;
      const low = PET_FOOD_KEYS.slice().sort((a, b) => cur[a] - cur[b])[0];
      e[low] = Math.round(e[low] * PET_BONUS); if (d === t) bonusToday = low;
    }
    const qz = quizOf(d); if (qz && qz.doneAt) { quizXp += quizAnswered(qz) * QUIZ_XP; quizBond += QUIZ_BOND; }
    const ex = { meat: 0, veg: 0, snack: 0, ...(x.extra || {}) }; if (x.snacks) ex.snack += x.snacks; // 前の形（おやつの数）も読む
    for (const k of PET_FOOD_KEYS) { eat[k] += e[k]; extra[k] += ex[k] || 0; }
    if (x.seen) seen++;
    if (d === t) { earnedToday = e; extraToday = PET_FOOD_KEYS.reduce((a, k) => a + (ex[k] || 0), 0); }
  }
  const extraN = PET_FOOD_KEYS.reduce((a, k) => a + extra[k], 0);
  const xp = eat.meat + eat.veg + eat.snack + extraN * 2 + quizXp;
  const stage = xp < PET_HATCH ? 'egg' : xp < PET_ADULT ? 'chibi' : 'adult';
  // 能力：食べたごはんの種類で育つ（おかわりは1回で3）
  const power = eat.meat + extra.meat * PET_EXTRA, wisdom = eat.veg + extra.veg * PET_EXTRA, light = eat.snack + extra.snack * PET_EXTRA;
  // 棚：食べた分がたまり、3つで1回おかわり
  const stock = {}; for (const k of PET_FOOD_KEYS) stock[k] = Math.max(0, Math.floor((eat[k] - extra[k] * PET_EXTRA) / PET_EXTRA));
  // 元気：昨夜の睡眠で決まり、目安を過ぎたゲームで少し減り、おかわりで少し戻る
  const w = wakeAt(t), s = sleepAt(addDays(t, -1)); let energy = 70, sleepH = null;
  if (w && s && w > s && w - s < 20 * 36e5) { sleepH = (w - s) / 36e5; energy = sleepH >= 7 ? 100 : sleepH >= 5 ? 70 + (sleepH - 5) * 15 : sleepH >= 3 ? 40 + (sleepH - 3) * 15 : Math.max(15, sleepH * 13); }
  const late = petLate(t); energy = Math.round(clamp(energy - Math.floor(late.min / 30) * 10 + extraToday * 3, 5, 100));
  const next = stage === 'egg' ? PET_HATCH : PET_ADULT; const prev = stage === 'egg' ? 0 : PET_HATCH;
  const todaySum = earnedToday.meat + earnedToday.veg + earnedToday.snack;
  return { xp, stage, form: p.form || null, power, wisdom, light, stock, bond: seen + extraN + quizBond, energy, sleepH, late, earnedToday, todaySum, extraToday, bonusToday, grow: stage === 'adult' ? 1 : clamp((xp - prev) / (next - prev), 0, 1) };
}
const petAsleep = () => { const c = closedAt(today()); return !!(c && Date.now() >= c); };
function petFace(st) {
  if (petAsleep()) return 'sleep';
  if (S.petFx && S.petFx.until > Date.now()) return 'happy';
  if (st.late.now || (!petSoft(today()) && st.energy < 45)) return 'sleepy';
  return 'normal';
}
function petKey(st, face) {
  if (st.stage === 'egg') return st.xp >= PET_HATCH * 0.6 ? 'egg-crack' : 'egg';
  const base = st.stage === 'chibi' ? 'chibi' : (st.form || 'dora');
  return base + '-' + face;
}
const petName = st => { const p = petDoc(); return (p && p.name) || ((st || petStats() || {}).stage === 'egg' ? 'たまご' : 'ペット'); };

/* ── 動き：顔（ふつう＋まばたき）を重ね、CSSでゆれる・左右に動く・まばたき。描き直しても動きが途切れないよう、時刻で始まりをずらす ── */
function petBodyHTML(st, px, opts = {}) {
  const face = st.stage === 'egg' ? null : petFace(st);
  const key = petKey(st, face);
  const blink = face === 'normal' && st.stage !== 'egg' ? petSVG(key.replace(/-normal$/, '-blink'), px, 'pet-blink') : '';
  const delay = `animation-delay:-${(Date.now() % 9000) / 1000}s`;
  const cls = ['pet-body', st.stage === 'egg' ? 'is-egg' : '', face ? 'f-' + face : '', S.petFx && S.petFx.until > Date.now() ? 'is-fx' : ''].join(' ');
  const fx = S.petFx && S.petFx.until > Date.now() && S.petFx.gains ? Object.entries(S.petFx.gains).filter(([, v]) => v > 0) : [];
  return `<span class="${cls}" data-k="${key}" style="${delay}">${petSVG(key, px, blink ? 'pet-main' : '')}${blink}${fx.length ? `<i class="pet-gain" aria-hidden="true">${fx.map(([k, v]) => `<span class="pg-${k}">${petFoodSVG(k, 12)}＋${v}</span>`).join('')}</i>` : ''}</span>`;
}
// 今日・星空のタブに置く小さなペット。walk＝左右に動く幅を持つ
function petMiniHTML(where) {
  if (S.ready && !S.fatal && !S.settings.petHide && !petDoc()) petKick(); // はじめて：たまごを置く
  if (!petOn()) return '';
  const st = petStats(); petWatch(st);
  const p = petDoc(); const mail = petUnread().length; const trip = p.trip && !p.trip.seen;
  const still = petSoft(today()) || petAsleep() || st.stage === 'egg'; // しんどい日・寝ている・たまごは、その場でゆれるだけ
  const label = `${petName(st)}（${PET_STAGE_LABEL[st.stage]}）。押すとペットの部屋へ`;
  return `<span class="pet-lane pet-at-${where}${still ? ' still' : ''}" aria-hidden="false"><button class="pet-mini" data-act="petOpen" aria-label="${esc(label)}" title="${esc(petName(st))}" style="animation-delay:-${(Date.now() % 22000) / 1000}s">${petBodyHTML(st, where === 'sky' ? 44 : 40)}${mail || trip ? '<i class="pet-badge" aria-hidden="true">✉</i>' : ''}</button></span>`;
}
// ごはんを食べた瞬間（ほしが増えた）に、うれしい顔
function petKick() { if (!S.petSyncQ) { S.petSyncQ = true; setTimeout(() => { S.petSyncQ = false; petSync(); }, 50); } }
function petWatch(st) {
  const cur = st.earnedToday; const prev = S.petPrevEat;
  if (prev && S.petPrevDay === today()) {
    const gains = {}; for (const k of PET_FOOD_KEYS) if (cur[k] > prev[k]) gains[k] = cur[k] - prev[k];
    if (Object.keys(gains).length) { S.petFx = { until: Date.now() + 2600, gains }; S.petTalkN = 0; setTimeout(render, 2700); }
  }
  S.petPrevEat = { ...cur }; S.petPrevDay = today();
  petKick();
}
const petUnread = () => Object.values(S.petmail || {}).filter(m => m && !m.read && m.text).sort((a, b) => (a.at || 0) - (b.at || 0));

/* ── 書き込み（描いたあとにまとめて） ── */
function petPlace(d) { let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PET_PLACES[h % PET_PLACES.length]; }
function petSync() {
  if (!canWrite() || !S.loaded.pet) return;
  const t = today(); let p = petDoc();
  if (!p) { // はじめて：たまごを置く
    if (S.settings.petHide) return;
    p = { born: Date.now(), bornDay: t, v: 1 }; S.pet = { ...(S.pet || {}), main: p }; putDoc('pet/main', p); return;
  }
  const patch = {};
  if (S.petDailyDone !== t) {
    S.petDailyDone = t;
    // 3日以上あいたら、旅に出ていたことにする（減るものはない）
    let last = null; for (let i = 1; i <= 90; i++) { const d = addDays(t, -i); if (p.bornDay && d < p.bornDay) break; const x = getDay(d).pet; if (x && x.seen) { last = d; break; } }
    if (last && diffDays(last, t) >= 3 && !(p.trip && p.trip.to === t)) {
      const trip = { from: last, to: t, place: petPlace(t), at: Date.now(), seen: false };
      patch.trip = trip; patch.souvenirs = [...(p.souvenirs || []), { place: trip.place, from: last, to: t }].slice(-30);
    }
    const day = getDay(t); if (!(day.pet && day.pet.seen)) patchDay(t, { pet: { ...(day.pet || {}), seen: true } });
  }
  const st = petStats();
  if (st.stage !== 'egg' && !p.hatchedAt) patch.hatchedAt = Date.now();
  if (st.stage === 'adult' && (!p.form || !PET_FORMS[p.form])) { patch.form = petFormOf(st); patch.evolvedAt = Date.now(); patch.evoSeen = false; patch.evoStats = { power: st.power, wisdom: st.wisdom, light: st.light }; }
  // チャットのClaudeが読めるように、今の様子を控えておく（変わったときだけ・30秒に1回まで）
  const stats = { stage: st.stage, form: patch.form || p.form || null, xp: st.xp, bond: st.bond, energy: st.energy, power: st.power, wisdom: st.wisdom, light: st.light, meat: st.stock.meat, veg: st.stock.veg, snack: st.stock.snack };
  const old = p.stats || {}; const changed = Object.keys(stats).some(k => stats[k] !== old[k]);
  if (changed && (Object.keys(patch).length || stats.stage !== old.stage || !S.petStatsAt || Date.now() - S.petStatsAt > 30000)) { patch.stats = { ...stats, at: Date.now() }; S.petStatsAt = Date.now(); }
  if (Object.keys(patch).length) { S.pet.main = { ...p, ...patch }; updDoc('pet/main', patch); render(); }
}

/* ── ひとこと（Daylog の数字から。叱らない。鏡のように今を映すだけ） ── */
function petLines(st) {
  const t = today(); const day = getDay(t); const ents = day.entries || [];
  const pick = (...a) => a;
  if (st.stage === 'egg') return pick('（ことこと……たまごが少しゆれた）', '（あったかい）', `（あと少しで生まれそう。${Math.max(0, PET_HATCH - st.xp)}ほしぶん）`, '（記録を書くと、たまごが育つ）');
  if (petAsleep()) return pick('すう……すう……', '（いい夢を見ているみたい）', '（むにゃ……また明日）');
  if (S.petFx && S.petFx.until > Date.now() && S.petFx.gains) {
    const k = PET_FOOD_KEYS.find(x => S.petFx.gains[x]); const f = PET_FOODS[k];
    return pick({ meat: 'おにく！もぐもぐ。ちからがついた。', veg: 'やさい、しゃきしゃき。かしこくなった気がする。', snack: 'おやつだ！ひかりがぽかぽかする。' }[k], `${f.name}、ありがと！`);
  }
  const out = [];
  if (petSoft(t)) out.push('今日は、ここにいるだけでいいよ。', 'なにもしない日も、ちゃんと一日。', 'ぼくもとなりでごろごろする。', '書かなくても、ちゃんとここにいるよ。', 'ごはんは気にしないで。今日はやすむ日。');
  else {
    if (st.late.now) out.push('（うとうと……）ぼく、先にねむくなってきた。', '目がしょぼしょぼする……。まだ起きてる？');
    else if (st.late.min >= 30) out.push(`目安を過ぎてから${fmtMin(st.late.min)}、いっしょに起きてたね。ちょっとねむい。`);
    if (st.sleepH != null) out.push(st.sleepH >= 7 ? `${fmtMin(st.sleepH * 60)}ねむれたね。ぼくも元気。` : st.sleepH < 5 ? `${fmtMin(st.sleepH * 60)}だったね。ゆっくりでいいよ。` : `おはよ。${fmtMin(st.sleepH * 60)}ねむれたね。`);
    const doneN = Object.values(S.tasks).filter(k => k.status === 'done' && k.doneAt && logicalDate(k.doneAt) === t).length;
    if (doneN) out.push(`今日は${doneN}こ終わったね。ほしがふってきた。`);
    const pk = promisesKept(t).length, pn = promiseList().length;
    if (pn && pk === pn) out.unshift('今日の約束、ぜんぶ守れたね。ぼく、ちょっと誇らしい。', `約束の星が${pn}つそろった。きれい。`);
    else if (pk) out.push(`約束、${pk}つ守れてる。半分でも、ちゃんと守れたうち。`);
    const qz = quizOf(t);
    if (qz && qz.doneAt) out.unshift('今日の3問、いっしょに考えられてうれしかった。', '問題の答え、ちゃんと覚えておくね。');
    else out.push('育成の3問、気が向いたらいっしょに考えよう。');
    if (ents.length) out.push(`今日は${ents.length}回書いたね。ぜんぶ星になってる。`);
    else out.push('今日はまだ静か。それもいい。');
    out.push('ここにいるよ。', `今夜は${moonName(moonAge(new Date()))}。`, '星がきれいだね。');
  }
  if (petUnread().length) out.unshift('手紙が届いてるよ。');
  return out;
}
const petLine = st => { const l = petLines(st); return l[(S.petTalkN || 0) % l.length]; };

/* ── ペットの部屋 ── */
function petRoomHTML() {
  const p = petDoc(); if (!p) return '';
  const st = petStats(); petWatch(st);
  const h = new Date().getHours(); const night = petAsleep() || h >= 18 || h < 6;
  const soft = petSoft(today());
  const plant = st.stage === 'egg' ? 0 : st.stage === 'chibi' ? (st.grow < 0.5 ? 1 : 2) : 3;
  const form = st.stage === 'adult' && PET_FORMS[p.form || st.form] ? PET_FORMS[p.form || st.form] : null;
  const lean = st.stage === 'chibi' ? PET_FORMS[petFormOf(st)] : null;
  const meter = (lb, v, txt, c) => `<div class="pr-m"><div class="pr-ml"><span>${lb}</span><b>${txt}</b></div><div class="pr-bar"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%;--c:${c}"></i></div></div>`;
  const cards = [];
  if (st.stage !== 'egg' && !p.name) cards.push(`<div class="pr-card"><b>生まれた！</b><p>名前を付けてあげて。あとで変えられる。</p><div class="row" style="gap:8px;margin-top:8px"><input class="field grow" id="pet-name" data-draft maxlength="12" placeholder="名前（12文字まで）" value="${esc(draft('pet-name'))}" data-enter="petName"><button class="btn primary" data-act="petName">決める</button></div></div>`);
  if (S.petRenaming && p.name) cards.push(`<div class="pr-card"><b>名前を変える</b><div class="row" style="gap:8px;margin-top:8px"><input class="field grow" id="pet-name" data-draft maxlength="12" value="${esc(draft('pet-name', p.name))}" data-enter="petName"><button class="btn ghost" data-act="petRenameCancel">やめる</button><button class="btn primary" data-act="petName">決める</button></div></div>`);
  if (form && p.evoSeen === false) cards.push(`<div class="pr-card gold"><b>おとなになった：${form.name}</b><p>${form.theme}。${form.why}。</p><button class="link" data-act="petEvoSeen">わかった</button></div>`);
  if (p.trip && !p.trip.seen) cards.push(`<div class="pr-card post"><b>おかえり</b><p>${diffDays(p.trip.from, p.trip.to)}日のあいだ、${esc(p.trip.place)}のほうまで旅をしていた。おみやげに絵はがきを持って帰ってきた。</p><div class="pr-postcard" aria-hidden="true">${petPostcardSVG(p.trip.place)}</div><button class="link" data-act="petTripSeen">しまっておく</button></div>`);
  for (const m of petUnread().slice(0, 1)) cards.push(`<div class="pr-card mail"><b class="ic-row">${lu('mail', 16)}手紙が届いた</b><p class="pr-letter">${petRich(m.text)}</p><button class="link" data-act="petLetterRead" data-arg="${esc(m.id)}">読んだ</button></div>`);
  const name = p.name || (st.stage === 'egg' ? 'たまご' : '名前はまだ');
  const stageTxt = st.stage === 'adult' && form ? `${form.name}（${form.theme}）` : PET_STAGE_LABEL[st.stage];
  const asleep = petAsleep(); const full = st.extraToday >= PET_EXTRA_MAX;
  const feedWhy = st.stage === 'egg' ? 'たまごはまだ食べられない（ごはんは育つ力になっている）' : asleep ? 'ねているから、また明日' : full ? '今日はもうおなかいっぱい' : '';
  const statMax = Math.max(30, st.power, st.wisdom, st.light);
  const statRow = k => { const f = PET_FOODS[k]; const v = { meat: st.power, veg: st.wisdom, snack: st.light }[k];
    return `<div class="ps-row" style="--c:${f.c}"><span class="ps-ic">${petFoodSVG(k, 18)}</span><span class="ps-n">${f.stat}</span><span class="ps-bar"><i style="width:${Math.round(v / statMax * 100)}%"></i></span><b class="ps-v">${v}</b></div>`; };
  const feedBtn = k => { const f = PET_FOODS[k]; const n = st.stock[k]; const ok = !feedWhy && n > 0;
    return `<button class="pf-btn" style="--c:${f.c}" data-act="petFeed" data-arg="${k}" ${ok ? '' : 'disabled'} aria-label="${f.name}のおかわりをあげる（棚に${n}回分）"><span class="pf-ic">${petFoodSVG(k, 26)}</span><span class="pf-t">${f.name}</span><span class="pf-n">×${n}</span></button>`; };
  return `<div class="overlay pet-over" role="dialog" aria-modal="true" aria-label="ペットの部屋"><div class="pet-room">
    <div class="pr-top"><button class="iconbtn pr-back" data-act="petClose" aria-label="戻る">${lu('chevron-left', 20)}</button><div class="pr-title"><b>${esc(name)}</b><span>${esc(stageTxt)}</span></div>${p.name && !S.petRenaming ? `<button class="iconbtn" data-act="petRename" aria-label="名前を変える" title="名前を変える">${lu('pencil', 16)}</button>` : '<span style="width:36px"></span>'}</div>
    <div class="pr-scene${night ? ' night' : ''}${soft ? ' soft' : ''}">
      <div class="pr-window" aria-hidden="true"><i class="pr-sky"></i>${night ? '<i class="pr-moon"></i>' : '<i class="pr-sun"></i>'}</div>
      <div class="pr-plant" aria-label="いっしょに育つ観葉植物">${petSVG('plant-' + plant, 92)}</div>
      <button class="pr-pet" data-act="petTalk" aria-label="${esc(name)}に話しかける">${petBodyHTML(st, 150)}</button>
      <div class="pr-bubble" aria-live="polite">${esc(petLine(st))}</div>
    </div>
    ${cards.join('')}
    ${S.petQuiz ? petQuizHTML(st, name) : `${petQuizBtnHTML()}${pwRoomHTML()}
    <div class="pr-tabs" role="tablist" aria-label="ペットの部屋"><button role="tab" data-act="petTab" data-arg="room" aria-selected="${S.petTab !== 'chat'}">ようす</button><button role="tab" data-act="petTab" data-arg="chat" aria-selected="${S.petTab === 'chat'}">おはなし</button></div>
    ${S.petTab === 'chat' ? petChatHTML(st, name) : `<div class="pr-meters">
      ${soft ? meter('元気', 1, '休む日', 'var(--rest)') : petAsleep() ? meter('元気', 1, 'ねている', 'var(--lav)') : meter('元気', st.energy / 100, String(st.energy), st.energy >= 40 ? 'var(--acc)' : 'var(--warn)')}
      ${meter('なつき', Math.min(1, st.bond / 60), String(st.bond), 'var(--acc)')}
      ${meter('成長', st.grow, stageTxt.split('（')[0], 'var(--acc)')}
    </div>
    <div class="pr-stats"><div class="pr-h">能力</div>${PET_FOOD_KEYS.map(statRow).join('')}${lean ? `<div class="ps-lean">いまの能力なら、おとなになると<b>${lean.name}</b>になりそう</div>` : ''}</div>
    <div class="pr-feed"><div class="pr-h">棚のごはん<span>3つで1回おかわり・1日${PET_EXTRA_MAX}回まで</span></div>${st.bonusToday ? `<div class="pf-bonus" style="--c:${PET_FOODS[st.bonusToday].c}">${petFoodSVG(st.bonusToday, 14)}今日は<b>${PET_FOODS[st.bonusToday].name}</b>が1.5倍（${PET_FOODS[st.bonusToday].stat}がいちばん低いから）</div>` : ''}<div class="pf-row">${PET_FOOD_KEYS.map(feedBtn).join('')}</div>${feedWhy ? `<div class="faint pr-why">${feedWhy}</div>` : ''}</div>
    <div class="pr-legend">${PET_FOOD_KEYS.map(k => `<span style="--c:${PET_FOODS[k].c}">${petFoodSVG(k, 14)}${PET_FOODS[k].name}＝${PET_FOODS[k].from} → ${PET_FOODS[k].stat}${st.earnedToday[k] ? `（今日＋${st.earnedToday[k]}）` : ''}</span>`).join('')}</div>
    <p class="pr-note">ごはんはその場で自動で食べて、能力と成長になる。${st.stage === 'adult' ? '' : `${st.stage === 'egg' ? '生まれる' : 'おとなになる'}まで、あと ${Math.max(0, (st.stage === 'egg' ? PET_HATCH : PET_ADULT) - st.xp)}。`}おとなの姿は、いちばん高い能力で決まる：ちから→ほしドラ、かしこさ→ゆきうさ、ひかり→ひだまりオン。いちばん低い能力のごはんは1.5倍になる。なつきは会いに来た日・おかわり・育成の3問で増え、減らない。続けた日数は数えない。</p>`}`}
  </div></div>`;
}
/* ── 育成：毎日ちがう3問（2026-11-27c）。答えると成長となつきになり、ペットから評価と答えが届く ── */
// days/<日付>.quiz = { qs:[{ id, genre, title, prompt, sec, trains, ref }], ans:['','',''], at, doneAt, review:{ items:[{ good, angle, answer }], overall }, reviewAt }
const QUIZ_N = 3;
function petQuizBtnHTML() {
  const q = quizOf(today()); const n = quizAnswered(q);
  const done = q && q.doneAt; const sub = done ? (q.review ? '今日の3問は済み・評価を見る' : '評価を受け取る') : q && q.ans && q.ans.some(a => a != null) ? `つづきから（${Math.min(QUIZ_N, (q.ans || []).filter(a => a != null).length)}/${QUIZ_N}）` : '今日の3問';
  return `<button class="pq-go${done ? ' done' : ''}" data-act="petQuizOpen"><span class="pq-go-ic" aria-hidden="true">${done ? lu('check', 16) : lu('sparkles', 16)}</span><span class="pq-go-t"><b>育成</b><span>${esc(sub)}</span></span>${done ? `<span class="pq-go-n">${n}/${QUIZ_N}</span>` : `<span class="pq-go-n">${lu('chevron-right', 16)}</span>`}</button>`;
}
function petQuizHTML(st, name) {
  const Q = S.petQuiz; const q = quizOf(today());
  const head = `<div class="pq-head"><button class="iconbtn" data-act="petQuizClose" aria-label="育成を閉じる">${lu('chevron-left', 20)}</button><b>育成・今日の3問</b><span class="pq-dots" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${q && q.ans && q.ans[i] != null ? (String(q.ans[i]).trim() ? 'on' : 'skip') : ''}${Q.step === i ? ' cur' : ''}"></i>`).join('')}</span></div>`;
  if (Q.busy && !q) return `<div class="pq">${head}<div class="pq-wait"><span class="thinking">${esc(name)}が今日の問題を考えている</span></div></div>`;
  if (!q) return `<div class="pq">${head}<div class="pc-err" role="alert">${Q.err || '問題を受け取れなかった。'}</div><div class="row" style="gap:8px;margin-top:8px"><span class="spacer"></span><button class="btn primary" data-act="petQuizOpen">もう一度</button></div></div>`;
  if (Q.step === 'review') return `<div class="pq">${head}${petQuizReviewHTML(q, st, name)}</div>`;
  const i = Q.step; const x = q.qs[i]; const el = Math.max(0, Date.now() - (Q.startAt || Date.now())); const over = el >= x.sec * 1000;
  const C = 2 * Math.PI * 15;
  return `<div class="pq">${head}
    <div class="pq-card">
      <div class="pq-meta"><span class="pq-genre">${esc(x.genre)}</span><span class="pq-timer${over ? ' over' : ''}" title="目安の時間"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="tr"/><circle cx="18" cy="18" r="15" class="tf" style="stroke-dasharray:${C.toFixed(1)};animation-duration:${x.sec}s;animation-delay:-${el}ms"/></svg><span>${over ? '目安の時間' : `目安 ${x.sec === 60 ? '1分' : x.sec + '秒'}`}</span></span></div>
      <div class="pq-title">［${esc(x.title)}］</div>
      <p class="pq-prompt">${esc(x.prompt)}</p>
      ${x.trains ? `<div class="pq-trains">鍛えられる：${esc(x.trains)}</div>` : ''}
      <textarea class="field pq-in" id="pq-a${i}" data-draft rows="3" maxlength="600" placeholder="思いついたまま、一言でもいい" aria-label="${i + 1}問目の答え">${esc(draft('pq-a' + i, (q.ans && q.ans[i]) || ''))}</textarea>
      ${over ? '<div class="faint pq-over">時間を過ぎても、そのまま書いていい。</div>' : ''}
    </div>
    <div class="row pq-foot">${i > 0 ? '<button class="btn ghost" data-act="petQuizBack">戻る</button>' : ''}<span class="spacer"></span><button class="btn ghost" data-act="petQuizNext" data-arg="skip">スキップ</button><button class="btn primary" data-act="petQuizNext">${i === QUIZ_N - 1 ? '答えを渡す' : '次へ'}</button></div>
  </div>`;
}
function petQuizReviewHTML(q, st, name) {
  const Q = S.petQuiz; const r = q.review; const n = quizAnswered(q);
  const gain = `<div class="pq-gain"><span>成長 ＋${n * QUIZ_XP}</span><span>なつき ＋${QUIZ_BOND}</span></div>`;
  const top = `<div class="pq-rv-top"><div class="pq-rv-pet">${petBodyHTML(st, 64)}</div><div class="np-bubble pq-rv-say">${Q.busy && !r ? `<span class="thinking">${esc(name)}が答えを読んでいる</span>` : r ? petRich(r.overall || 'ぜんぶ読んだよ。') : `${Q.err || '評価を受け取れなかった。'}<div style="margin-top:8px"><button class="btn primary" data-act="petQuizReview">もう一度</button></div>`}</div></div>`;
  const items = q.qs.map((x, i) => { const a = String((q.ans || [])[i] || '').trim(); const it = (r && r.items && r.items[i]) || {};
    return `<div class="pq-rv"><div class="pq-rv-h"><span class="pq-genre">${esc(x.genre)}</span><b>［${esc(x.title)}］</b></div><p class="pq-rv-q">${esc(x.prompt)}</p>
      <div class="pq-rv-a${a ? '' : ' skip'}"><span>あなた</span>${a ? esc(a) : 'スキップ'}</div>
      ${r ? `${it.good ? `<div class="pq-rv-l good"><span>よかった</span>${petRich(it.good)}</div>` : ''}${it.angle ? `<div class="pq-rv-l"><span>別の見方</span>${petRich(it.angle)}</div>` : ''}${it.answer ? `<div class="pq-rv-l ans"><span>答え・元ネタ</span>${petRich(it.answer)}</div>` : ''}` : ''}</div>`; }).join('');
  return `${top}${gain}${items}<div class="row pq-foot"><span class="spacer"></span><button class="btn primary" data-act="petQuizClose">とじる</button></div><p class="pr-note">問題と評価は Claude（Haiku 5.5）が作る。ジャンルは哲学・文学・心理学・経済学・想像力・企画力を2日で一巡。</p>`;
}
const petQuizSaveAns = (i, v) => { const t = today(); const q = quizOf(t); if (!q) return null; const ans = [0, 1, 2].map(k => (q.ans || [])[k] ?? null); ans[i] = v; const nq = { ...q, ans }; patchDay(t, { quiz: nq }); return nq; };
const petQuizFirstOpen = q => { if (q.doneAt) return 'review'; const k = [0, 1, 2].findIndex(i => !q.ans || q.ans[i] == null); return k < 0 ? QUIZ_N - 1 : k; };
function petQuizTick() { clearTimeout(S.petQuizT); const Q = S.petQuiz; const q = quizOf(today()); if (!Q || typeof Q.step !== 'number' || !q) return; const left = q.qs[Q.step].sec * 1000 - (Date.now() - Q.startAt); if (left > 0) S.petQuizT = setTimeout(() => { if (S.petQuiz === Q) render(); }, left + 60); }
const petQuizGo = step => { S.petQuiz = { ...(S.petQuiz || {}), step, startAt: Date.now(), err: null }; render(); petQuizTick(); if (typeof step === 'number') requestAnimationFrame(() => { const el = $('#pq-a' + step); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); } }); };
A.petQuizOpen = async () => {
  const t = today(); const q = quizOf(t);
  if (q) { petQuizGo(petQuizFirstOpen(q)); if (q.doneAt && !q.review) A.petQuizReview(); return; }
  if (typeof window.daylogChat !== 'function') { S.petQuiz = { step: 0, err: 'この画面からはペットと話せないので、問題を受け取れない。' }; render(); return; }
  S.petQuiz = { step: 0, busy: true }; render();
  try {
    const r = await window.daylogChat({ kind: 'quiz', messages: [] });
    if (r && r.error) throw r.error;
    const qs = r && r.quiz && Array.isArray(r.quiz.qs) ? r.quiz.qs.slice(0, QUIZ_N) : [];
    if (qs.length !== QUIZ_N) throw { code: 'api', message: '問題の形がちがった' };
    if (!quizOf(t)) { for (let i = 0; i < QUIZ_N; i++) delete S.drafts['pq-a' + i]; patchDay(t, { quiz: { qs, ans: [null, null, null], at: Date.now() } }); }
    S.petQuiz = { step: 0, busy: false }; petQuizGo(petQuizFirstOpen(quizOf(t)));
  } catch (e) { if (S.petQuiz) { S.petQuiz = { step: 0, busy: false, err: petChatErrMsg(e) }; render(); } }
};
A.petQuizClose = () => { clearTimeout(S.petQuizT); S.petQuiz = null; render(); };
A.petQuizBack = () => { const Q = S.petQuiz; if (!Q || typeof Q.step !== 'number' || Q.step < 1) return; petQuizSaveAns(Q.step, String(draft('pq-a' + Q.step, '')).trim() || null); petQuizGo(Q.step - 1); };
A.petQuizNext = arg => {
  const Q = S.petQuiz; if (!Q || typeof Q.step !== 'number') return; const i = Q.step;
  const v = arg === 'skip' ? '' : String(draft('pq-a' + i, (quizOf(today()).ans || [])[i] || '')).trim();
  if (arg === 'skip') S.drafts['pq-a' + i] = '';
  const nq = petQuizSaveAns(i, v); if (!nq) return;
  if (i < QUIZ_N - 1) { petQuizGo(i + 1); return; }
  const fin = { ...nq, ans: nq.ans.map(a => a == null ? '' : a), doneAt: Date.now() };
  patchDay(today(), { quiz: fin }); S.petHop = Date.now(); petQuizGo('review'); A.petQuizReview();
};
A.petQuizReview = async () => {
  const t = today(); const q = quizOf(t); if (!q || !q.doneAt || q.review || !S.petQuiz || S.petQuiz.busy) return;
  if (typeof window.daylogChat !== 'function') { S.petQuiz = { ...S.petQuiz, err: 'この画面からはペットと話せないので、評価を受け取れない。' }; render(); return; }
  S.petQuiz = { ...S.petQuiz, busy: true, err: null }; render();
  try {
    const r = await window.daylogChat({ kind: 'quizReview', messages: [], quiz: { qs: q.qs.map(({ genre, title, prompt, trains, ref }) => ({ genre, title, prompt, trains, ref })), ans: q.ans } });
    if (r && r.error) throw r.error;
    if (!r || !r.review || !Array.isArray(r.review.items)) throw { code: 'api', message: '評価の形がちがった' };
    patchDay(t, { quiz: { ...quizOf(t), review: r.review, reviewAt: Date.now() } });
    if (S.petQuiz) S.petQuiz = { ...S.petQuiz, busy: false }; render();
  } catch (e) { if (S.petQuiz) { S.petQuiz = { ...S.petQuiz, busy: false, err: petChatErrMsg(e) }; render(); } }
};
// おみやげの絵はがき：行った先の星座（日付から決まる星の並び）
function petPostcardSVG(place) {
  let h = 0; for (const c of place) h = (h * 131 + c.charCodeAt(0)) >>> 0;
  const pts = []; for (let i = 0; i < 6; i++) { h = (h * 1103515245 + 12345) >>> 0; const x = 20 + (h % 200); h = (h * 1103515245 + 12345) >>> 0; const y = 18 + (h % 84); pts.push([x, y]); }
  pts.sort((a, b) => a[0] - b[0]);
  return `<svg viewBox="0 0 240 130" width="100%" role="img"><rect x="1" y="1" width="238" height="128" rx="10" fill="#0b1030" stroke="currentColor" stroke-opacity=".35"/><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1.2"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="currentColor"/>`).join('')}<text x="14" y="122" fill="currentColor" font-size="11" opacity=".75">${esc(place)}</text></svg>`;
}

/* ── おはなし（Claude API・Haiku 5.5。サーバーの daylog-chat が Daylog を読んで答える） ──
   会話は petchat に1つずつ（{ role: user|assistant, text, at }）。両方の版で同じ会話が見える。前もっての指示は settings.chatPrompt */
const PET_CHAT_SEND = 16; // サーバーに渡す、これまでの会話の数
// ペットの文：**ことば** だけ太字にする（ほかは文字のまま）
const petRich = t => esc(t).split('\n').map(line => {
  const bold = x => x.replace(/\*\*([^*\n][^\n]*?)\*\*/g, '<b>$1</b>');
  const h = line.match(/^\s{0,3}#{1,4}\s+(.+)$/); if (h) return `<b class="pc-h">${h[1].replace(/\*\*/g, '')}</b>`;
  const li = line.match(/^(\s*)[-*・]\s+(.+)$/); if (li) return `${li[1]}・${bold(li[2])}`;
  return bold(line);
}).join('\n');
const petChatList = () => Object.entries(S.petchat || {}).map(([id, m]) => ({ id, ...m })).filter(m => m && m.text && (m.role === 'user' || m.role === 'assistant')).sort((a, b) => (a.at || 0) - (b.at || 0));
const PET_CHAT_ERR = {
  no_key: 'まだ話せない：サーバーに Claude の APIキーが入っていない。入れ方はチャットの Claude に聞いてね。',
  bad_key: 'APIキーが使えなかった（違うキー・消されたキー・期限切れ）。Claude Console でキーを作り直して、入れ直してほしい。',
  key_scope: 'APIキーにワークスペースが選ばれていない。Claude Console で「Default Workspace」を選んでキーを作り直して、入れ直してほしい。',
  no_credit: '前払いのクレジットがなくなった。Claude Console で足すと、また話せる（自動では引き落とされない）。',
  day_limit: '今日はたくさん話したので、また明日（使いすぎ防止の上限）。',
  busy: 'Claude が混んでいるみたい。少し待ってもう一度。',
  not_signed_in: 'ログインが切れた。開き直してほしい。',
};
const petChatErrMsg = e => { const c = (e && (e.code || (e.error && e.error.code))) || ''; return PET_CHAT_ERR[c] || `うまく届かなかった（${esc(String((e && (e.message || (e.error && e.error.message))) || c || 'つながらない')).slice(0, 80)}）。もう一度送ってみて。`; };
function petChatUseText() {
  const u = S.meta && S.meta.chatuse; const m = today().slice(0, 7);
  if (!u || u.month !== m) return '今月はまだ話していない';
  return `今月 ${u.calls || 0}回・約${Math.max(1, Math.round((u.usd || 0) * 150))}円（$${(u.usd || 0).toFixed(3)}、1ドル150円で計算）`;
}
function petChatHTML(st, name) {
  const list = petChatList().slice(-40);
  const msgs = list.map(m => `<div class="pc-m ${m.role === 'user' ? 'me' : 'pet'}"><div class="pc-b">${m.role === 'user' ? esc(m.text) : petRich(m.text)}</div><time>${hm(m.at)}</time></div>`).join('');
  const empty = !list.length ? `<div class="pc-empty">${esc(name)}に話しかけてみて。Daylog の記録を読んで答える。<br>例：「今週どうだった？」「最近ゲームしすぎ？」「先週のメモでいいアイデアあった？」</div>` : '';
  return `<div class="pr-chat">
    <div class="pc-log" id="pc-log" data-keep-scroll aria-live="polite">${empty}${msgs}${S.petChatBusy ? `<div class="pc-m pet"><div class="pc-b pc-wait"><span class="thinking">記録を見ながら考えている</span></div></div>` : ''}${S.petChatErr ? `<div class="pc-err" role="alert">${S.petChatErr}</div>` : ''}</div>
    <div class="pc-in"><input class="field grow" id="pet-chat-in" data-draft data-enter="petChatSend" maxlength="1000" placeholder="${esc(name)}に話しかける" value="${esc(draft('pet-chat-in'))}" aria-label="${esc(name)}に話しかける" autocomplete="off"><button class="btn primary" data-act="petChatSend" ${S.petChatBusy ? 'disabled' : ''}>送る</button></div>
    <div class="pc-foot"><span>${esc(petChatUseText())}</span><span class="spacer"></span>${list.length ? (S.petChatConfirm ? '<span>ぜんぶ消す？</span><button class="link" data-act="petChatClear" data-arg="yes">消す</button><button class="link" data-act="petChatClear" data-arg="no">やめる</button>' : '<button class="link" data-act="petChatClear">会話を消す</button>') : ''}</div>
    <p class="pr-note">答えは Claude（Haiku 5.5）が Daylog を読んで考える。読むだけで、記録は書きかえない。前もって伝えておくことは、設定の「ペットとの会話」で決められる。</p>
  </div>`;
}
const petChatScroll = (input) => requestAnimationFrame(() => { const l = $('#pc-log'); if (l) l.scrollTop = l.scrollHeight; const i = $('#pet-chat-in'); if (input && i) i.scrollIntoView({ block: 'nearest' }); });
// 設定：前もって伝えておくこと
function petChatSettingsHTML() {
  const cur = S.settings.chatPrompt || '';
  return `<h2 class="sec"><span>ペットとの会話</span></h2><div class="card settings"><div class="item" style="display:block"><div class="l">前もって伝えておくこと</div>
    <textarea class="field autosize" id="chat-prompt" data-draft rows="4" maxlength="12000" style="width:100%;margin-top:8px" placeholder="例：結論から短く。ぼくのことは「山浦」と呼んで。しんどい日はアドバイスより先に話を聞いて。根性論は言わない。">${esc(draft('chat-prompt', cur))}</textarea>
    <div class="row" style="margin-top:8px;gap:8px"><span class="faint" style="font-size:12px">${String(draft('chat-prompt', cur)).length}／12000字・${esc(petChatUseText())}・1日150回まで</span><span class="spacer"></span><button class="btn primary" data-act="petChatPromptSave">保存</button></div></div></div>`;
}

/* ── 操作 ── */
A.petTab = v => { S.petTab = v === 'chat' ? 'chat' : 'room'; render(); if (S.petTab === 'chat') petChatScroll(true); };
A.petChatSend = async () => {
  const text = String(draft('pet-chat-in')).trim(); if (!text || S.petChatBusy) return;
  if (typeof window.daylogChat !== 'function') { S.petChatErr = 'この画面からはまだ話せない。開き直してほしい。'; render(); return; }
  const mk = (role, t) => { const last = petChatList().slice(-1)[0]; const at = Math.max(Date.now(), last ? (last.at || 0) + 1 : 0); const id = 'c' + at.toString(36) + Math.random().toString(36).slice(2, 6); return { id, role, text: t, at }; };
  const um = mk('user', text.slice(0, 1000)); S.petchat = { ...S.petchat, [um.id]: um }; putDoc('petchat/' + um.id, { role: um.role, text: um.text, at: um.at });
  S.drafts['pet-chat-in'] = ''; S.petChatBusy = true; S.petChatErr = null; render(); petChatScroll(true);
  try {
    const hist = petChatList().slice(-PET_CHAT_SEND).map(m => ({ role: m.role, content: m.text }));
    const r = await window.daylogChat({ messages: hist });
    if (!r || r.error) throw (r && r.error) || { code: 'empty' };
    const am = mk('assistant', String(r.reply || '').slice(0, 6000)); S.petchat = { ...S.petchat, [am.id]: am }; putDoc('petchat/' + am.id, { role: am.role, text: am.text, at: am.at });
    if (r.used && r.used.monthUsd != null) { const m = today().slice(0, 7); const o = (S.meta && S.meta.chatuse && S.meta.chatuse.month === m) ? S.meta.chatuse : { month: m, calls: 0 }; S.meta = { ...S.meta, chatuse: { ...o, month: m, usd: r.used.monthUsd, calls: (o.calls || 0) + 1 } }; }
    S.petHop = Date.now();
  } catch (e) { S.petChatErr = petChatErrMsg(e); }
  finally { S.petChatBusy = false; render(); petChatScroll(true); }
};
A.petChatClear = v => {
  if (v === 'no') { S.petChatConfirm = false; render(); return; }
  if (v !== 'yes') { S.petChatConfirm = true; render(); return; }
  S.petChatConfirm = false; const ids = Object.keys(S.petchat || {}); S.petchat = {}; S.petChatErr = null;
  for (const id of ids) delDoc('petchat/' + id); render();
};
A.petChatPromptSave = () => { const v = String(draft('chat-prompt', S.settings.chatPrompt || '')).slice(0, 12000); patchSettings({ chatPrompt: v }); S.drafts['chat-prompt'] = v; toast('ペットへの指示を保存した。'); };

A.petOpen = () => { S.petOpen = true; S.petTalkN = 0; S.petRenaming = false; render(); };
A.petClose = () => { clearTimeout(S.petQuizT); S.petOpen = false; S.petRenaming = false; S.petQuiz = null; render(); };
A.petTalk = () => { S.petTalkN = (S.petTalkN || 0) + 1; S.petHop = Date.now(); render(); };
A.petFeed = k => {
  if (!PET_FOODS[k]) return; const st = petStats();
  if (!st || st.stage === 'egg' || petAsleep() || st.stock[k] < 1 || st.extraToday >= PET_EXTRA_MAX) return;
  const t = today(); const day = getDay(t); const x = day.pet || {}; const ex = { ...(x.extra || {}) }; ex[k] = (ex[k] || 0) + 1;
  patchDay(t, { pet: { ...x, seen: true, extra: ex } });
  S.petFx = { until: Date.now() + 2600, gains: { [k]: PET_EXTRA } }; S.petTalkN = 0; S.petPrevEat = null; setTimeout(render, 2700);
};
A.petName = () => {
  const v = String(draft('pet-name', (petDoc() || {}).name || '')).trim().slice(0, 12); if (!v) { toast('名前を入れてね。'); return; }
  S.pet.main = { ...petDoc(), name: v }; S.drafts['pet-name'] = ''; S.petRenaming = false; updDoc('pet/main', { name: v }); render();
};
A.petRename = () => { S.petRenaming = true; S.drafts['pet-name'] = (petDoc() || {}).name || ''; render(); };
A.petRenameCancel = () => { S.petRenaming = false; render(); };
A.petEvoSeen = () => { S.pet.main = { ...petDoc(), evoSeen: true }; updDoc('pet/main', { evoSeen: true }); render(); };
A.petTripSeen = () => { const p = petDoc(); if (!p || !p.trip) return; const trip = { ...p.trip, seen: true }; S.pet.main = { ...p, trip }; updDoc('pet/main', { trip }); render(); };
A.petLetterRead = id => { const m = S.petmail[id]; if (!m) return; S.petmail[id] = { ...m, read: true, readAt: Date.now() }; updDoc('petmail/' + id, { read: true, readAt: Date.now() }); render(); };
A.setPet = v => { patchSettings({ petHide: v === 'hide' }); };


/* ── ペットと作業の約束（2026-12-06）：起きる理由と、作業を始めるきっかけ。データの形は core.js の pwOf のところ
   ・作る：ペットの部屋（今日／明日）と、夜モードの「目標と約束」（明日）。1日1つまで
   ・時刻の30分前から60分後まで、今日の画面でペットが待っている。「はじめる」で今のタイマーが動く
   ・不調・休養の日は、ペットから「5分だけにする？」「今日はなしにする？」と聞く。なしは失敗にしない
   ・言葉は決まった文から。叱らない・「頑張れ」と言わない */
const PW_DONE_LINES = [
  m => `${m}、となりにいられてうれしかった。`,
  () => 'おわったね。いっしょの時間、ほしになったよ。',
  () => 'おつかれさま。ちょっと伸びしよ。',
  () => 'ぼく、そばで見てた。いい時間だった。',
  m => `${m}ぶんのほし、ひとつ増えた。`,
  () => 'いっしょにできたね。ぼく、うれしい。',
];
const PW_EARLY_LINES = [m => `${m}できた。ここまでで、ちゃんと守れたよ。`, () => 'とちゅうまででも、記録したらいっしょにやったうち。'];
const PW_RUN_LINES = ['となりにいるよ。', '（しっぽをゆらして見てる）', 'ぼくはここでまるくなってる。', '（しずかにとなりにすわってる）'];
function pwDoneLine(d, p, spentSec, early) {
  const n = hash('pw' + d); const m = tmMin(spentSec);
  if (early) return PW_EARLY_LINES[n % PW_EARLY_LINES.length](m);
  if (p && p.short) return `${m}、いっしょにできたね。それで十分。`;
  return PW_DONE_LINES[n % PW_DONE_LINES.length](m);
}
function pwWaitLine(d, p) {
  if (p.short) return `今日は${p.short}分だけ。となりにいるね。`;
  if (petSoft(d)) return '今日はしんどい日だね。5分だけにする？ なしにしてもいいよ。';
  const L = [`${hm(p.at)}の約束、まってたよ。いっしょにやろ。`, `${p.what ? esc(p.what) + '、' : ''}${p.min}分。となりにすわってるね。`, 'そろそろ時間。はじめる？'];
  return L[hash('pww' + d) % L.length];
}
// 今日の画面：ペットが待っている・作業中・まだ先（自分との約束の下に置く）
function pwCardHTML(d) {
  const ph = pwPhase(d); if (!ph) return '';
  const p = pwOf(d); const st = petOn() ? petStats() : null; const name = st ? petName(st) : 'ペット';
  const what = p.what ? `<span class="pw-what">${esc(p.what)}</span>` : '';
  const len = `${pwDurMin(p)}分${p.short ? `<span class="faint">（もとは${p.min}分）</span>` : ''}`;
  if (ph === 'soon') return `<button class="pw-soon" data-act="petOpen" aria-label="${hm(p.at)}から${pwDurMin(p)}分、${esc(name)}と作業する約束。押すとペットの部屋へ">${lu('heart', 14)}<span class="mono">${hm(p.at)}</span><span>${esc(name)}と作業 ${pwDurMin(p)}分</span>${p.what ? `<span class="pw-what">${esc(p.what)}</span>` : ''}</button>`;
  if (ph === 'run') {
    return `<section class="pw-card run" aria-label="${esc(name)}と作業中">${st ? `<span class="pw-pet">${petBodyHTML(st, 48)}</span>` : ''}<div class="pw-main"><div class="pw-say">作業中。${esc(name)}がとなりにいる。</div><div class="pw-meta">${what}<span>${len}</span></div></div><button class="btn sm" data-act="pwResume" data-arg="${d}">タイマーに戻る</button></section>`;
  }
  const soft = petSoft(d) && !p.short;
  return `<section class="pw-card wait${soft ? ' soft' : ''}" aria-label="${esc(name)}が作業の約束で待っている">${st ? `<button class="pw-pet" data-act="petOpen" aria-label="ペットの部屋へ">${petBodyHTML(st, 56)}</button>` : ''}<div class="pw-main"><div class="pw-say">${pwWaitLine(d, p)}</div><div class="pw-meta"><span class="mono">${hm(p.at)}</span><span>${len}</span>${what}</div>
    <div class="pw-acts">${soft ? `<button class="btn sm" data-act="pwShort" data-arg="${d}">5分だけにする</button><button class="btn ghost sm" data-act="pwSkip" data-arg="${d}">今日はなし</button>` : ''}<button class="btn primary sm" data-act="pwStart" data-arg="${d}">${lu('play', 14)}はじめる</button></div></div></section>`;
}
// タイマーの画面：作業中はペットが横に。終わったら一言
function pwTimerPetHTML() {
  if (!petOn()) return '';
  const st = petStats(); const p = pwOf(TM.pw);
  const line = TM.state === 'done' ? (TM.logged && p && p.say ? p.say : TM.early ? 'ここまでの分、記録に残す？' : '') : PW_RUN_LINES[Math.floor(Date.now() / 120000) % PW_RUN_LINES.length];
  return `<div class="pw-tm"><span class="pw-tm-pet">${petBodyHTML(st, 52)}</span>${line ? `<span class="pw-tm-say">${esc(line)}</span>` : ''}</div>`;
}
// 作る：ペットの部屋と夜モードで同じ形。S.pwForm = { d, min, where }
function pwDefaultTime(d) {
  if (d === today()) { const t = Date.now() + 15 * 6e4; const q = Math.ceil(t / (15 * 6e4)) * 15 * 6e4; return hm(q); }
  return clockFromMin(hmToMin(S.settings.wakeTime || '10:00') - 360 + 30);
}
function pwFormHTML(d, where, fixedDay) {
  const f = S.pwForm && S.pwForm.d === d && S.pwForm.where === where ? S.pwForm : { d, min: 25, where };
  const t = draft('pw-time', pwDefaultTime(d));
  const dayBtns = fixedDay ? '' : `<div class="seg pw-seg" role="group" aria-label="日">${[[today(), '今日'], [addDays(today(), 1), '明日']].map(([v, l]) => `<button data-act="pwFormDay" data-arg="${v}" aria-pressed="${d === v}">${l}</button>`).join('')}</div>`;
  return `<div class="pw-form" id="pw-form">${dayBtns}
    <div class="pw-row"><label class="pw-f">始める<input class="field" type="time" id="pw-time" data-draft value="${esc(t)}"></label>
    <div class="seg pw-seg" role="group" aria-label="長さ">${PW_MINS.map(m => `<button data-act="pwFormMin" data-arg="${d}|${where}|${m}" aria-pressed="${f.min === m}">${m}分</button>`).join('')}</div></div>
    <input class="field pw-whatin" id="pw-what" data-draft maxlength="40" placeholder="やること（なくてもいい）" value="${esc(draft('pw-what', ''))}" data-enter="pwSave" data-arg="${d}|${where}" autocomplete="off">
    <div class="row pw-row2">${where === 'pet' ? '<button class="btn ghost sm" data-act="pwFormClose">やめる</button>' : ''}<span class="spacer"></span><button class="btn primary sm" data-act="pwSave" data-arg="${d}|${where}">約束する</button></div></div>`;
}
const pwShortText = p => `${dayLabel(logicalDate(p.at))} ${hm(p.at)}から${pwDurMin(p)}分${p.what ? '・' + esc(p.what) : ''}`;
function pwPlacedHTML(d) {
  const p = pwOf(d); if (!p || p.state === 'skip') return '';
  const kept = pwKept(d); const can = p.state === 'wait';
  return `<div class="pw-placed">${lu('heart', 14)}<span>${pwShortText(p)}</span>${kept ? '<span class="pw-ok">守れた</span>' : ''}${can ? `<button class="link" data-act="pwDelete" data-arg="${d}" aria-label="この約束を消す">消す</button>` : ''}</div>`;
}
// ペットの部屋の「作業の約束」
function pwRoomHTML() {
  const t = today(), tm = addDays(t, 1);
  const placed = [t, tm].map(pwPlacedHTML).join('');
  const form = S.pwForm && S.pwForm.where === 'pet' ? pwFormHTML(S.pwForm.d, 'pet', false) : '';
  const free = [t, tm].some(d => !pwOf(d) || pwOf(d).state === 'skip');
  return `<div class="pw-room"><div class="pr-h">いっしょに作業する約束<span>決めた時間にペットが待っている</span></div>${placed}${form || (free ? `<button class="btn sm pw-new" data-act="pwFormOpen">${lu('plus', 14)}約束をつくる</button>` : '')}</div>`;
}
// 夜モードの「目標と約束」：明日の作業の約束
function pwNightHTML(d) {
  const p = pwOf(d);
  if (p && p.state !== 'skip') return pwPlacedHTML(d);
  return pwFormHTML(d, 'night', true);
}
A.pwFormOpen = () => { const t = today(); const d = pwOf(t) && pwOf(t).state !== 'skip' ? addDays(t, 1) : t; S.pwForm = { d, min: 25, where: 'pet' }; delete S.drafts['pw-time']; delete S.drafts['pw-what']; render(); };
A.pwFormClose = () => { S.pwForm = null; render(); };
A.pwFormDay = d => { S.pwForm = { ...(S.pwForm || { min: 25, where: 'pet' }), d }; delete S.drafts['pw-time']; render(); };
A.pwFormMin = arg => { const [d, where, m] = String(arg).split('|'); S.pwForm = { ...(S.pwForm && S.pwForm.d === d && S.pwForm.where === where ? S.pwForm : {}), d, where, min: Number(m) }; render(); };
A.pwSave = arg => {
  const [d, where] = String(arg).split('|');
  const cur = pwOf(d); if (cur && cur.state !== 'skip') { toast('その日はもう約束がある。'); return; }
  const f = S.pwForm && S.pwForm.d === d && S.pwForm.where === where ? S.pwForm : { min: 25 };
  const time = String(draft('pw-time', pwDefaultTime(d)));
  if (!/^\d{2}:\d{2}$/.test(time)) { shake($('#pw-time')); return; }
  const at = slotDate(d, time).getTime();
  if (at < Date.now() - 6e4) { shake($('#pw-time')); toast('その時刻はもう過ぎている。'); return; }
  const what = String(draft('pw-what', '')).trim().slice(0, 40);
  patchDay(d, { pw: { id: uid(), at, min: PW_MINS.includes(f.min) ? f.min : 25, what, madeAt: Date.now(), from: where === 'night' ? 'night' : 'pet', state: 'wait' } });
  S.pwForm = null; delete S.drafts['pw-time']; delete S.drafts['pw-what'];
  toast(`${hm(at)}に待ってるね。`);
};
A.pwDelete = d => { const p = pwOf(d); if (!p || p.state !== 'wait') return; patchDay(d, { pw: null }); };
A.pwShort = d => { const p = pwOf(d); if (!p || p.state !== 'wait') return; patchDay(d, { pw: { ...p, short: 5 } }); };
// 今日はなし：失敗ではない。責める言葉も、守れなかった印も出さない
A.pwSkip = d => { const p = pwOf(d); if (!p || p.state !== 'wait') return; patchDay(d, { pw: { ...p, state: 'skip', skipAt: Date.now() } }); toast('わかった。今日はなし。また明日ね。'); };
A.pwStart = d => {
  const p = pwOf(d); if (!p || p.state !== 'wait') return;
  if (TM.state === 'run' || TM.state === 'pause') { toast('タイマーが動いている。止めてからはじめてね。'); return; }
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC && !tmAudio) tmAudio = new AC(); if (tmAudio && tmAudio.state === 'suspended') tmAudio.resume(); } catch (_) {}
  const dur = pwDurMin(p) * 60;
  Object.assign(TM, { state: 'run', dur, purpose: pwPurpose(p), endAt: Date.now() + dur * 1000, left: 0, spent: 0, early: false, logged: false, pw: d });
  patchDay(d, { pw: { ...p, state: 'run', startAt: Date.now(), tm: null } });
  S.petOpen = false; S.timerOpen = true; tmSave(); tmRun(); render();
};
// 記録に残したとき（タイマーの ✓／最後まで終わったときの自動）。守れた
function pwLogged(d, entryId, spentSec, early) {
  const p = pwOf(d); if (!p) return;
  patchDay(d, { pw: { ...p, state: 'done', doneAt: Date.now(), spent: Math.round(spentSec), entryId, say: pwDoneLine(d, p, spentSec, early), tm: null } });
}
/* タイマーの状態を、その日の記録（pw.tm）にも置く。端末の保存場所が消えても（claude.ai 版の開き直し・ほかの端末）戻れるように
   pw.tm = { state: 'run'|'pause'|'done', endAt, left, dur, spent, early } */
let pwTmSynced = '';
function pwTmSync() {
  if (!TM.pw || TM.logged || !['run', 'pause', 'done'].includes(TM.state) || !canWrite()) return;
  const p = pwOf(TM.pw); if (!p || p.state !== 'run') return;
  const tm = { state: TM.state, endAt: TM.state === 'run' ? Math.round(TM.endAt) : 0, left: TM.state === 'pause' ? Math.round(TM.left) : 0, dur: TM.dur, spent: Math.round(TM.spent || 0), early: !!TM.early };
  const key = TM.pw + JSON.stringify(tm); if (key === pwTmSynced || JSON.stringify(p.tm || null) === JSON.stringify(tm)) { pwTmSynced = key; return; }
  pwTmSynced = key; patchDay(TM.pw, { pw: { ...p, tm } });
}
// タイマーに戻る：この端末のタイマーが空なら、記録（pw.tm）から作り直す
A.pwResume = d => {
  const p = pwOf(d); if (!p || p.state !== 'run') return;
  if (TM.pw === d && TM.state !== 'idle') { A.timerOpen(); return; }
  if (TM.state === 'run' || TM.state === 'pause') { toast('ほかのタイマーが動いている。止めてから戻ってね。'); return; }
  const t = p.tm || {}; const dur = Number(t.dur) || pwDurMin(p) * 60;
  let st;
  if (t.state === 'run' && Number(t.endAt)) st = { state: 'run', endAt: Number(t.endAt), left: 0 };
  else if (t.state === 'pause') st = { state: 'pause', left: Number(t.left) || dur };
  else if (t.state === 'done') st = { state: 'done', left: 0 };
  else st = { state: 'pause', left: dur }; // 途中の時間が残っていない（前の版で始めた分）：止めたところから。再開か✕を選べる
  Object.assign(TM, { dur, purpose: pwPurpose(p), spent: Number(t.spent) || 0, early: !!t.early, logged: false, pw: d }, st);
  S.petOpen = false; S.timerOpen = true; tmSave(); if (TM.state === 'run') tmRun(); render(); tmWake();
};
