// パネルごとのタブ：押して切りかえ、ドラッグで並べかえ（別のパネルへも）、中ボタン・×で閉じる、右クリックでメニュー
import { useRef, useState } from 'react';
import { X, Pin, PinOff, Copy, Plus, ArrowRightToLine, ListX, RotateCcw, Columns2, Rows2, SquareX } from 'lucide-react';
import { item, NAV_MAIN } from './items';
import type { Act, Leaf, Tab } from './store';
import type { MenuState } from './Menu';
import { TAB_MIME, dnd, endTabDrag, startTabDrag } from './dnd';

interface Props { leaf: Leaf; focused: boolean; many: boolean; canRestore: boolean; dispatch: (a: Act) => void; onMenu: (m: MenuState) => void }

export function TabBar({ leaf, focused, many, canRestore, dispatch, onMenu }: Props) {
  const [drop, setDrop] = useState<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const tabMenu = (t: Tab, e: React.MouseEvent) => {
    e.preventDefault();
    const i = leaf.tabs.indexOf(t);
    onMenu({ x: e.clientX, y: e.clientY, items: [
      { label: t.pinned ? '固定を外す' : 'タブを固定', icon: t.pinned ? PinOff : Pin, act: () => dispatch({ t: 'pin', tid: t.tid }) },
      { label: 'タブを複製', icon: Copy, act: () => dispatch({ t: 'duplicate', tid: t.tid }) },
      { label: '右に分割', icon: Columns2, act: () => dispatch({ t: 'split', tid: t.tid, dir: 'h' }), sep: true },
      { label: '下に分割', icon: Rows2, act: () => dispatch({ t: 'split', tid: t.tid, dir: 'v' }) },
      { label: 'タブを閉じる', icon: X, act: () => dispatch({ t: 'close', tid: t.tid }), disabled: !!t.pinned, sep: true },
      { label: '他のタブを閉じる', icon: ListX, act: () => dispatch({ t: 'closeOthers', tid: t.tid }), disabled: leaf.tabs.every(x => x === t || x.pinned) },
      { label: '右のタブを閉じる', icon: ArrowRightToLine, act: () => dispatch({ t: 'closeRight', tid: t.tid }), disabled: leaf.tabs.slice(i + 1).every(x => x.pinned) },
      { label: 'パネルを閉じる', icon: SquareX, act: () => dispatch({ t: 'closeLeaf', leaf: leaf.id }), disabled: !many },
      { label: '閉じたタブを開く', icon: RotateCcw, act: () => dispatch({ t: 'restore' }), disabled: !canRestore, sep: true },
    ] });
  };
  const newMenu = (e: React.MouseEvent) => {
    dispatch({ t: 'focus', leaf: leaf.id });
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onMenu({ x: r.left, y: r.bottom + 4, items: NAV_MAIN.map(id => { const it = item(id)!; return { label: it.title, icon: it.icon, act: () => dispatch({ t: 'open', item: id, newTab: true }) }; }) });
  };
  // ドロップ先：カーソルに一番近いタブの境目
  const slot = (x: number) => {
    const els = [...(bar.current?.querySelectorAll('.tab') ?? [])] as HTMLElement[];
    for (let i = 0; i < els.length; i++) { const r = els[i].getBoundingClientRect(); if (x < r.left + r.width / 2) return i; }
    return els.length;
  };
  const activeTab = leaf.tabs.find(t => t.tid === leaf.active);

  return (
    <div className={'tabs' + (focused ? ' focus' : '')} ref={bar} role="tablist" aria-label="タブ" data-leaf={leaf.id}
      onPointerDown={() => dispatch({ t: 'focus', leaf: leaf.id })}
      onDragOver={e => { if (!dnd.tid) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDrop(slot(e.clientX)); }}
      onDragLeave={e => { if (!bar.current?.contains(e.relatedTarget as Node)) setDrop(null); }}
      onDrop={e => { e.preventDefault(); const tid = dnd.tid; const to = drop ?? slot(e.clientX); setDrop(null); endTabDrag(); if (tid) dispatch({ t: 'move', tid, leaf: leaf.id, to }); }}
      onDoubleClick={e => { if (e.target === bar.current) { dispatch({ t: 'focus', leaf: leaf.id }); dispatch({ t: 'open', item: 'view:today', newTab: true }); } }}>
      {leaf.tabs.map((t, i) => {
        const it = item(t.item); if (!it) return null; const I = it.icon; const on = t.tid === leaf.active;
        return (
          <div key={t.tid} role="tab" aria-selected={on} tabIndex={on ? 0 : -1} draggable
            className={'tab' + (on ? ' on' : '') + (t.pinned ? ' pinned' : '') + (drop === i ? ' drop-l' : '') + (drop === i + 1 && i === leaf.tabs.length - 1 ? ' drop-r' : '')}
            title={it.title} data-tid={t.tid}
            onClick={() => dispatch({ t: 'activate', tid: t.tid })}
            onAuxClick={e => { if (e.button === 1 && !t.pinned) { e.preventDefault(); dispatch({ t: 'close', tid: t.tid }); } }}
            onMouseDown={e => { if (e.button === 1) e.preventDefault(); }}
            onContextMenu={e => tabMenu(t, e)}
            onKeyDown={e => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); dispatch({ t: 'cycle', dir: e.key === 'ArrowRight' ? 1 : -1 }); requestAnimationFrame(() => (bar.current?.querySelector('.tab.on') as HTMLElement | null)?.focus()); }
              if (e.key === 'Delete' && !t.pinned) dispatch({ t: 'close', tid: t.tid });
            }}
            onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(TAB_MIME, t.tid); e.dataTransfer.setData('text/plain', it.title); startTabDrag(t.tid); }}
            onDragEnd={() => { endTabDrag(); setDrop(null); }}>
            <I size={16} strokeWidth={1.75} />
            {!t.pinned && <span className="tab-l">{it.title}</span>}
            {t.pinned ? <Pin size={12} className="tab-pin" aria-label="固定" /> : (
              <button className="tab-x" aria-label={`${it.title}を閉じる`} tabIndex={-1} onClick={e => { e.stopPropagation(); dispatch({ t: 'close', tid: t.tid }); }}><X size={14} /></button>
            )}
          </div>
        );
      })}
      <button className="ib tab-new" onClick={newMenu} aria-label="新しいタブ" title="新しいタブ"><Plus size={16} /></button>
      <span className="tabs-gap" />
      {activeTab && <button className="ib" onClick={() => dispatch({ t: 'split', tid: activeTab.tid, dir: 'h' })} aria-label="右に分割" title="右に分割（Ctrl+\）"><Columns2 size={16} /></button>}
      {many && <button className="ib" onClick={() => dispatch({ t: 'closeLeaf', leaf: leaf.id })} aria-label="パネルを閉じる" title="パネルを閉じる"><X size={16} /></button>}
    </div>
  );
}
