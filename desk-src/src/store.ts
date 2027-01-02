// PC画面の状態：タブ・閉じたタブ・最近の項目・ピン留め（端末に保存）と、サイドバー（端末だけの見た目）
// 開いているという情報だけを持つ。記録の中身（Daylog のデータ）はここに入れない。タブを閉じても記録は消えない
import { useEffect, useReducer } from 'react';
import { isItem, type ItemId } from './items';

export interface Tab { tid: string; item: ItemId; pinned?: boolean }
export interface Recent { item: ItemId; at: number }
export interface Desk { v: 1; tabs: Tab[]; active: string | null; closed: Tab[]; recent: Recent[]; favs: ItemId[] }
export interface Ui { sideOpen: boolean; sideW: number }

export const DESK_KEY = 'daylog-desk-v1';
export const UI_KEY = 'daylog-desk-ui';
export const SIDE_MIN = 200, SIDE_MAX = 400, SIDE_DEF = 248, SIDE_COMPACT = 64;
const CLOSED_MAX = 20, RECENT_MAX = 30;

let seq = 0;
const newTid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

export const EMPTY: Desk = { v: 1, tabs: [], active: null, closed: [], recent: [], favs: [] };

function read<T>(key: string): T | null { try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : null; } catch { return null; } }
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 保存できなくても画面は動かす */ } }

// 壊れた保存や、もうない項目が入っていても起動できるように整える
export function clean(d: Partial<Desk> | null): Desk {
  if (!d || d.v !== 1) return { ...EMPTY };
  const okTab = (t: unknown): t is Tab => !!t && typeof (t as Tab).tid === 'string' && isItem((t as Tab).item);
  const tabs = Array.isArray(d.tabs) ? d.tabs.filter(okTab) : [];
  const active = tabs.some(t => t.tid === d.active) ? (d.active as string) : tabs[0]?.tid ?? null;
  return {
    v: 1, tabs, active,
    closed: Array.isArray(d.closed) ? d.closed.filter(okTab).slice(0, CLOSED_MAX) : [],
    recent: Array.isArray(d.recent) ? d.recent.filter(r => r && isItem(r.item) && typeof r.at === 'number').slice(0, RECENT_MAX) : [],
    favs: Array.isArray(d.favs) ? [...new Set(d.favs.filter(isItem))] : [],
  };
}
export const loadDesk = () => clean(read<Desk>(DESK_KEY));
export function loadUi(): Ui {
  const u = read<Ui>(UI_KEY);
  const w = u && typeof u.sideW === 'number' ? u.sideW : SIDE_DEF;
  return { sideOpen: u ? u.sideOpen !== false : true, sideW: Math.min(SIDE_MAX, Math.max(SIDE_MIN, w)) };
}

export type Act =
  | { t: 'open'; item: ItemId; newTab?: boolean }
  | { t: 'activate'; tid: string }
  | { t: 'close'; tid: string }
  | { t: 'closeOthers'; tid: string }
  | { t: 'closeRight'; tid: string }
  | { t: 'move'; tid: string; to: number }
  | { t: 'pin'; tid: string }
  | { t: 'duplicate'; tid: string }
  | { t: 'restore' }
  | { t: 'navigated'; tid: string; item: ItemId }
  | { t: 'cycle'; dir: 1 | -1 }
  | { t: 'recentRemove'; item: ItemId }
  | { t: 'recentClear' }
  | { t: 'fav'; item: ItemId };

const touch = (recent: Recent[], item: ItemId): Recent[] => [{ item, at: Date.now() }, ...recent.filter(r => r.item !== item)].slice(0, RECENT_MAX);

// 固定したタブは先頭にまとめる（並べかえても固定の列と通常の列はまたがない）
const ordered = (tabs: Tab[]) => [...tabs.filter(t => t.pinned), ...tabs.filter(t => !t.pinned)];

function closeMany(d: Desk, drop: (t: Tab, i: number) => boolean): Desk {
  const gone = d.tabs.filter((t, i) => drop(t, i) && !t.pinned);
  if (!gone.length) return d;
  const tabs = d.tabs.filter(t => !gone.includes(t));
  let active = d.active;
  if (!tabs.some(t => t.tid === active)) {
    const i = d.tabs.findIndex(t => t.tid === d.active);
    const next = tabs[Math.min(Math.max(i, 0), tabs.length - 1)] ?? tabs[Math.max(0, i - 1)];
    active = next ? next.tid : null;
  }
  return { ...d, tabs, active, closed: [...gone.reverse(), ...d.closed].slice(0, CLOSED_MAX) };
}

export function reduce(d: Desk, a: Act): Desk {
  switch (a.t) {
    case 'open': {
      const same = !a.newTab && d.tabs.find(t => t.item === a.item);
      if (same) return { ...d, active: same.tid, recent: touch(d.recent, a.item) };
      const tab: Tab = { tid: newTid(), item: a.item };
      const i = d.tabs.findIndex(t => t.tid === d.active);
      const tabs = [...d.tabs]; tabs.splice(i < 0 ? tabs.length : i + 1, 0, tab);
      return { ...d, tabs: ordered(tabs), active: tab.tid, recent: touch(d.recent, a.item) };
    }
    case 'activate': {
      const t = d.tabs.find(x => x.tid === a.tid);
      return t ? { ...d, active: t.tid, recent: touch(d.recent, t.item) } : d;
    }
    case 'close': return closeMany(d, t => t.tid === a.tid);
    case 'closeOthers': return closeMany(d, t => t.tid !== a.tid);
    case 'closeRight': { const i = d.tabs.findIndex(t => t.tid === a.tid); return i < 0 ? d : closeMany(d, (_t, j) => j > i); }
    case 'move': {
      const from = d.tabs.findIndex(t => t.tid === a.tid); if (from < 0) return d;
      const tabs = [...d.tabs]; const [t] = tabs.splice(from, 1);
      const to = Math.max(0, Math.min(tabs.length, a.to > from ? a.to - 1 : a.to));
      tabs.splice(to, 0, t);
      return { ...d, tabs: ordered(tabs) };
    }
    case 'pin': return { ...d, tabs: ordered(d.tabs.map(t => (t.tid === a.tid ? { ...t, pinned: !t.pinned } : t))) };
    case 'duplicate': { const t = d.tabs.find(x => x.tid === a.tid); return t ? reduce({ ...d, active: t.tid }, { t: 'open', item: t.item, newTab: true }) : d; }
    case 'restore': {
      const [t, ...rest] = d.closed; if (!t) return d;
      const tab = { ...t, tid: newTid(), pinned: false };
      return { ...d, tabs: [...d.tabs, tab], active: tab.tid, closed: rest, recent: touch(d.recent, tab.item) };
    }
    case 'navigated': {
      const t = d.tabs.find(x => x.tid === a.tid); if (!t || t.item === a.item) return d;
      return { ...d, tabs: d.tabs.map(x => (x.tid === a.tid ? { ...x, item: a.item } : x)), recent: d.active === a.tid ? touch(d.recent, a.item) : d.recent };
    }
    case 'cycle': {
      if (d.tabs.length < 2) return d;
      const i = d.tabs.findIndex(t => t.tid === d.active);
      return reduce(d, { t: 'activate', tid: d.tabs[(i + a.dir + d.tabs.length) % d.tabs.length].tid });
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
