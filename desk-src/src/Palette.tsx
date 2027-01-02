// コマンド検索（Ctrl+K）：画面・開いているタブ・操作をまとめて探して実行する
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, FileText, PanelLeft, RotateCcw, X, ListX, Columns2, Rows2, SquareX, LayoutGrid, Plus, type LucideIcon } from 'lucide-react';
import { ITEMS, item, noteList } from './items';
import { curWs, findLeaf, leaves, type Act, type Desk } from './store';

interface Cmd { id: string; label: string; hint: string; icon: LucideIcon; run: () => void }

export function Palette({ desk, dispatch, onClose, onToggleSide }: { desk: Desk; dispatch: (a: Act) => void; onClose: () => void; onToggleSide: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const cmds = useMemo<Cmd[]>(() => {
    const ws = curWs(desk); const ls = leaves(ws.root);
    const fl = findLeaf(ws.root, ws.focus); const act = fl?.tabs.find(t => t.tid === fl.active);
    const all: Cmd[] = [
      ...ls.flatMap((l, n) => l.tabs.map(t => { const it = item(t.item)!; return { id: 'tab:' + t.tid, label: it.title, hint: ls.length > 1 ? `パネル ${n + 1}` : 'タブ', icon: it.icon, run: () => dispatch({ t: 'activate', tid: t.tid }) }; })),
      ...ITEMS.map(it => ({ id: 'open:' + it.id, label: it.title + 'を開く', hint: '画面', icon: it.icon, run: () => dispatch({ t: 'open', item: it.id }) })),
      ...desk.wss.filter(w => w.id !== desk.cur).map(w => ({ id: 'ws:' + w.id, label: w.name, hint: 'ワークスペース', icon: LayoutGrid, run: () => dispatch({ t: 'wsSwitch', id: w.id }) })),
      ...noteList().map(n => ({ id: 'note:' + n.id, label: n.title, hint: 'ノート', icon: FileText, run: () => dispatch({ t: 'open', item: n.id }) })),
      { id: 'wsnew', label: '新しいワークスペース', hint: 'ワークスペース', icon: Plus, run: () => dispatch({ t: 'wsNew' }) },
      ...(act ? [
        { id: 'splith', label: '右に分割', hint: 'Ctrl+\\', icon: Columns2, run: () => dispatch({ t: 'split', tid: act.tid, dir: 'h' }) },
        { id: 'splitv', label: '下に分割', hint: 'Ctrl+Shift+\\', icon: Rows2, run: () => dispatch({ t: 'split', tid: act.tid, dir: 'v' }) },
      ] : []),
      ...(fl && ls.length > 1 ? [{ id: 'closeleaf', label: 'パネルを閉じる', hint: 'パネル', icon: SquareX, run: () => dispatch({ t: 'closeLeaf', leaf: fl.id }) }] : []),
      { id: 'side', label: 'サイドバーの開閉', hint: 'Ctrl+B', icon: PanelLeft, run: onToggleSide },
      ...(desk.closed.length ? [{ id: 'restore', label: '閉じたタブを開く', hint: 'Ctrl+Shift+T', icon: RotateCcw, run: () => dispatch({ t: 'restore' }) }] : []),
      ...(act && !act.pinned ? [{ id: 'close', label: 'タブを閉じる', hint: 'タブ', icon: X, run: () => dispatch({ t: 'close', tid: act.tid }) }] : []),
      ...(act && fl && fl.tabs.length > 1 ? [{ id: 'others', label: '他のタブを閉じる', hint: 'タブ', icon: ListX, run: () => dispatch({ t: 'closeOthers', tid: act.tid }) }] : []),
    ];
    const s = q.trim().toLowerCase();
    return s ? all.filter(c => c.label.toLowerCase().includes(s) || c.hint.toLowerCase().includes(s)) : all;
  }, [desk, q, dispatch, onToggleSide]);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { list.current?.children[sel]?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const run = (c?: Cmd) => { if (!c) return; onClose(); c.run(); };

  return (
    <div className="pal-bg" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pal" role="dialog" aria-label="コマンド検索">
        <label className="pal-q"><Search size={18} />
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="検索" aria-label="検索" role="combobox" aria-expanded aria-controls="pal-list" aria-activedescendant={cmds[sel] ? 'pal-' + sel : undefined}
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); onClose(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(cmds.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); run(cmds[sel]); }
            }} />
        </label>
        <ul id="pal-list" ref={list} role="listbox">
          {cmds.map((c, i) => (
            <li key={c.id} id={'pal-' + i} role="option" aria-selected={i === sel} className={i === sel ? 'on' : ''} onPointerMove={() => setSel(i)} onClick={() => run(c)}>
              <c.icon size={16} strokeWidth={1.75} /><span>{c.label}</span><kbd>{c.hint}</kbd>
            </li>
          ))}
          {cmds.length === 0 && <li className="none">該当なし</li>}
        </ul>
      </div>
    </div>
  );
}
