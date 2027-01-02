// 開けるもの（いまは Daylog の画面だけ。ノート・ホワイトボードは後で足す）
import { Sun, CircleCheck, PenLine, Calendar, Orbit, SlidersHorizontal, type LucideIcon } from 'lucide-react';

export type View = 'today' | 'tasks' | 'memos' | 'cal' | 'sky' | 'settings';
export type ItemId = `view:${View}`;

export interface ItemDef { id: ItemId; view: View; title: string; icon: LucideIcon }

export const ITEMS: ItemDef[] = [
  { id: 'view:today', view: 'today', title: '今日', icon: Sun },
  { id: 'view:tasks', view: 'tasks', title: 'タスク', icon: CircleCheck },
  { id: 'view:memos', view: 'memos', title: 'メモ', icon: PenLine },
  { id: 'view:cal', view: 'cal', title: 'カレンダー', icon: Calendar },
  { id: 'view:sky', view: 'sky', title: '星空', icon: Orbit },
  { id: 'view:settings', view: 'settings', title: '設定', icon: SlidersHorizontal },
];
export const NAV_MAIN: ItemId[] = ['view:today', 'view:tasks', 'view:memos', 'view:cal', 'view:sky'];

const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
export const item = (id: string): ItemDef | undefined => BY_ID.get(id as ItemId);
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && BY_ID.has(id as ItemId);
export const viewItem = (v: string): ItemId | null => (isItem(`view:${v}`) ? (`view:${v}` as ItemId) : null);
