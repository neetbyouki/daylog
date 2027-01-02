// PC画面のシェル：サイドバー・タブ・パネル。パネルの中は今の Daylog（?embed=画面）をそのまま動かす
import { useCallback, useEffect, useRef, useState } from 'react';
import { LogIn } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { Menu, type MenuState } from './Menu';
import { Palette } from './Palette';
import { NAV_MAIN, item, viewItem } from './items';
import { loadUi, saveUi, useDesk, SIDE_MAX, SIDE_MIN, type Ui } from './store';

const APP_URL = '../';           // 今の Daylog（Web版）
const ALIVE_MAX = 6;             // 裏で動かしておくパネルの数（それより古いものは休ませて、開いたときに読み直す）
const hasSession = () => { try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };

export function App() {
  const [desk, dispatch] = useDesk();
  const [ui, setUi] = useState<Ui>(loadUi);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [pal, setPal] = useState(false);
  const [alive, setAlive] = useState<string[]>([]);
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const srcView = useRef(new Map<string, string>());
  const [authed] = useState(hasSession);

  const setSide = useCallback((u: Partial<Ui>, save = true) => setUi(p => { const n = { ...p, ...u }; if (save) saveUi(n); return n; }), []);
  const toggleSide = useCallback(() => setUi(p => { const n = { ...p, sideOpen: !p.sideOpen }; saveUi(n); return n; }), []);
  const onWidth = useCallback((w: number, done?: boolean) => setSide({ sideW: Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, w))) }, !!done), [setSide]);

  // 最初に開いたときは「今日」のタブを1つ
  useEffect(() => { if (authed && desk.tabs.length === 0 && desk.closed.length === 0 && desk.recent.length === 0) dispatch({ t: 'open', item: 'view:today' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 開いているタブのパネルを生かしておく（新しく使った順、ALIVE_MAX まで）
  useEffect(() => {
    setAlive(p => {
      const ids = new Set(desk.tabs.map(t => t.tid));
      const next = [...(desk.active ? [desk.active] : []), ...p.filter(t => t !== desk.active && ids.has(t))].slice(0, ALIVE_MAX);
      return next.length === p.length && next.every((t, i) => t === p[i]) ? p : next;
    });
  }, [desk.active, desk.tabs]);
  useEffect(() => { for (const tid of [...srcView.current.keys()]) if (!alive.includes(tid)) srcView.current.delete(tid); }, [alive]);

  // パネルの中の Daylog からの知らせ：画面が変わった・ショートカット
  const keyRef = useRef<(k: string, shift: boolean) => boolean>(() => false);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || !e.data || e.data.src !== 'daylog') return;
      const tid = [...frames.current].find(([, f]) => f.contentWindow === e.source)?.[0];
      if (!tid) return;
      if (e.data.type === 'view') { const it = viewItem(String(e.data.view)); if (it) dispatch({ t: 'navigated', tid, item: it }); }
      if (e.data.type === 'key') keyRef.current(String(e.data.key), !!e.data.shift);
    };
    addEventListener('message', on); return () => removeEventListener('message', on);
  }, [dispatch]);

  // ショートカット（PC画面の上でも、パネルの中からでも同じ）
  keyRef.current = (k, shift) => {
    if (k === 'b') { toggleSide(); return true; }
    if (k === 'k') { setPal(v => !v); return true; }
    if (k === 'Tab') { dispatch({ t: 'cycle', dir: shift ? -1 : 1 }); return true; }
    if (k === 't' && shift) { dispatch({ t: 'restore' }); return true; }
    if (k === 'w' && !shift) { const a = desk.tabs.find(t => t.tid === desk.active); if (a && !a.pinned) dispatch({ t: 'close', tid: a.tid }); return true; }
    return false;
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (keyRef.current(k, e.shiftKey)) e.preventDefault();
    };
    addEventListener('keydown', on, true); return () => removeEventListener('keydown', on, true);
  }, []);

  // 選んだタブのパネルにフォーカスを移す（キーボードでそのまま操作できるように）
  useEffect(() => { const f = desk.active && frames.current.get(desk.active); if (f && !pal && !menu) requestAnimationFrame(() => f.focus()); }, [desk.active]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = desk.tabs.find(t => t.tid === desk.active);
  useEffect(() => { document.title = active ? `${item(active.item)?.title} - Daylog` : 'Daylog'; }, [active]);

  if (!authed) {
    return (
      <div className="login">
        <img src="../icons/icon-192.png" alt="" width={64} height={64} />
        <h1>Daylog</h1>
        <a className="btn-main" href={APP_URL}><LogIn size={16} />ログイン</a>
      </div>
    );
  }

  return (
    <div className="shell" style={{ ['--side' as string]: (ui.sideOpen ? ui.sideW : 64) + 'px' }}>
      <Sidebar desk={desk} dispatch={dispatch} open={ui.sideOpen} width={ui.sideW} onToggle={toggleSide} onWidth={onWidth} onMenu={setMenu} />
      <main className="work">
        <TabBar desk={desk} dispatch={dispatch} onMenu={setMenu} />
        <div className="panel">
          {desk.tabs.filter(t => alive.includes(t.tid)).map(t => {
            if (!srcView.current.has(t.tid)) srcView.current.set(t.tid, item(t.item)!.view);
            return (
              <iframe key={t.tid} title={item(t.item)?.title} hidden={t.tid !== desk.active}
                src={`${APP_URL}?embed=${srcView.current.get(t.tid)}`}
                ref={el => { if (el) frames.current.set(t.tid, el); else frames.current.delete(t.tid); }} />
            );
          })}
          {!active && (
            <div className="empty">
              <div className="empty-grid">
                {NAV_MAIN.map(id => { const it = item(id)!; const I = it.icon; return (
                  <button key={id} onClick={() => dispatch({ t: 'open', item: id })}><I size={24} strokeWidth={1.5} /><span>{it.title}</span></button>
                ); })}
              </div>
            </div>
          )}
        </div>
      </main>
      {menu && <Menu menu={menu} onClose={() => setMenu(null)} />}
      {pal && <Palette desk={desk} dispatch={dispatch} onClose={() => setPal(false)} onToggleSide={toggleSide} />}
    </div>
  );
}
