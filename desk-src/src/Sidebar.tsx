// 左のサイドバー：画面・ピン留め・最近の項目。幅は右の端をつまんで変える。閉じるとアイコンだけになる
import { useMemo, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Search, Pin, PinOff, X, SquareArrowOutUpRight, Plus, History } from 'lucide-react';
import { NAV_MAIN, item, type ItemId } from './items';
import type { Act, Desk } from './store';
import { SIDE_MAX, SIDE_MIN } from './store';
import type { MenuState } from './Menu';

interface Props {
  desk: Desk; dispatch: (a: Act) => void; open: boolean; width: number;
  onToggle: () => void; onWidth: (w: number, done?: boolean) => void; onMenu: (m: MenuState) => void;
}

const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return '今'; if (m < 60) return `${m}分前`; const h = Math.round(m / 60); if (h < 24) return `${h}時間前`; return `${Math.round(h / 24)}日前`;
};

export function Sidebar({ desk, dispatch, open, width, onToggle, onWidth, onMenu }: Props) {
  const [q, setQ] = useState('');
  const activeItem = desk.tabs.find(t => t.tid === desk.active)?.item;
  const recent = useMemo(() => desk.recent.filter(r => !q || (item(r.item)?.title ?? '').includes(q.trim())), [desk.recent, q]);
  const drag = useRef<{ x: number; w: number } | null>(null);

  const itemMenu = (id: ItemId, e: React.MouseEvent, fromRecent: boolean) => {
    e.preventDefault();
    const fav = desk.favs.includes(id);
    onMenu({ x: e.clientX, y: e.clientY, items: [
      { label: '開く', act: () => dispatch({ t: 'open', item: id }) },
      { label: '新しいタブで開く', icon: Plus, act: () => dispatch({ t: 'open', item: id, newTab: true }) },
      { label: fav ? 'ピン留めを外す' : 'ピン留め', icon: fav ? PinOff : Pin, act: () => dispatch({ t: 'fav', item: id }), sep: true },
      ...(fromRecent ? [{ label: '履歴から削除', icon: X, act: () => dispatch({ t: 'recentRemove', item: id }) }] : []),
    ] });
  };
  // 白く塗るのは画面の列だけ。ピン留め・最近では、開いているものを少し明るくするだけ（白が2つ並ばないように）
  const row = (id: ItemId, extra?: React.ReactNode, fromRecent = false, main = false) => {
    const it = item(id); if (!it) return null; const I = it.icon;
    return (
      <button key={id + (fromRecent ? ':r' : '')} className={'sb-row' + (activeItem === id ? (main ? ' on' : ' cur') : '')} title={open ? undefined : it.title}
        aria-current={activeItem === id ? 'page' : undefined}
        onClick={e => dispatch({ t: 'open', item: id, newTab: e.ctrlKey || e.metaKey })}
        onAuxClick={e => { if (e.button === 1) dispatch({ t: 'open', item: id, newTab: true }); }}
        onContextMenu={e => itemMenu(id, e, fromRecent)}>
        <I size={18} strokeWidth={1.75} /><span className="sb-l">{it.title}</span>{open && extra}
      </button>
    );
  };

  return (
    <aside className={'sb' + (open ? '' : ' compact')} style={{ width: open ? width : undefined }} aria-label="サイドバー">
      <div className="sb-head">
        {open && <span className="sb-brand">Daylog</span>}
        <button className="ib" onClick={onToggle} title={open ? 'サイドバーを閉じる（Ctrl+B）' : 'サイドバーを開く（Ctrl+B）'} aria-label={open ? 'サイドバーを閉じる' : 'サイドバーを開く'} aria-expanded={open}>
          {open ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>
      </div>
      <nav className="sb-sec" aria-label="画面">{NAV_MAIN.map(id => row(id, undefined, false, true))}</nav>
      {desk.favs.length > 0 && (
        <section className="sb-sec" aria-label="ピン留め">
          {open && <h2>ピン留め</h2>}
          {desk.favs.map(id => row(id, <Pin size={14} className="sb-x" />))}
        </section>
      )}
      <section className="sb-sec sb-recent" aria-label="最近の項目">
        {open ? (
          <>
            <h2>最近</h2>
            {desk.recent.length > 0 && (
              <label className="sb-q"><Search size={14} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="最近を検索" aria-label="最近を検索" /></label>
            )}
            {recent.map(r => row(r.item, <span className="sb-x">{ago(r.at)}</span>, true))}
            {desk.recent.length === 0 && <div className="sb-none">なし</div>}
            {desk.recent.length > 0 && recent.length === 0 && <div className="sb-none">該当なし</div>}
          </>
        ) : (
          desk.recent.length > 0 && <div className="sb-ico" title="最近"><History size={18} strokeWidth={1.75} /></div>
        )}
      </section>
      <div className="sb-foot">{row('view:settings', undefined, false, true)}{open && desk.closed.length > 0 && (
        <button className="sb-row" onClick={() => dispatch({ t: 'restore' })} title="Ctrl+Shift+T"><SquareArrowOutUpRight size={18} strokeWidth={1.75} /><span className="sb-l">閉じたタブを開く</span></button>
      )}</div>
      {open && (
        <div className="sb-grip" role="separator" aria-orientation="vertical" aria-label="サイドバーの幅" aria-valuemin={SIDE_MIN} aria-valuemax={SIDE_MAX} aria-valuenow={width} tabIndex={0}
          onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); onWidth(width + (e.key === 'ArrowRight' ? 16 : -16), true); } }}
          onPointerDown={e => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, w: width }; document.body.classList.add('resizing'); }}
          onPointerMove={e => { if (drag.current) onWidth(drag.current.w + e.clientX - drag.current.x); }}
          onPointerUp={e => { if (drag.current) { onWidth(drag.current.w + e.clientX - drag.current.x, true); drag.current = null; document.body.classList.remove('resizing'); } }}
          onDoubleClick={() => onWidth(248, true)} />
      )}
    </aside>
  );
}
