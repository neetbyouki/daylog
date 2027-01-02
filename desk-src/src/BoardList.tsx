// ホワイトボードの一覧：保存先のフォルダ・ボードの一覧・新規・名前の変更・削除
import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Plus, Shapes, PencilLine, Trash2, ShieldCheck, HardDrive, Copy, RefreshCw } from 'lucide-react';
import * as B from './boards';
import { setBoardTitles } from './items';
import type { Act } from './store';
import type { MenuState } from './Menu';
import { toast } from './toast';

const ago = (t: number) => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function BoardList({ dispatch, onMenu }: { dispatch: (a: Act) => void; onMenu: (m: MenuState) => void }) {
  const [fs, setFs] = useState<B.FolderState | null>(null);
  const [bk, setBk] = useState<B.BackupState | null>(null);
  const [list, setList] = useState<B.BoardMeta[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try {
      const st = await B.folderState(); setFs(st);
      setBk(await B.backupState().catch(() => null));
      if (st.kind === 'prompt') { setList(null); return; }
      const l = await B.listBoards(); setList(l); setBoardTitles(l.map(b => ({ id: b.id, name: b.name })), false);
      setErr('');
    } catch (e) { setErr('読み込み失敗（' + ((e as Error).message || 'フォルダを確認') + '）'); }
  }, []);
  useEffect(() => { load(); return B.onChange(load); }, [load]);

  const create = async () => {
    const n = (list?.length ?? 0) + 1;
    const b = await B.newBoard(`ボード ${n}`);
    dispatch({ t: 'open', item: `board:${b.id}`, newTab: true });
  };
  const pick = async () => { try { const st = await B.pickFolder(); toast(`保存先：${st.kind === 'ok' ? st.name : ''}`); } catch (e) { if ((e as Error).name !== 'AbortError') toast('フォルダ選択失敗（' + (e as Error).message + '）'); } };
  const pickBk = async () => { try { await B.pickBackup(); toast('控えを作成'); load(); } catch (e) { if ((e as Error).name !== 'AbortError') toast('控えの選択失敗（' + (e as Error).message + '）'); } };
  const runBk = async () => { try { const n = await B.backupAll(); toast(`控えを更新（${n} 件）`); } catch (e) { toast('控え失敗（' + (e as Error).message + '）'); } load(); };
  const menu = (b: B.BoardMeta, e: React.MouseEvent) => {
    e.preventDefault();
    onMenu({ x: e.clientX, y: e.clientY, items: [
      { label: '開く', icon: Shapes, act: () => dispatch({ t: 'open', item: `board:${b.id}` }) },
      { label: '新しいタブで開く', icon: Plus, act: () => dispatch({ t: 'open', item: `board:${b.id}`, newTab: true }) },
      { label: '名前を変更', icon: PencilLine, act: () => setEditing(b.id), sep: true },
      { label: '削除', icon: Trash2, danger: true, act: async () => { await B.deleteBoard(b.id); toast(fs?.kind === 'ok' ? 'ボードを削除（trash フォルダに移動）' : 'ボードを削除'); } },
    ] });
  };

  return (
    <div className="bl">
      <header className="bl-head">
        <h1>ホワイトボード</h1>
        <button className="btn-main" onClick={create} disabled={fs?.kind === 'prompt'}><Plus size={16} />新規ボード</button>
      </header>
      <div className="bl-where" title={fs?.kind === 'ok' ? 'ボードは boards、画像は images、削除したボードは trash に入る' : fs?.kind === 'unsupported' ? 'フォルダへの保存は Chrome・Edge だけ' : 'フォルダを選ぶまではこのブラウザの中に保存'}>
        {fs?.kind === 'ok' ? <FolderOpen size={16} /> : <HardDrive size={16} />}
        <span className="bl-where-l">保存先</span>
        <span className="bl-where-v">{!fs ? '…' : fs.kind === 'ok' ? fs.name : fs.kind === 'prompt' ? `${fs.name}（許可待ち）` : 'このブラウザの中'}</span>
        <span className="tabs-gap" />
        {fs?.kind === 'prompt' && <button className="btn-sub" onClick={async () => { if (!(await B.grant())) toast('許可なし'); }}><ShieldCheck size={16} />許可</button>}
        {(fs?.kind === 'none' || fs?.kind === 'ok' || fs?.kind === 'prompt') && <button className="btn-sub" onClick={pick}><FolderOpen size={16} />{fs.kind === 'none' ? 'フォルダを選択' : 'フォルダを変更'}</button>}
      </div>
      {bk && bk.kind !== 'unsupported' && (
        <div className="bl-where" title="保存するたびに、もう1つのフォルダにも同じものを書く。控えからは消さない。Google ドライブや OneDrive が同期しているフォルダなら、ネットにも残る">
          <Copy size={16} />
          <span className="bl-where-l">控え</span>
          <span className={'bl-where-v' + (bk.kind === 'ok' && bk.err ? ' bad' : '')}>{bk.kind === 'none' ? 'なし' : bk.kind === 'prompt' ? `${bk.name}（許可待ち）` : bk.err ? `控え失敗（${bk.err.slice(0, 40)}）` : `${bk.name}${bk.at ? ' · ' + ago(bk.at) : ''}`}</span>
          <span className="tabs-gap" />
          {bk.kind === 'prompt' && <button className="btn-sub" onClick={async () => { if (!(await B.grantBackup())) toast('許可なし'); load(); }}><ShieldCheck size={16} />許可</button>}
          {bk.kind === 'ok' && <button className="btn-sub" onClick={runBk}><RefreshCw size={16} />今すぐ控え</button>}
          <button className="btn-sub" onClick={pickBk}><FolderOpen size={16} />{bk.kind === 'none' ? '控えを選択' : '控えを変更'}</button>
        </div>
      )}
      {err && <div className="bl-err">{err}</div>}
      {list && list.length === 0 && <div className="bl-none">ボードなし</div>}
      {list && list.length > 0 && (
        <div className="bl-grid">
          {list.map(b => editing === b.id ? (
            <input key={b.id} className="bl-rename" defaultValue={b.name} autoFocus maxLength={60} aria-label="ボードの名前"
              onFocus={e => e.currentTarget.select()}
              onBlur={async e => { const v = e.currentTarget.value; setEditing(null); if (v.trim() && v !== b.name) await B.renameBoard(b.id, v); }}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = b.name; e.currentTarget.blur(); } }} />
          ) : (
            <button key={b.id} className="bl-card" onClick={e => dispatch({ t: 'open', item: `board:${b.id}`, newTab: e.ctrlKey || e.metaKey })} onContextMenu={e => menu(b, e)} onDoubleClick={e => { e.preventDefault(); }}>
              <Shapes size={24} strokeWidth={1.5} /><span className="bl-name">{b.name}</span><span className="bl-when">{ago(b.updatedAt)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
