// 上のタブ：押して切りかえ、ドラッグで並べかえ、中ボタン・×で閉じる、右クリックでメニュー
import { useRef, useState } from 'react';
import { X, Pin, PinOff, Copy, Plus, ArrowRightToLine, ListX, RotateCcw } from 'lucide-react';
import { item, NAV_MAIN } from './items';
import type { Act, Desk, Tab } from './store';
import type { MenuState } from './Menu';

interface Props { desk: Desk; dispatch: (a: Act) => void; onMenu: (m: MenuState) => void }

export function TabBar({ desk, dispatch, onMenu }: Props) {
  const [drop, setDrop] = useState<number | null>(null);
  const dragTid = useRef<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const tabMenu = (t: Tab, e: React.MouseEvent) => {
    e.preventDefault();
    const i = desk.tabs.indexOf(t);
    onMenu({ x: e.clientX, y: e.clientY, items: [
      { label: t.pinned ? '固定を外す' : 'タブを固定', icon: t.pinned ? PinOff : Pin, act: () => dispatch({ t: 'pin', tid: t.tid }) },
      { label: 'タブを複製', icon: Copy, act: () => dispatch({ t: 'duplicate', tid: t.tid }) },
      { label: 'タブを閉じる', icon: X, act: () => dispatch({ t: 'close', tid: t.tid }), disabled: !!t.pinned, sep: true },
      { label: '他のタブを閉じる', icon: ListX, act: () => dispatch({ t: 'closeOthers', tid: t.tid }), disabled: desk.tabs.every(x => x === t || x.pinned) },
      { label: '右のタブを閉じる', icon: ArrowRightToLine, act: () => dispatch({ t: 'closeRight', tid: t.tid }), disabled: desk.tabs.slice(i + 1).every(x => x.pinned) },
      { label: '閉じたタブを開く', icon: RotateCcw, act: () => dispatch({ t: 'restore' }), disabled: !desk.closed.length, sep: true },
    ] });
  };
  const newMenu = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onMenu({ x: r.left, y: r.bottom + 4, items: NAV_MAIN.map(id => { const it = item(id)!; return { label: it.title, icon: it.icon, act: () => dispatch({ t: 'open', item: id, newTab: true }) }; }) });
  };
  // ドロップ先：カーソルに一番近いタブの境目
  const slot = (x: number) => {
    const els = [...(bar.current?.querySelectorAll('.tab') ?? [])] as HTMLElement[];
    for (let i = 0; i < els.length; i++) { const r = els[i].getBoundingClientRect(); if (x < r.left + r.width / 2) return i; }
    return els.length;
  };

  return (
    <div className="tabs" ref={bar} role="tablist" aria-label="タブ"
      onDragOver={e => { if (!dragTid.current) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDrop(slot(e.clientX)); }}
      onDragLeave={e => { if (!bar.current?.contains(e.relatedTarget as Node)) setDrop(null); }}
      onDrop={e => { e.preventDefault(); if (dragTid.current && drop != null) dispatch({ t: 'move', tid: dragTid.current, to: drop }); dragTid.current = null; setDrop(null); }}
      onDoubleClick={e => { if (e.target === bar.current) dispatch({ t: 'open', item: 'view:today', newTab: true }); }}>
      {desk.tabs.map((t, i) => {
        const it = item(t.item); if (!it) return null; const I = it.icon; const on = t.tid === desk.active;
        return (
          <div key={t.tid} role="tab" aria-selected={on} tabIndex={on ? 0 : -1} draggable
            className={'tab' + (on ? ' on' : '') + (t.pinned ? ' pinned' : '') + (drop === i ? ' drop-l' : '') + (drop === i + 1 && i === desk.tabs.length - 1 ? ' drop-r' : '')}
            title={it.title} data-tid={t.tid}
            onClick={() => dispatch({ t: 'activate', tid: t.tid })}
            onAuxClick={e => { if (e.button === 1 && !t.pinned) { e.preventDefault(); dispatch({ t: 'close', tid: t.tid }); } }}
            onMouseDown={e => { if (e.button === 1) e.preventDefault(); }}
            onContextMenu={e => tabMenu(t, e)}
            onKeyDown={e => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); dispatch({ t: 'cycle', dir: e.key === 'ArrowRight' ? 1 : -1 }); requestAnimationFrame(() => (bar.current?.querySelector('.tab.on') as HTMLElement | null)?.focus()); }
              if (e.key === 'Delete' && !t.pinned) dispatch({ t: 'close', tid: t.tid });
            }}
            onDragStart={e => { dragTid.current = t.tid; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.title); }}
            onDragEnd={() => { dragTid.current = null; setDrop(null); }}>
            <I size={16} strokeWidth={1.75} />
            {!t.pinned && <span className="tab-l">{it.title}</span>}
            {t.pinned ? <Pin size={12} className="tab-pin" aria-label="固定" /> : (
              <button className="tab-x" aria-label={`${it.title}を閉じる`} tabIndex={-1} onClick={e => { e.stopPropagation(); dispatch({ t: 'close', tid: t.tid }); }}><X size={14} /></button>
            )}
          </div>
        );
      })}
      <button className="ib tab-new" onClick={newMenu} aria-label="新しいタブ" title="新しいタブ"><Plus size={16} /></button>
    </div>
  );
}
