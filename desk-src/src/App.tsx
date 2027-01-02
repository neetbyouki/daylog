// PC画面のシェル：サイドバー・ワークスペース・分割したパネル・タブ。パネルの中は今の Daylog（?embed=画面）をそのまま動かす
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LogIn } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Layout } from './Layout';
import { Menu, type MenuState } from './Menu';
import { Palette } from './Palette';
import { BoardList } from './BoardList';
import { Boundary } from './Boundary';
import { TOAST_EVENT } from './toast';
// ホワイトボード（Excalidraw）は大きいので、初めて開いたときに読む
const BoardEditor = lazy(() => import('./BoardEditor'));
import { NOTES_EVENT, isItem, item, itemSrc, setNoteTitles, viewItem } from './items';
import { curWs, findLeaf, isFresh, leafOfTab, leaves, loadUi, saveUi, useDesk, SIDE_MAX, SIDE_MIN, type Tab, type Ui } from './store';

const APP_URL = '../';           // 今の Daylog（Web版）
const ALIVE_MIN = 6;             // 裏で動かしておくパネルの中身の数（見えているものは必ず生かす。それより古いものは休ませて、開いたときに読み直す）
const hasSession = () => { try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };
// キーの名前をそろえる：Ctrl+Alt+数字は配列によって e.key が記号になるので code から。\ は JIS の「ろ」「￥」も同じに扱う
const keyOf = (e: KeyboardEvent) => e.altKey && /^Digit[1-9]$/.test(e.code) ? e.code.slice(5) : ['Backslash', 'IntlRo', 'IntlYen'].includes(e.code) ? '\\' : e.key.length === 1 ? e.key.toLowerCase() : e.key;
type Rect = { x: number; y: number; w: number; h: number };

// 古い版の Daylog がキャッシュから出てきたときも、下のタブ（画面の切り替え）を出さない
const EMBED_FALLBACK = 'html{--nav-h:0px}.nav{display:none!important}.frame,.frame.has-composer{padding-left:0!important}.composer{left:0!important}';
function patchOld(f: HTMLIFrameElement) {
  try {
    const d = f.contentDocument; if (!d || d.documentElement.classList.contains('embed') || d.getElementById('desk-embed')) return;
    const st = d.createElement('style'); st.id = 'desk-embed'; st.textContent = EMBED_FALLBACK; (d.head || d.documentElement).appendChild(st);
  } catch { /* 別の場所のページなら触らない */ }
}

export function App() {
  const [desk, dispatch] = useDesk();
  const [ui, setUi] = useState<Ui>(loadUi);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [pal, setPal] = useState(false);
  const [alive, setAlive] = useState<string[]>([]);
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const srcView = useRef(new Map<string, string>());
  const bodies = useRef(new Map<string, HTMLDivElement>());
  const stage = useRef<HTMLDivElement>(null);
  const [authed] = useState(hasSession);
  const [, setNotesVer] = useState(0);
  const [toastText, setToastText] = useState('');
  useEffect(() => { let tm: ReturnType<typeof setTimeout>; const on = (e: Event) => { setToastText(String((e as CustomEvent).detail)); clearTimeout(tm); tm = setTimeout(() => setToastText(''), 2400); }; addEventListener(TOAST_EVENT, on); return () => { removeEventListener(TOAST_EVENT, on); clearTimeout(tm); }; }, []);
  useEffect(() => { const on = () => setNotesVer(v => v + 1); addEventListener(NOTES_EVENT, on); return () => removeEventListener(NOTES_EVENT, on); }, []);
  const ws = curWs(desk);
  const deskRef = useRef(desk); deskRef.current = desk;
  const ls = leaves(ws.root);

  const setSide = useCallback((u: Partial<Ui>, save = true) => setUi(p => { const n = { ...p, ...u }; if (save) saveUi(n); return n; }), []);
  const toggleSide = useCallback(() => setUi(p => { const n = { ...p, sideOpen: !p.sideOpen }; saveUi(n); return n; }), []);
  const onWidth = useCallback((w: number, done?: boolean) => setSide({ sideW: Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, w))) }, !!done), [setSide]);

  // 最初に開いたときは「今日」のタブを1つ
  // 起動：?open=項目（タスクバーの右クリックのショートカットなど）ならそれを開く。初めてなら「今日」
  useEffect(() => {
    if (!authed) return;
    const o = new URLSearchParams(location.search).get('open');
    if (o && isItem(o)) { dispatch({ t: 'open', item: o }); const u = new URL(location.href); u.searchParams.delete('open'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
    else if (isFresh(desk)) dispatch({ t: 'open', item: 'view:today' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // すべてのタブ（ワークスペースをまたいで）
  const allTabs: Tab[] = desk.wss.flatMap(w => leaves(w.root).flatMap(l => l.tabs));
  const visible = ls.map(l => l.active).filter((t): t is string => !!t);
  const focusTid = findLeaf(ws.root, ws.focus)?.active ?? null;

  // 生かしておく中身：見えているもの＋新しく使った順
  const aliveKey = visible.join(',') + '|' + focusTid + '|' + allTabs.map(t => t.tid).join(',');
  useEffect(() => {
    setAlive(p => {
      const ids = new Set(allTabs.map(t => t.tid));
      const first = [...(focusTid ? [focusTid] : []), ...visible.filter(t => t !== focusTid)];
      const next = [...first, ...p.filter(t => !first.includes(t) && ids.has(t))].slice(0, Math.max(ALIVE_MIN, first.length));
      return next.length === p.length && next.every((t, i) => t === p[i]) ? p : next;
    });
  }, [aliveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { for (const tid of [...srcView.current.keys()]) if (!alive.includes(tid)) srcView.current.delete(tid); }, [alive]);

  // パネルの場所を測って、中身をその上に重ねる
  const measure = useCallback(() => {
    const s = stage.current?.getBoundingClientRect(); if (!s) return;
    const next: Record<string, Rect> = {};
    for (const [id, el] of bodies.current) { const r = el.getBoundingClientRect(); next[id] = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }
    setRects(p => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
  }, []);
  const ro = useRef<ResizeObserver | null>(null);
  if (!ro.current && typeof ResizeObserver !== 'undefined') ro.current = new ResizeObserver(() => measure());
  const bodyRef = useCallback((id: string, el: HTMLDivElement | null) => {
    const old = bodies.current.get(id);
    if (old && old !== el) { ro.current?.unobserve(old); bodies.current.delete(id); }
    if (el && old !== el) { bodies.current.set(id, el); ro.current?.observe(el); }
  }, []);
  useLayoutEffect(() => { measure(); });
  useEffect(() => { const el = stage.current; if (el) ro.current?.observe(el); addEventListener('resize', measure); return () => removeEventListener('resize', measure); }, [measure, authed]);

  // パネルの中の Daylog からの知らせ：画面が変わった・ショートカット
  const keyRef = useRef<(k: string, shift: boolean, alt: boolean) => boolean>(() => false);
  const tidOfWin = (win: MessageEventSource | Window | null) => [...frames.current].find(([, f]) => f.contentWindow === win)?.[0];
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || !e.data || e.data.src !== 'daylog') return;
      const tid = tidOfWin(e.source); if (!tid) return;
      if (e.data.type === 'view') { const it = viewItem(String(e.data.view)); if (it) dispatch({ t: 'navigated', tid, item: it }); }
      if (e.data.type === 'item' && isItem(e.data.item)) dispatch({ t: 'navigated', tid, item: e.data.item });
      if (e.data.type === 'notes') setNoteTitles(e.data.list);
      if (e.data.type === 'open' && isItem(e.data.item)) {
        const l = leafOfTab(curWs(deskRef.current).root, tid); if (l) dispatch({ t: 'focus', leaf: l.id });
        dispatch(e.data.split ? { t: 'openSplit', item: e.data.item } : { t: 'open', item: e.data.item, newTab: true });
      }
      if (e.data.type === 'key') keyRef.current(String(e.data.key), !!e.data.shift, !!e.data.alt);
    };
    addEventListener('message', on); return () => removeEventListener('message', on);
  }, [dispatch]);

  // パネルの中を押したら、そのパネルを選ぶ（iframe の中の押下は外に届かないので、フォーカスの移り先で見る）
  useEffect(() => {
    const on = () => setTimeout(() => {
      const a = document.activeElement; if (!(a instanceof HTMLIFrameElement)) return;
      const tid = [...frames.current].find(([, f]) => f === a)?.[0]; if (!tid) return;
      const l = leafOfTab(curWs(deskRef.current).root, tid); if (l) dispatch({ t: 'focus', leaf: l.id });
    }, 0);
    addEventListener('blur', on); return () => removeEventListener('blur', on);
  }, [dispatch]);

  // ショートカット（PC画面の上でも、パネルの中からでも同じ）
  keyRef.current = (k, shift, alt) => {
    if (alt && /^[1-9]$/.test(k)) { const w = desk.wss[Number(k) - 1]; if (w) dispatch({ t: 'wsSwitch', id: w.id }); return true; }
    if (alt) return false;
    if (k === 'b') { toggleSide(); return true; }
    if (k === 'k') { setPal(v => !v); return true; }
    if (k === 'Tab') { dispatch({ t: 'cycle', dir: shift ? -1 : 1 }); return true; }
    if (k === 't' && shift) { dispatch({ t: 'restore' }); return true; }
    if (k === 't') { dispatch({ t: 'open', item: 'view:today', newTab: true }); return true; } // 新しいタブ（ホーム画面のアプリとして開いたときに効く。ブラウザのタブではブラウザが先に取る）
    if (k === '\\' && focusTid) { dispatch({ t: 'split', tid: focusTid, dir: shift ? 'v' : 'h' }); return true; }
    if (/^[1-9]$/.test(k)) { dispatch({ t: 'focusNth', n: Number(k) - 1 }); return true; }
    if (k === 'w' && !shift) { const l = findLeaf(ws.root, ws.focus); const a = l?.tabs.find(t => t.tid === l.active); if (a && !a.pinned) dispatch({ t: 'close', tid: a.tid }); return true; }
    return false;
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = keyOf(e);
      if (keyRef.current(k, e.shiftKey, e.altKey)) e.preventDefault();
    };
    addEventListener('keydown', on, true); return () => removeEventListener('keydown', on, true);
  }, []);

  // 選んだパネルの中身にフォーカスを移す（キーボードでそのまま操作できるように）
  useEffect(() => { const f = focusTid && frames.current.get(focusTid); if (f && !pal && !menu && document.activeElement !== f) requestAnimationFrame(() => f.focus()); }, [focusTid, desk.cur]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const t = allTabs.find(x => x.tid === focusTid); document.title = `${t ? item(t.item)?.title + ' - ' : ''}${ws.name} - Daylog`; });

  if (!authed) {
    return (
      <div className="login">
        <img src="../icons/icon-192.png" alt="" width={64} height={64} />
        <h1>Daylog</h1>
        <a className="btn-main" href={APP_URL}><LogIn size={16} />ログイン</a>
      </div>
    );
  }

  const shown = new Map(ls.filter(l => l.active).map(l => [l.active as string, l.id]));
  return (
    <div className="shell" style={{ ['--side' as string]: (ui.sideOpen ? ui.sideW : 64) + 'px' }}>
      <Sidebar desk={desk} dispatch={dispatch} open={ui.sideOpen} width={ui.sideW} onToggle={toggleSide} onWidth={onWidth} onMenu={setMenu} />
      <main className="work">
        <div className="stage" ref={stage}>
          <Layout key={ws.id} root={ws.root} focus={ws.focus} canRestore={desk.closed.length > 0} dispatch={dispatch} onMenu={setMenu} bodyRef={bodyRef} />
          <div className="frames">
            {allTabs.filter(t => alive.includes(t.tid)).map(t => {
              const it = item(t.item)!;
              if (it.kind === 'native') {
                const leafId = shown.get(t.tid); const r = leafId ? rects[leafId] : undefined;
                return (
                  <div key={t.tid} className="native" hidden={!r} data-tid={t.tid} style={r ? { left: r.x, top: r.y, width: r.w, height: r.h } : undefined}
                    onPointerDownCapture={() => { const l = leafOfTab(curWs(deskRef.current).root, t.tid); if (l) dispatch({ t: 'focus', leaf: l.id }); }}>
                    <Boundary name={it.board ? 'board' : 'boards'}>{it.board ? <Suspense fallback={<div className="bd-msg">読み込み中</div>}><BoardEditor id={it.board} /></Suspense> : <BoardList dispatch={dispatch} onMenu={setMenu} />}</Boundary>
                  </div>
                );
              }
              if (!srcView.current.has(t.tid)) srcView.current.set(t.tid, itemSrc(item(t.item)!));
              const leafId = shown.get(t.tid); const r = leafId ? rects[leafId] : undefined;
              return (
                <iframe key={t.tid} title={item(t.item)?.title} hidden={!r} data-tid={t.tid}
                  style={r ? { left: r.x, top: r.y, width: r.w, height: r.h } : undefined}
                  src={`${APP_URL}${srcView.current.get(t.tid)}`}
                  onLoad={e => patchOld(e.currentTarget)}
                  ref={el => { if (el) frames.current.set(t.tid, el); else frames.current.delete(t.tid); }} />
              );
            })}
          </div>
        </div>
      </main>
      {menu && <Menu menu={menu} onClose={() => setMenu(null)} />}
      {toastText && <div className="toast" role="status">{toastText}</div>}
      {pal && <Palette desk={desk} dispatch={dispatch} onClose={() => setPal(false)} onToggleSide={toggleSide} />}
    </div>
  );
}
