// 分割したパネルの木を描く。パネルの中身（iframe）はここには置かず、App の FrameLayer が上に重ねる（分割・移動しても読み直さないように）
import { useEffect, useRef, useState } from 'react';
import { item, NAV_MAIN } from './items';
import { PANEL_MIN, leaves, type Act, type Leaf, type Node, type Side, type Split } from './store';
import { TabBar } from './TabBar';
import type { MenuState } from './Menu';
import { dnd, endTabDrag } from './dnd';

interface Ctx { focus: string; many: boolean; canRestore: boolean; dispatch: (a: Act) => void; onMenu: (m: MenuState) => void; bodyRef: (id: string, el: HTMLDivElement | null) => void }

export function Layout({ root, ...ctx }: { root: Node } & Omit<Ctx, 'many'>) {
  return <div className="stage-root"><NodeView n={root} c={{ ...ctx, many: leaves(root).length > 1 }} /></div>;
}

function NodeView({ n, c }: { n: Node; c: Ctx }) {
  return n.k === 'leaf' ? <LeafView l={n} c={c} /> : <SplitView s={n} c={c} />;
}

function SplitView({ s, c }: { s: Split; c: Ctx }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className={'split ' + s.dir} data-split={s.id}>
      {s.kids.map((k, i) => (
        <div key={k.id} className="cell-wrap" style={{ display: 'contents' }}>
          {i > 0 && <Gutter s={s} i={i - 1} box={box} dispatch={c.dispatch} />}
          <div className="cell" style={{ flex: `${s.sizes[i]} 1 0` }}><NodeView n={k} c={c} /></div>
        </div>
      ))}
    </div>
  );
}

// パネルの境目：つまんで大きさを変える。ダブルクリックで両側を同じ大きさに。矢印キーでも動く
function Gutter({ s, i, box, dispatch }: { s: Split; i: number; box: React.RefObject<HTMLDivElement | null>; dispatch: (a: Act) => void }) {
  const drag = useRef<{ p: number; len: number; a: number; b: number } | null>(null);
  const h = s.dir === 'h';
  const set = (a: number, b: number) => {
    const sum = s.sizes[i] + s.sizes[i + 1];
    const na = Math.min(sum - PANEL_MIN, Math.max(PANEL_MIN, a));
    const sizes = [...s.sizes]; sizes[i] = na; sizes[i + 1] = sum - na; void b;
    dispatch({ t: 'resize', id: s.id, sizes });
  };
  return (
    <div className={'gutter ' + s.dir} role="separator" tabIndex={0} aria-orientation={h ? 'vertical' : 'horizontal'} aria-label="パネルの境目"
      aria-valuenow={Math.round(s.sizes[i] / (s.sizes[i] + s.sizes[i + 1]) * 100)} aria-valuemin={0} aria-valuemax={100}
      onPointerDown={e => {
        const r = box.current!.getBoundingClientRect();
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { p: h ? e.clientX : e.clientY, len: h ? r.width : r.height, a: s.sizes[i], b: s.sizes[i + 1] };
        document.body.classList.add(h ? 'resizing' : 'resizing-v');
      }}
      onPointerMove={e => { const d = drag.current; if (!d) return; const dx = ((h ? e.clientX : e.clientY) - d.p) / d.len; set(d.a + dx, d.b - dx); }}
      onPointerUp={() => { drag.current = null; document.body.classList.remove('resizing', 'resizing-v'); }}
      onDoubleClick={() => { const m = (s.sizes[i] + s.sizes[i + 1]) / 2; set(m, m); }}
      onKeyDown={e => {
        const k = h ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
        if (!k.includes(e.key)) return; e.preventDefault();
        const dx = (e.key === k[1] ? 1 : -1) * 0.02; set(s.sizes[i] + dx, s.sizes[i + 1] - dx);
      }} />
  );
}

function LeafView({ l, c }: { l: Leaf; c: Ctx }) {
  const [dragging, setDragging] = useState(!!dnd.tid);
  const [zone, setZone] = useState<Side | 'center' | null>(null);
  useEffect(() => { const on = () => { setDragging(!!dnd.tid); if (!dnd.tid) setZone(null); }; addEventListener('daylog-dragtab', on); return () => removeEventListener('daylog-dragtab', on); }, []);
  const focused = c.focus === l.id;
  const zoneOf = (e: React.DragEvent): Side | 'center' => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const m = Math.min(x, 1 - x, y, 1 - y);
    if (m > 0.25) return 'center';
    return m === x ? 'left' : m === 1 - x ? 'right' : m === y ? 'top' : 'bottom';
  };
  return (
    <section className={'leaf' + (focused && c.many ? ' focus' : '')} data-leaf={l.id} aria-label="パネル" onPointerDownCapture={() => c.dispatch({ t: 'focus', leaf: l.id })}>
      <TabBar leaf={l} focused={focused} many={c.many} canRestore={c.canRestore} dispatch={c.dispatch} onMenu={c.onMenu} />
      <div className="pbody" ref={el => c.bodyRef(l.id, el)}>
        {!l.tabs.length && (
          <div className="empty">
            <div className="empty-grid">
              {NAV_MAIN.map(id => { const it = item(id)!; const I = it.icon; return (
                <button key={id} onClick={() => { c.dispatch({ t: 'focus', leaf: l.id }); c.dispatch({ t: 'open', item: id, newTab: true }); }}><I size={24} strokeWidth={1.5} /><span>{it.title}</span></button>
              ); })}
            </div>
          </div>
        )}
        {dragging && (
          <div className="dropzone" data-zone={zone ?? ''}
            onDragOver={e => { if (!dnd.tid) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const z = zoneOf(e); if (z !== zone) setZone(z); }}
            onDragLeave={e => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as globalThis.Node)) setZone(null); }}
            onDrop={e => {
              e.preventDefault(); const tid = dnd.tid; const z = zoneOf(e); setZone(null); endTabDrag(); if (!tid) return;
              if (z === 'center') c.dispatch({ t: 'move', tid, leaf: l.id, to: l.tabs.length });
              else c.dispatch({ t: 'moveSplit', tid, leaf: l.id, side: z });
            }}>
            {zone && <div className={'dz-hint ' + zone} />}
          </div>
        )}
      </div>
    </section>
  );
}
