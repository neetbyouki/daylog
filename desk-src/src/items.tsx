// 開けるもの：Daylog の画面と、ノート（note:番号）。ノートの名前はパネルの中の Daylog が知らせてくる（端末にも控える）
import { Sun, CircleCheck, PenLine, NotebookText, Timer, Calendar, Orbit, SlidersHorizontal, FileText, Presentation, Shapes, type LucideIcon } from 'lucide-react';

// notes・timer は PC画面のパネル用の画面（中の Daylog の ?embed=notes・?embed=timer）
export type View = 'today' | 'tasks' | 'timer' | 'memos' | 'notes' | 'cal' | 'sky' | 'settings';
export type ItemId = `view:${View}` | 'view:boards' | `note:${string}` | `board:${string}`;

// kind 'web' はパネルの中に今の Daylog（iframe）、'native' は PC画面の中で直接描く（ホワイトボード）
export interface ItemDef { id: ItemId; kind: 'web' | 'native'; view: View; title: string; icon: LucideIcon; note?: string; board?: string }

export const ITEMS: ItemDef[] = [
  { id: 'view:today', kind: 'web', view: 'today', title: '今日', icon: Sun },
  { id: 'view:tasks', kind: 'web', view: 'tasks', title: 'タスク', icon: CircleCheck },
  { id: 'view:timer', kind: 'web', view: 'timer', title: 'タイマー', icon: Timer },
  { id: 'view:memos', kind: 'web', view: 'memos', title: 'メモ', icon: PenLine },
  { id: 'view:notes', kind: 'web', view: 'notes', title: 'ノート', icon: NotebookText },
  { id: 'view:cal', kind: 'web', view: 'cal', title: 'カレンダー', icon: Calendar },
  { id: 'view:sky', kind: 'web', view: 'sky', title: '星空', icon: Orbit },
  { id: 'view:settings', kind: 'web', view: 'settings', title: '設定', icon: SlidersHorizontal },
  { id: 'view:boards', kind: 'native', view: 'notes', title: 'ホワイトボード', icon: Presentation },
];
export const NAV_MAIN: ItemId[] = ['view:today', 'view:tasks', 'view:timer', 'view:memos', 'view:notes', 'view:cal', 'view:sky', 'view:boards'];

const NOTE_RE = /^note:[A-Za-z0-9_-]{1,60}$/;
const BOARD_RE = /^board:[A-Za-z0-9_-]{1,80}$/;
// ボードの名前（ボードの一覧・ボードを開いたときに入れる）
const BOARDS_KEY = 'daylog-desk-boards';
let boardTitles: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(BOARDS_KEY) || '{}') || {}; } catch { return {}; } })();
export function setBoardTitles(list: { id: string; name: string }[], replace = true) {
  const next: Record<string, string> = replace ? {} : { ...boardTitles };
  for (const b of list) next[b.id] = b.name;
  if (JSON.stringify(next) === JSON.stringify(boardTitles)) return;
  boardTitles = next;
  try { localStorage.setItem(BOARDS_KEY, JSON.stringify(boardTitles)); } catch { /* 控えられなくても動く */ }
  window.dispatchEvent(new Event(NOTES_EVENT));
}
export const boardList = () => Object.entries(boardTitles).map(([id, title]) => ({ id: `board:${id}` as ItemId, title }));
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
  if (BOARD_RE.test(id)) { const b = id.slice(6); return { id: id as ItemId, kind: 'native', view: 'notes', board: b, title: boardTitles[b] || 'ボード', icon: Shapes }; }
  if (!NOTE_RE.test(id)) return undefined;
  const n = id.slice(5);
  return { id: id as ItemId, kind: 'web', view: 'notes', note: n, title: titles[n] || (n in titles ? '無題' : 'ノート'), icon: FileText };
};
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && (BY_ID.has(id as ItemId) || NOTE_RE.test(id) || BOARD_RE.test(id));
export const viewItem = (v: string): ItemId | null => (v !== 'boards' && isItem(`view:${v}`) ? (`view:${v}` as ItemId) : null);
// パネルの中で開く場所
export const itemSrc = (it: ItemDef) => `?embed=${it.view}${it.note ? `&note=${encodeURIComponent(it.note)}` : ''}`;
