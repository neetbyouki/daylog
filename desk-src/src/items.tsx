// 開けるもの：Daylog の画面と、ノート（note:番号）。ノートの名前はパネルの中の Daylog が知らせてくる（端末にも控える）
import { Sun, CircleCheck, PenLine, Calendar, Orbit, SlidersHorizontal, FileText, type LucideIcon } from 'lucide-react';

export type View = 'today' | 'tasks' | 'memos' | 'cal' | 'sky' | 'settings';
export type ItemId = `view:${View}` | `note:${string}`;

export interface ItemDef { id: ItemId; view: View; title: string; icon: LucideIcon; note?: string }

export const ITEMS: ItemDef[] = [
  { id: 'view:today', view: 'today', title: '今日', icon: Sun },
  { id: 'view:tasks', view: 'tasks', title: 'タスク', icon: CircleCheck },
  { id: 'view:memos', view: 'memos', title: 'メモ', icon: PenLine },
  { id: 'view:cal', view: 'cal', title: 'カレンダー', icon: Calendar },
  { id: 'view:sky', view: 'sky', title: '星空', icon: Orbit },
  { id: 'view:settings', view: 'settings', title: '設定', icon: SlidersHorizontal },
];
export const NAV_MAIN: ItemId[] = ['view:today', 'view:tasks', 'view:memos', 'view:cal', 'view:sky'];

const NOTE_RE = /^note:[A-Za-z0-9_-]{1,60}$/;
const TITLES_KEY = 'daylog-desk-notes';
let titles: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(TITLES_KEY) || '{}') || {}; } catch { return {}; } })();
export const NOTES_EVENT = 'daylog-desk-notes';
// ノートの名前の一覧を入れかえる（[番号, 名前] の並び）。変わったときだけ知らせる
export function setNoteTitles(list: unknown) {
  if (!Array.isArray(list)) return;
  const next: Record<string, string> = {};
  for (const x of list) if (Array.isArray(x) && typeof x[0] === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(x[0])) next[x[0]] = String(x[1] ?? '').slice(0, 80);
  if (JSON.stringify(next) === JSON.stringify(titles)) return;
  titles = next;
  try { localStorage.setItem(TITLES_KEY, JSON.stringify(titles)); } catch { /* 控えられなくても動く */ }
  window.dispatchEvent(new Event(NOTES_EVENT));
}
export const noteList = () => Object.entries(titles).map(([id, title]) => ({ id: `note:${id}` as ItemId, title: title || '無題' }));

const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
export const item = (id: string): ItemDef | undefined => {
  const v = BY_ID.get(id as ItemId); if (v) return v;
  if (!NOTE_RE.test(id)) return undefined;
  const n = id.slice(5);
  return { id: id as ItemId, view: 'memos', note: n, title: titles[n] || (n in titles ? '無題' : 'ノート'), icon: FileText };
};
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && (BY_ID.has(id as ItemId) || NOTE_RE.test(id));
export const viewItem = (v: string): ItemId | null => (isItem(`view:${v}`) ? (`view:${v}` as ItemId) : null);
// パネルの中で開く場所
export const itemSrc = (it: ItemDef) => `?embed=${it.view}${it.note ? `&note=${encodeURIComponent(it.note)}` : ''}`;
