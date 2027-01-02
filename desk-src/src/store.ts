// PC画面の状態：スペース（それぞれに分割したパネルの木）・閉じたタブ・最近の項目・ピン留め（端末に保存）と、サイドバー（端末だけの見た目）
// 開いているという情報だけを持つ。記録の中身（Daylog のデータ）はここに入れない。タブ・パネル・スペースを閉じても記録は消えない
import { useEffect, useReducer } from 'react';
import { isItem, type ItemId } from './items';

export interface Tab { tid: string; item: ItemId; pinned?: boolean }
export interface Leaf { k: 'leaf'; id: string; tabs: Tab[]; active: string | null }
// dir 'h' = 横に並べる（左右）、'v' = 縦に並べる（上下）。sizes は割合（合計 1）
export interface Split { k: 'split'; id: string; dir: 'h' | 'v'; sizes: number[]; kids: Node[] }
export type Node = Leaf | Split;
export interface Ws { id: string; name: string; root: Node; focus: string }
export interface Recent { item: ItemId; at: number }
export interface Desk { v: 2; wss: Ws[]; cur: string; closed: Tab[]; recent: Recent[]; favs: ItemId[] }
export interface Ui { sideOpen: boolean; sideW: number }

export const DESK_KEY = 'daylog-desk-v2';
const OLD_KEY = 'daylog-desk-v1';
export const UI_KEY = 'daylog-desk-ui';
export const SIDE_MIN = 200, SIDE_MAX = 400, SIDE_DEF = 248;
export const PANEL_MIN = 0.12; // パネルの最小の割合
const CLOSED_MAX = 20, RECENT_MAX = 30, WS_MAX = 20, NAME_MAX = 40;

let seq = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

const newLeaf = (tabs: Tab[] = [], active: string | null = tabs[0]?.tid ?? null): Leaf => ({ k: 'leaf', id: uid('p'), tabs, active });
const newWs = (name: string, tabs: Tab[] = []): Ws => { const l = newLeaf(tabs); return { id: uid('w'), name, root: l, focus: l.id }; };

/* ───── 木の道具 ───── */
export const leaves = (n: Node): Leaf[] => (n.k === 'leaf' ? [n] : n.kids.flatMap(leaves));
export const findLeaf = (n: Node, id: string) => leaves(n).find(l => l.id === id);
export const leafOfTab = (n: Node, tid: string) => leaves(n).find(l => l.tabs.some(t => t.tid === tid));
const mapNode = (n: Node, f: (l: Leaf) => Node): Node => (n.k === 'leaf' ? f(n) : { ...n, kids: n.kids.map(k => mapNode(k, f)) });
const setLeaf = (n: Node, id: string, f: (l: Leaf) => Leaf) => mapNode(n, l => (l.id === id ? f(l) : l));

// パネルを1つ取り除き、1つだけになった分割はほどく。大きさは隣に渡す
function removeLeaf(n: Node, id: string): Node | null {
  if (n.k === 'leaf') return n.id === id ? null : n;
  const kids: Node[] = []; const sizes: number[] = []; let carry = 0;
  n.kids.forEach((k, i) => {
    const r = removeLeaf(k, id);
    if (r) { kids.push(r); sizes.push(n.sizes[i] + carry); carry = 0; }
    else if (sizes.length) sizes[sizes.length - 1] += n.sizes[i];
    else carry += n.sizes[i];
  });
  if (!kids.length) return null;
  if (kids.length === 1) return kids[0];
  const sum = sizes.reduce((a, b) => a + b, 0) || 1;
  return { ...n, kids, sizes: sizes.map(s => s / sum) };
}
// target の横（dir）に leaf を足す。親が同じ向きなら並びに入れ、違えば target を分割にする
function insertBeside(n: Node, target: string, leaf: Leaf, dir: 'h' | 'v', before: boolean): Node {
  if (n.k === 'leaf') {
    if (n.id !== target) return n;
    return { k: 'split', id: uid('s'), dir, sizes: [0.5, 0.5], kids: before ? [leaf, n] : [n, leaf] };
  }
  const i = n.kids.findIndex(k => k.k === 'leaf' && k.id === target);
  if (i >= 0 && n.dir === dir) {
    const kids = [...n.kids]; const sizes = [...n.sizes]; const half = sizes[i] / 2;
    sizes[i] = half; kids.splice(before ? i : i + 1, 0, leaf); sizes.splice(before ? i : i + 1, 0, half);
    return { ...n, kids, sizes };
  }
  return { ...n, kids: n.kids.map(k => insertBeside(k, target, leaf, dir, before)) };
}
function setSizes(n: Node, id: string, sizes: number[]): Node {
  if (n.k === 'leaf') return n;
  if (n.id === id && sizes.length === n.kids.length) return { ...n, sizes };
  return { ...n, kids: n.kids.map(k => setSizes(k, id, sizes)) };
}

/* ───── 読み書き ───── */
function read<T>(key: string): T | null { try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : null; } catch { return null; } }
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 保存できなくても画面は動かす */ } }

const okTab = (t: unknown): t is Tab => !!t && typeof (t as Tab).tid === 'string' && isItem((t as Tab).item);
const ordered = (tabs: Tab[]) => [...tabs.filter(t => t.pinned), ...tabs.filter(t => !t.pinned)];

// 壊れた保存や、もうない項目が入っていても起動できるように整える
function cleanNode(n: unknown, seen: Set<string>, depth = 0): Node | null {
  if (!n || typeof n !== 'object' || depth > 12) return null;
  const x = n as Node;
  if (x.k === 'leaf') {
    const tabs = Array.isArray(x.tabs) ? x.tabs.filter(okTab).filter(t => !seen.has(t.tid) && (seen.add(t.tid), true)) : [];
    return { k: 'leaf', id: typeof x.id === 'string' ? x.id : uid('p'), tabs: ordered(tabs), active: tabs.some(t => t.tid === x.active) ? x.active : tabs[0]?.tid ?? null };
  }
  if (x.k === 'split' && Array.isArray(x.kids)) {
    const pairs = x.kids.map((k, i) => [cleanNode(k, seen, depth + 1), Number(x.sizes?.[i]) || 0] as const).filter(([k]) => k) as [Node, number][];
    if (!pairs.length) return null;
    if (pairs.length === 1) return pairs[0][0];
    const sum = pairs.reduce((a, [, s]) => a + Math.max(s, 0), 0);
    return { k: 'split', id: typeof x.id === 'string' ? x.id : uid('s'), dir: x.dir === 'v' ? 'v' : 'h', kids: pairs.map(p => p[0]), sizes: pairs.map(([, s]) => (sum > 0 ? Math.max(s, 0) / sum : 1 / pairs.length)) };
  }
  return null;
}
// 空のパネルは、それしかないとき以外は取り除く
function dropEmpty(root: Node): Node {
  let r: Node = root;
  for (const l of leaves(root)) if (!l.tabs.length && leaves(r).length > 1) r = removeLeaf(r, l.id) ?? r;
  return r;
}
export function clean(d: Partial<Desk> | null): Desk {
  if (!d || d.v !== 2 || !Array.isArray(d.wss)) return fresh();
  const seen = new Set<string>();
  const wss: Ws[] = d.wss.slice(0, WS_MAX).map((w, i) => {
    const root = dropEmpty(cleanNode(w?.root, seen) ?? newLeaf());
    const ls = leaves(root);
    return { id: typeof w?.id === 'string' ? w.id : uid('w'), name: typeof w?.name === 'string' && w.name.trim() ? w.name.replace(/^ワークスペース( \d+)$/, 'スペース$1').slice(0, NAME_MAX) : `スペース ${i + 1}`, root, focus: ls.some(l => l.id === w?.focus) ? w.focus : ls[0].id };
  });
  if (!wss.length) return fresh();
  return {
    v: 2, wss, cur: wss.some(w => w.id === d.cur) ? (d.cur as string) : wss[0].id,
    closed: Array.isArray(d.closed) ? d.closed.filter(okTab).slice(0, CLOSED_MAX) : [],
    recent: Array.isArray(d.recent) ? d.recent.filter(r => r && isItem(r.item) && typeof r.at === 'number').slice(0, RECENT_MAX) : [],
    favs: Array.isArray(d.favs) ? [...new Set(d.favs.filter(isItem))] : [],
  };
}
const fresh = (): Desk => { const w = newWs('メイン'); return { v: 2, wss: [w], cur: w.id, closed: [], recent: [], favs: [] }; };
export const isFresh = (d: Desk) => d.wss.length === 1 && leaves(d.wss[0].root).every(l => !l.tabs.length) && !d.closed.length && !d.recent.length;

// Phase 1 の保存（タブが1列）を、スペース1つ・パネル1つに移す
interface DeskV1 { v: 1; tabs: Tab[]; active: string | null; closed: Tab[]; recent: Recent[]; favs: ItemId[] }
export function fromV1(o: DeskV1 | null): Desk | null {
  if (!o || o.v !== 1) return null;
  const tabs = Array.isArray(o.tabs) ? o.tabs.filter(okTab) : [];
  const l = newLeaf(tabs, tabs.some(t => t.tid === o.active) ? o.active : tabs[0]?.tid ?? null);
  const w: Ws = { id: uid('w'), name: 'メイン', root: l, focus: l.id };
  return clean({ v: 2, wss: [w], cur: w.id, closed: o.closed, recent: o.recent, favs: o.favs });
}
export function loadDesk(): Desk {
  const v2 = read<Desk>(DESK_KEY);
  if (v2) return clean(v2);
  return fromV1(read<DeskV1>(OLD_KEY)) ?? fresh();
}
export function loadUi(): Ui {
  const u = read<Ui>(UI_KEY);
  const w = u && typeof u.sideW === 'number' ? u.sideW : SIDE_DEF;
  return { sideOpen: u ? u.sideOpen !== false : true, sideW: Math.min(SIDE_MAX, Math.max(SIDE_MIN, w)) };
}

/* ───── 操作 ───── */
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type Act =
  | { t: 'open'; item: ItemId; newTab?: boolean }
  | { t: 'activate'; tid: string }
  | { t: 'close'; tid: string }
  | { t: 'closeOthers'; tid: string }
  | { t: 'closeRight'; tid: string }
  | { t: 'move'; tid: string; leaf: string; to: number }
  | { t: 'moveSplit'; tid: string; leaf: string; side: Side }
  | { t: 'split'; tid: string; dir: 'h' | 'v' }
  | { t: 'openSplit'; item: ItemId }
  | { t: 'resize'; id: string; sizes: number[] }
  | { t: 'focus'; leaf: string }
  | { t: 'focusNth'; n: number }
  | { t: 'closeLeaf'; leaf: string }
  | { t: 'pin'; tid: string }
  | { t: 'duplicate'; tid: string }
  | { t: 'restore' }
  | { t: 'navigated'; tid: string; item: ItemId }
  | { t: 'cycle'; dir: 1 | -1 }
  | { t: 'wsNew'; name?: string }
  | { t: 'wsSwitch'; id: string }
  | { t: 'wsRename'; id: string; name: string }
  | { t: 'wsDelete'; id: string }
  | { t: 'wsDup'; id: string }
  | { t: 'wsCycle'; dir: 1 | -1 }
  | { t: 'recentRemove'; item: ItemId }
  | { t: 'recentClear' }
  | { t: 'fav'; item: ItemId };

const touch = (recent: Recent[], item: ItemId): Recent[] => [{ item, at: Date.now() }, ...recent.filter(r => r.item !== item)].slice(0, RECENT_MAX);
export const curWs = (d: Desk) => d.wss.find(w => w.id === d.cur) ?? d.wss[0];
const putWs = (d: Desk, w: Ws): Desk => ({ ...d, wss: d.wss.map(x => (x.id === w.id ? w : x)) });
// 今のスペースの中のタブを探す
const locate = (d: Desk, tid: string) => { const w = curWs(d); const l = leafOfTab(w.root, tid); return l ? { w, l, tab: l.tabs.find(t => t.tid === tid)! } : null; };

// タブを取り除く（空になったパネルは、ほかにパネルがあれば閉じる）。閉じたタブに積むかは keep
function takeTabs(w: Ws, leafId: string, drop: (t: Tab, i: number) => boolean, keepEmpty = false): { w: Ws; gone: Tab[] } {
  const l = findLeaf(w.root, leafId); if (!l) return { w, gone: [] };
  const gone = l.tabs.filter((t, i) => drop(t, i));
  if (!gone.length) return { w, gone };
  const tabs = l.tabs.filter(t => !gone.includes(t));
  let active = l.active;
  if (!tabs.some(t => t.tid === active)) {
    const i = l.tabs.findIndex(t => t.tid === l.active);
    active = (tabs[Math.min(Math.max(i, 0), tabs.length - 1)] ?? null)?.tid ?? null;
  }
  let root = setLeaf(w.root, leafId, x => ({ ...x, tabs, active }));
  let focus = w.focus;
  if (!tabs.length && !keepEmpty && leaves(root).length > 1) {
    const all = leaves(root); const i = all.findIndex(x => x.id === leafId);
    root = removeLeaf(root, leafId) ?? root;
    if (focus === leafId) { const rest = leaves(root); focus = (rest[Math.max(0, i - 1)] ?? rest[0]).id; }
  }
  return { w: { ...w, root, focus }, gone };
}
const closeTabs = (d: Desk, leafId: string, drop: (t: Tab, i: number) => boolean): Desk => {
  const { w, gone } = takeTabs(curWs(d), leafId, (t, i) => !t.pinned && drop(t, i));
  return gone.length ? { ...putWs(d, w), closed: [...gone.reverse(), ...d.closed].slice(0, CLOSED_MAX) } : d;
};
const addTab = (w: Ws, leafId: string, tab: Tab, at?: number): Ws => {
  const root = setLeaf(w.root, leafId, l => {
    const tabs = [...l.tabs];
    const i = at ?? (l.tabs.findIndex(t => t.tid === l.active) + 1 || tabs.length);
    tabs.splice(Math.max(0, Math.min(tabs.length, i)), 0, tab);
    return { ...l, tabs: ordered(tabs), active: tab.tid };
  });
  return { ...w, root, focus: leafId };
};

export function reduce(d: Desk, a: Act): Desk {
  const w = curWs(d);
  switch (a.t) {
    case 'open': {
      if (!a.newTab) {
        const f = findLeaf(w.root, w.focus);
        // まず選んでいるパネル、なければほかのパネルに同じものがあればそこへ
        const inFocus = f?.tabs.find(t => t.item === a.item);
        const hit = inFocus ? { l: f!, t: inFocus } : leaves(w.root).flatMap(l => l.tabs.map(t => ({ l, t }))).find(x => x.t.item === a.item);
        if (hit) return { ...putWs(d, { ...w, focus: hit.l.id, root: setLeaf(w.root, hit.l.id, l => ({ ...l, active: hit.t.tid })) }), recent: touch(d.recent, a.item) };
      }
      const target = findLeaf(w.root, w.focus) ?? leaves(w.root)[0];
      return { ...putWs(d, addTab(w, target.id, { tid: uid('t'), item: a.item })), recent: touch(d.recent, a.item) };
    }
    case 'activate': {
      const x = locate(d, a.tid); if (!x) return d;
      return { ...putWs(d, { ...w, focus: x.l.id, root: setLeaf(w.root, x.l.id, l => ({ ...l, active: a.tid })) }), recent: touch(d.recent, x.tab.item) };
    }
    case 'close': { const x = locate(d, a.tid); return x ? closeTabs(d, x.l.id, t => t.tid === a.tid) : d; }
    case 'closeOthers': { const x = locate(d, a.tid); return x ? closeTabs(d, x.l.id, t => t.tid !== a.tid) : d; }
    case 'closeRight': { const x = locate(d, a.tid); if (!x) return d; const i = x.l.tabs.findIndex(t => t.tid === a.tid); return closeTabs(d, x.l.id, (_t, j) => j > i); }
    case 'move': {
      const x = locate(d, a.tid); if (!x || !findLeaf(w.root, a.leaf)) return d;
      if (x.l.id === a.leaf) {
        const tabs = [...x.l.tabs]; const from = tabs.findIndex(t => t.tid === a.tid); const [t] = tabs.splice(from, 1);
        tabs.splice(Math.max(0, Math.min(tabs.length, a.to > from ? a.to - 1 : a.to)), 0, t);
        return putWs(d, { ...w, focus: a.leaf, root: setLeaf(w.root, a.leaf, l => ({ ...l, tabs: ordered(tabs), active: a.tid })) });
      }
      // 別のパネルへ：先に入れてから抜く（抜いて空になったパネルは閉じる）
      let nw = addTab(w, a.leaf, x.tab, a.to);
      nw = takeTabs(nw, x.l.id, t => t === x.tab).w;
      return putWs(d, { ...nw, focus: a.leaf });
    }
    case 'moveSplit': {
      const x = locate(d, a.tid); if (!x || !findLeaf(w.root, a.leaf)) return d;
      if (x.l.id === a.leaf && x.l.tabs.length === 1) return d; // 自分だけのパネルの横に自分を出しても変わらない
      const leaf = newLeaf([x.tab]);
      const dir = a.side === 'left' || a.side === 'right' ? 'h' : 'v';
      let nw: Ws = { ...w, root: insertBeside(w.root, a.leaf, leaf, dir, a.side === 'left' || a.side === 'top') };
      nw = takeTabs(nw, x.l.id, t => t === x.tab).w;
      return putWs(d, { ...nw, focus: leaf.id });
    }
    case 'split': {
      // 右／下に分割：選んだタブを新しいパネルにもう1つ開く（元のタブは残す）
      const x = locate(d, a.tid); if (!x) return d;
      const leaf = newLeaf([{ tid: uid('t'), item: x.tab.item }]);
      return putWs(d, { ...w, root: insertBeside(w.root, x.l.id, leaf, a.dir, false), focus: leaf.id });
    }
    case 'openSplit': {
      // 選んでいるパネルの右に、新しいパネルで開く（ノートのリンクの Ctrl+Shift+クリック）
      const f = findLeaf(w.root, w.focus) ?? leaves(w.root)[0];
      const leaf = newLeaf([{ tid: uid('t'), item: a.item }]);
      return { ...putWs(d, { ...w, root: insertBeside(w.root, f.id, leaf, 'h', false), focus: leaf.id }), recent: touch(d.recent, a.item) };
    }
    case 'resize': {
      if (a.sizes.some(s => !(s >= PANEL_MIN - 1e-6))) return d;
      const sum = a.sizes.reduce((p, s) => p + s, 0);
      return putWs(d, { ...w, root: setSizes(w.root, a.id, a.sizes.map(s => s / sum)) });
    }
    case 'focus': return findLeaf(w.root, a.leaf) && w.focus !== a.leaf ? putWs(d, { ...w, focus: a.leaf }) : d;
    case 'focusNth': { const l = leaves(w.root)[a.n]; return l ? reduce(d, { t: 'focus', leaf: l.id }) : d; }
    case 'closeLeaf': {
      const l = findLeaf(w.root, a.leaf); if (!l) return d;
      if (leaves(w.root).length === 1) return closeTabs(d, l.id, () => true);
      // 固定したタブがあっても、パネルごと閉じるときは一緒に閉じる（閉じたタブから戻せる）
      const { w: nw, gone } = takeTabs(w, l.id, () => true);
      return { ...putWs(d, nw), closed: [...gone.reverse().map(t => ({ ...t, pinned: false })), ...d.closed].slice(0, CLOSED_MAX) };
    }
    case 'pin': {
      const x = locate(d, a.tid); if (!x) return d;
      return putWs(d, { ...w, root: setLeaf(w.root, x.l.id, l => ({ ...l, tabs: ordered(l.tabs.map(t => (t.tid === a.tid ? { ...t, pinned: !t.pinned } : t))) })) });
    }
    case 'duplicate': {
      const x = locate(d, a.tid); if (!x) return d;
      const i = x.l.tabs.findIndex(t => t.tid === a.tid);
      return putWs(d, addTab(w, x.l.id, { tid: uid('t'), item: x.tab.item }, i + 1));
    }
    case 'restore': {
      const [t, ...rest] = d.closed; if (!t) return d;
      const target = findLeaf(w.root, w.focus) ?? leaves(w.root)[0];
      const tab = { ...t, tid: uid('t'), pinned: false };
      return { ...putWs(d, addTab(w, target.id, tab, target.tabs.length)), closed: rest, recent: touch(d.recent, tab.item) };
    }
    case 'navigated': {
      // パネルの中で画面が変わった（どのスペースのタブでも）
      let changed = false; let item: ItemId | null = null; let isActive = false;
      const wss = d.wss.map(ws => {
        const l = leafOfTab(ws.root, a.tid); if (!l) return ws;
        const t = l.tabs.find(x => x.tid === a.tid)!; if (t.item === a.item) return ws;
        changed = true; item = a.item; isActive = ws.id === d.cur && ws.focus === l.id && l.active === a.tid;
        return { ...ws, root: setLeaf(ws.root, l.id, x => ({ ...x, tabs: x.tabs.map(y => (y.tid === a.tid ? { ...y, item: a.item } : y)) })) };
      });
      return changed ? { ...d, wss, recent: isActive && item ? touch(d.recent, item) : d.recent } : d;
    }
    case 'cycle': {
      const l = findLeaf(w.root, w.focus); if (!l || l.tabs.length < 2) return d;
      const i = l.tabs.findIndex(t => t.tid === l.active);
      return reduce(d, { t: 'activate', tid: l.tabs[(i + a.dir + l.tabs.length) % l.tabs.length].tid });
    }
    case 'wsNew': {
      if (d.wss.length >= WS_MAX) return d;
      let n = d.wss.length + 1; const names = new Set(d.wss.map(x => x.name));
      while (names.has(`スペース ${n}`)) n++;
      const nw = newWs((a.name ?? '').trim().slice(0, NAME_MAX) || `スペース ${n}`, [{ tid: uid('t'), item: 'view:today' }]);
      return { ...d, wss: [...d.wss, nw], cur: nw.id };
    }
    case 'wsSwitch': return d.wss.some(x => x.id === a.id) ? { ...d, cur: a.id } : d;
    case 'wsRename': { const name = a.name.trim().slice(0, NAME_MAX); return name ? { ...d, wss: d.wss.map(x => (x.id === a.id ? { ...x, name } : x)) } : d; }
    case 'wsDelete': {
      if (d.wss.length < 2) return d;
      const i = d.wss.findIndex(x => x.id === a.id); if (i < 0) return d;
      const wss = d.wss.filter(x => x.id !== a.id);
      return { ...d, wss, cur: d.cur === a.id ? wss[Math.max(0, i - 1)].id : d.cur };
    }
    case 'wsDup': {
      const src = d.wss.find(x => x.id === a.id); if (!src || d.wss.length >= WS_MAX) return d;
      // 木をまるごと写す（パネル・タブの id は新しくする）
      const ids = new Map<string, string>();
      const copy = (n: Node): Node => n.k === 'leaf'
        ? (() => { const id = uid('p'); ids.set(n.id, id); const tabs = n.tabs.map(t => ({ ...t, tid: uid('t') })); const ai = n.tabs.findIndex(t => t.tid === n.active); return { k: 'leaf', id, tabs, active: tabs[ai]?.tid ?? tabs[0]?.tid ?? null }; })()
        : { ...n, id: uid('s'), kids: n.kids.map(copy) };
      const root = copy(src.root);
      const nw: Ws = { id: uid('w'), name: `${src.name} のコピー`.slice(0, NAME_MAX), root, focus: ids.get(src.focus) ?? leaves(root)[0].id };
      const i = d.wss.indexOf(src); const wss = [...d.wss]; wss.splice(i + 1, 0, nw);
      return { ...d, wss, cur: nw.id };
    }
    case 'wsCycle': {
      if (d.wss.length < 2) return d;
      const i = d.wss.findIndex(x => x.id === d.cur);
      return { ...d, cur: d.wss[(i + a.dir + d.wss.length) % d.wss.length].id };
    }
    case 'recentRemove': return { ...d, recent: d.recent.filter(r => r.item !== a.item) };
    case 'recentClear': return { ...d, recent: [] };
    case 'fav': return { ...d, favs: d.favs.includes(a.item) ? d.favs.filter(f => f !== a.item) : [...d.favs, a.item] };
  }
}

export function useDesk() {
  const [desk, dispatch] = useReducer(reduce, undefined, loadDesk);
  useEffect(() => { write(DESK_KEY, desk); }, [desk]);
  return [desk, dispatch] as const;
}
export function saveUi(u: Ui) { write(UI_KEY, u); }
