// ホワイトボード：Excalidraw をそのまま使う。書いたら少し待って保存（ボードは .excalidraw、画像は別のファイル）
import { useEffect, useRef, useState } from 'react';
import { Excalidraw, MainMenu } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { Table2, Network, FileDown } from 'lucide-react';
import * as B from './boards';
import { setBoardTitles } from './items';
import { toast } from './toast';

type Api = { getSceneElements(): readonly { id: string; version: number; isDeleted?: boolean; fileId?: string | null }[]; getAppState(): Record<string, unknown>; getFiles(): Record<string, B.BinaryFile>; addFiles(f: B.BinaryFile[]): void; updateScene(s: unknown): void };
// 保存する見た目の設定（ほかは毎回初めの状態）
const KEEP = ['viewBackgroundColor', 'gridSize', 'gridModeEnabled', 'scrollX', 'scrollY', 'zoom', 'currentItemStrokeColor', 'currentItemBackgroundColor', 'currentItemFontFamily'];
const NOT_YET = 'この機能はまだありません';

export default function BoardEditor({ id }: { id: string }) {
  const [doc, setDoc] = useState<{ b: B.BoardDoc; files: B.BinaryFile[] } | null | 'missing' | 'prompt'>(null);
  const [status, setStatus] = useState('');
  const api = useRef<Api | null>(null);
  const last = useRef({ v: -1, files: new Set<string>(), timer: 0 as unknown as ReturnType<typeof setTimeout>, name: '' });

  const load = async () => {
    const st = await B.folderState();
    if (st.kind === 'prompt') { setDoc('prompt'); return; }
    const b = await B.getBoard(id); if (!b) { setDoc('missing'); return; }
    const files = await B.getFiles(b.scene.fileIds);
    last.current.files = new Set(files.map(f => f.id)); last.current.name = b.name;
    last.current.v = b.scene.elements.reduce((s: number, e) => s + ((e as { version?: number }).version ?? 0), 0);
    setBoardTitles([{ id: b.id, name: b.name }], false);
    setDoc({ b, files });
  };
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // 一覧で削除されたら「ボードなし」にする（開いたままのタブが書き戻さないように）
  useEffect(() => B.onChange(async () => { if (!(await B.getBoard(id))) { clearTimeout(last.current.timer); setDoc('missing'); } }), [id]);

  const save = async () => {
    const a = api.current; if (!a || typeof doc !== 'object' || !doc) return;
    const els = a.getSceneElements().filter(e => !e.isDeleted);
    const v = a.getSceneElements().reduce((s, e) => s + e.version, 0);
    if (v === last.current.v) return;
    setStatus('保存中');
    try {
      const all = a.getFiles(); const fileIds = [...new Set(els.map(e => e.fileId).filter((x): x is string => !!x))];
      const fresh = fileIds.filter(f => !last.current.files.has(f) && all[f]).map(f => all[f]);
      if (fresh.length) { await B.putFiles(fresh); fresh.forEach(f => last.current.files.add(f.id)); }
      const st = a.getAppState(); const appState: Record<string, unknown> = {}; for (const k of KEEP) if (k in st) appState[k] = st[k];
      const cur = await B.getBoard(id); // 名前は一覧で変えられるので、今の名前を使う
      if (!cur) { setDoc('missing'); setStatus(''); return; } // 削除済み：書き戻さない
      await B.putBoard({ id, name: cur.name, updatedAt: Date.now(), scene: { elements: els as unknown[], appState, fileIds } });
      last.current.v = v; setStatus('保存済み'); setTimeout(() => setStatus(s => (s === '保存済み' ? '' : s)), 1500);
    } catch (e) { setStatus('保存失敗（' + ((e as Error).message || 'フォルダを確認') + '）'); }
  };
  const saveRef = useRef(save); saveRef.current = save;
  // 閉じる・隠れる前に送る
  useEffect(() => { const f = () => { clearTimeout(last.current.timer); saveRef.current(); }; addEventListener('pagehide', f); document.addEventListener('visibilitychange', f); return () => { f(); removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', f); }; }, []);

  if (doc === null) return <div className="bd-msg">読み込み中</div>;
  if (doc === 'missing') return <div className="bd-msg">ボードなし（削除済み、または保存先が別）</div>;
  if (doc === 'prompt') return <div className="bd-msg"><span>保存先の許可待ち</span><button className="btn-sub" onClick={async () => { if (await B.grant()) load(); else toast('許可なし'); }}>許可</button></div>;

  const a = doc.b.scene.appState as Record<string, unknown>;
  return (
    <div className="bd">
      <Excalidraw
        excalidrawAPI={x => { api.current = x as unknown as Api; if (new URLSearchParams(location.search).has('test')) (window as unknown as Record<string, unknown>)['__board_' + id] = x; }}
        initialData={{ elements: doc.b.scene.elements as never, appState: { ...a, theme: 'dark', collaborators: new Map() } as never, files: Object.fromEntries(doc.files.map(f => [f.id, f])) as never, scrollToContent: !('scrollX' in a) }}
        theme="dark" langCode="ja-JP" name={doc.b.name}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, export: { saveFileToDisk: true } } }}
        onChange={() => { clearTimeout(last.current.timer); last.current.timer = setTimeout(() => saveRef.current(), 800); }}
        renderTopRightUI={() => (
          <div className="bd-top">
            {status && <span className={'bd-st' + (status.startsWith('保存失敗') ? ' bad' : '')} aria-live="polite">{status}</span>}
            <button className="bd-b" title="表" aria-label="表" onClick={() => toast(NOT_YET)}><Table2 size={16} /></button>
            <button className="bd-b" title="マインドマップ" aria-label="マインドマップ" onClick={() => toast(NOT_YET)}><Network size={16} /></button>
            <button className="bd-b" title="PDF書き出し" aria-label="PDF書き出し" onClick={() => toast(NOT_YET)}><FileDown size={16} /></button>
          </div>
        )}>
        <MainMenu>
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
