// ホワイトボードの置き場（PC画面だけ）
// - 保存先のフォルダ（E: など）を選ぶと、ボードは boards/<番号>.excalidraw、画像は images/<番号>.<拡張子> に置く（File System Access API。Chrome・Edge）
// - フォルダを選ぶまでは、このブラウザの中（IndexedDB）に置く。フォルダを選んだら、そこへ移す
// - 記録の中身（Daylog のデータベース）には何も送らない
export interface BoardMeta { id: string; name: string; updatedAt: number }
export interface BinaryFile { id: string; mimeType: string; dataURL: string; created: number }
export interface Scene { elements: unknown[]; appState: Record<string, unknown>; fileIds: string[] }
export interface BoardDoc extends BoardMeta { scene: Scene }

const DB = 'daylog-desk', VER = 1;
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['kv', 'boards', 'files']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function idb<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode); const s = tx.objectStore(store); const r = f(s);
    tx.oncomplete = () => res((r ? r.result : undefined) as T); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}
const kvGet = <T>(k: string) => idb<T | undefined>('kv', 'readonly', s => s.get(k));
const kvSet = (k: string, v: unknown) => idb('kv', 'readwrite', s => { s.put(v, k); });

/* ───── 保存先のフォルダ ───── */
type Dir = FileSystemDirectoryHandle & { queryPermission?: (o: unknown) => Promise<PermissionState>; requestPermission?: (o: unknown) => Promise<PermissionState> };
export type FolderState = { kind: 'none' } | { kind: 'unsupported' } | { kind: 'prompt'; name: string } | { kind: 'ok'; name: string };
export const canPick = () => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
let folder: Dir | null = null; let folderOk = false;
const listeners = new Set<() => void>();
export const onChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const changed = () => listeners.forEach(f => f());

async function perm(h: Dir, ask: boolean): Promise<boolean> {
  const o = { mode: 'readwrite' };
  if (!h.queryPermission) return true; // 許可のしくみがない置き場（テストで使う端末の中の置き場など）
  if ((await h.queryPermission(o)) === 'granted') return true;
  return ask && !!h.requestPermission && (await h.requestPermission(o)) === 'granted';
}
export async function folderState(): Promise<FolderState> {
  if (!folder) folder = (await kvGet<Dir>('folder').catch(() => undefined)) ?? null;
  if (!folder) return canPick() ? { kind: 'none' } : { kind: 'unsupported' };
  folderOk = await perm(folder, false).catch(() => false);
  return folderOk ? { kind: 'ok', name: folder.name } : { kind: 'prompt', name: folder.name };
}
// フォルダを選ぶ（押したときだけ呼べる）。選んだら、ブラウザの中にあるボードと画像をそこへ移す
export async function pickFolder(): Promise<FolderState> {
  const pick = (window as unknown as { showDirectoryPicker: (o: unknown) => Promise<Dir> }).showDirectoryPicker;
  const h = await pick({ id: 'daylog-boards', mode: 'readwrite', startIn: 'documents' });
  if (!(await perm(h, true))) throw new Error('フォルダの許可なし');
  folder = h; folderOk = true; await kvSet('folder', h);
  await migrate();
  changed();
  return { kind: 'ok', name: h.name };
}
export async function grant(): Promise<boolean> {
  if (!folder) return false;
  folderOk = await perm(folder, true).catch(() => false);
  if (folderOk) { await migrate(); changed(); }
  return folderOk;
}
export async function forgetFolder() { folder = null; folderOk = false; await kvSet('folder', null); changed(); }
const sub = async (name: 'boards' | 'images') => folder!.getDirectoryHandle(name, { create: true });
const useFolder = () => !!folder && folderOk;

/* ───── 画像 ───── */
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif' };
const safe = (id: string) => /^[A-Za-z0-9_-]{1,80}$/.test(id);
function toBlob(dataURL: string): Blob {
  const [head, b64] = dataURL.split(','); const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: mime });
}
const toDataURL = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Blob | string) {
  const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(data); await w.close();
}
async function exists(dir: FileSystemDirectoryHandle, name: string) { try { await dir.getFileHandle(name); return true; } catch { return false; } }

export async function putFiles(files: BinaryFile[]) {
  for (const f of files) {
    if (!safe(f.id) || !f.dataURL?.startsWith('data:')) continue;
    if (useFolder()) {
      const dir = await sub('images'); const name = `${f.id}.${EXT[f.mimeType] ?? 'bin'}`;
      if (!(await exists(dir, name))) await writeFile(dir, name, toBlob(f.dataURL));
    } else await idb('files', 'readwrite', s => { s.put(f, f.id); });
    await mirror(async dir => { const im = await dir.getDirectoryHandle('images', { create: true }); const name = `${f.id}.${EXT[f.mimeType] ?? 'bin'}`; if (!(await exists(im, name))) await writeFile(im, name, toBlob(f.dataURL)); });
  }
}
export async function getFiles(ids: string[]): Promise<BinaryFile[]> {
  const out: BinaryFile[] = [];
  let names: Map<string, string> | null = null;
  for (const id of ids) {
    if (!safe(id)) continue;
    const local = await idb<BinaryFile | undefined>('files', 'readonly', s => s.get(id)).catch(() => undefined);
    if (local) { out.push(local); continue; }
    if (!useFolder()) continue;
    const dir = await sub('images');
    if (!names) { names = new Map(); for await (const [n] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) names.set(n.replace(/\.[^.]+$/, ''), n); }
    const n = names.get(id); if (!n) continue;
    const file = await (await dir.getFileHandle(n)).getFile();
    out.push({ id, mimeType: file.type || Object.keys(EXT).find(k => EXT[k] === n.split('.').pop()) || 'image/png', dataURL: await toDataURL(file), created: file.lastModified });
  }
  return out;
}

/* ───── ボード ───── */
// フォルダに置く形：Excalidraw の .excalidraw と同じ（Excalidraw のサイトでもそのまま開ける）。画像は中に入れず、images/ に置く
const toFile = (b: BoardDoc) => JSON.stringify({ type: 'excalidraw', version: 2, source: 'daylog', elements: b.scene.elements, appState: b.scene.appState, files: {}, daylog: { id: b.id, name: b.name, updatedAt: b.updatedAt, fileIds: b.scene.fileIds } });
function fromFile(id: string, text: string, mtime: number): BoardDoc | null {
  try {
    const j = JSON.parse(text); if (!j || j.type !== 'excalidraw' || !Array.isArray(j.elements)) return null;
    const d = j.daylog || {};
    const fileIds = Array.isArray(d.fileIds) ? d.fileIds : [...new Set(j.elements.map((e: { fileId?: string }) => e.fileId).filter(Boolean))] as string[];
    return { id, name: typeof d.name === 'string' && d.name ? d.name : id, updatedAt: Number(d.updatedAt) || mtime, scene: { elements: j.elements, appState: j.appState || {}, fileIds } };
  } catch { return null; }
}

export async function listBoards(): Promise<BoardMeta[]> {
  if (useFolder()) {
    const dir = await sub('boards'); const out: BoardMeta[] = [];
    for await (const [n, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (h.kind !== 'file' || !n.endsWith('.excalidraw')) continue; const id = n.slice(0, -11); if (!safe(id)) continue;
      const f = await (h as FileSystemFileHandle).getFile(); const b = fromFile(id, await f.text(), f.lastModified);
      if (b) out.push({ id, name: b.name, updatedAt: b.updatedAt });
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const all = await idb<BoardDoc[]>('boards', 'readonly', s => s.getAll());
  return all.map(b => ({ id: b.id, name: b.name, updatedAt: b.updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function getBoard(id: string): Promise<BoardDoc | null> {
  if (!safe(id)) return null;
  if (useFolder()) {
    try { const f = await (await (await sub('boards')).getFileHandle(`${id}.excalidraw`)).getFile(); return fromFile(id, await f.text(), f.lastModified); } catch { return null; }
  }
  return (await idb<BoardDoc | undefined>('boards', 'readonly', s => s.get(id))) ?? null;
}
export async function putBoard(b: BoardDoc) {
  if (!safe(b.id)) throw new Error('ボードの番号が不正');
  if (useFolder()) await writeFile(await sub('boards'), `${b.id}.excalidraw`, toFile(b));
  else await idb('boards', 'readwrite', s => { s.put(b, b.id); });
  await mirror(async dir => writeFile(await dir.getDirectoryHandle('boards', { create: true }), `${b.id}.excalidraw`, toFile(b)));
  changed();
}
export async function newBoard(name: string): Promise<BoardMeta> {
  const b: BoardDoc = { id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.slice(0, 60), updatedAt: Date.now(), scene: { elements: [], appState: {}, fileIds: [] } };
  await putBoard(b); return b;
}
export async function renameBoard(id: string, name: string) { const b = await getBoard(id); if (!b || !name.trim()) return; await putBoard({ ...b, name: name.trim().slice(0, 60), updatedAt: Date.now() }); }
// 削除：フォルダでは trash/ に移す（すぐには消えない）。ブラウザの中なら消す
export async function deleteBoard(id: string) {
  const b = await getBoard(id); if (!b) return;
  if (useFolder()) {
    const trash = await folder!.getDirectoryHandle('trash', { create: true });
    await writeFile(trash, `${id}.excalidraw`, toFile(b));
    await (await sub('boards')).removeEntry(`${id}.excalidraw`);
  } else await idb('boards', 'readwrite', s => { s.delete(id); });
  changed();
}
// ブラウザの中にあるものをフォルダへ移す
async function migrate() {
  if (!useFolder()) return;
  const boards = await idb<BoardDoc[]>('boards', 'readonly', s => s.getAll());
  const files = await idb<BinaryFile[]>('files', 'readonly', s => s.getAll());
  const bd = await sub('boards'), im = await sub('images');
  for (const f of files) { const name = `${f.id}.${EXT[f.mimeType] ?? 'bin'}`; if (safe(f.id) && !(await exists(im, name))) await writeFile(im, name, toBlob(f.dataURL)); }
  for (const b of boards) if (safe(b.id) && !(await exists(bd, `${b.id}.excalidraw`))) await writeFile(bd, `${b.id}.excalidraw`, toFile(b));
  await idb('files', 'readwrite', s => { s.clear(); });
  await idb('boards', 'readwrite', s => { s.clear(); });
}

/* ───── 控えのフォルダ（保存先のほかにもう1つ。E: が壊れても残るように） ─────
   ・保存するたびに、同じ形（boards/・images/）で控えにも書く。控えからは消さない（削除したボードも控えには残る）
   ・Google ドライブ（パソコン版）や OneDrive が同期しているフォルダを選べば、ネットにも残る
   ・控えに書けなくても、保存そのものは止めない（状態に「控え失敗」と出す） */
export type BackupState = FolderState & { at?: number; err?: string };
let backup: Dir | null = null; let backupOk = false; let backupErr = ''; let backupAt = 0;
async function mirror(f: (dir: FileSystemDirectoryHandle) => Promise<unknown>) {
  if (!backup || !backupOk) return;
  try { await f(backup); backupErr = ''; backupAt = Date.now(); await kvSet('backupAt', backupAt); }
  catch (e) { backupErr = (e as Error).message || '書き込み失敗'; }
}
export async function backupState(): Promise<BackupState> {
  if (!backup) backup = (await kvGet<Dir>('backup').catch(() => undefined)) ?? null;
  if (!backupAt) backupAt = (await kvGet<number>('backupAt').catch(() => undefined)) ?? 0;
  if (!backup) return canPick() ? { kind: 'none' } : { kind: 'unsupported' };
  backupOk = await perm(backup, false).catch(() => false);
  return backupOk ? { kind: 'ok', name: backup.name, at: backupAt || undefined, err: backupErr || undefined } : { kind: 'prompt', name: backup.name };
}
export async function pickBackup(): Promise<BackupState> {
  const pick = (window as unknown as { showDirectoryPicker: (o: unknown) => Promise<Dir> }).showDirectoryPicker;
  const h = await pick({ id: 'daylog-backup', mode: 'readwrite', startIn: 'documents' });
  if (!(await perm(h, true))) throw new Error('フォルダの許可なし');
  if (folder && (await folder.isSameEntry(h))) throw new Error('保存先と同じフォルダ');
  backup = h; backupOk = true; await kvSet('backup', h);
  await backupAll();
  return backupState();
}
export async function grantBackup(): Promise<boolean> {
  if (!backup) return false;
  backupOk = await perm(backup, true).catch(() => false);
  if (backupOk) await backupAll();
  changed(); return backupOk;
}
export async function forgetBackup() { backup = null; backupOk = false; await kvSet('backup', null); changed(); }
// 今あるボードと画像を全部控えに写す（ボードは上書き、画像はないものだけ）。写した数を返す
export async function backupAll(): Promise<number> {
  if (!backup || !backupOk) return 0;
  let n = 0;
  const list = await listBoards();
  for (const m of list) {
    const b = await getBoard(m.id); if (!b) continue;
    const files = await getFiles(b.scene.fileIds);
    await mirror(async dir => {
      await writeFile(await dir.getDirectoryHandle('boards', { create: true }), `${b.id}.excalidraw`, toFile(b));
      const im = await dir.getDirectoryHandle('images', { create: true });
      for (const f of files) { const name = `${f.id}.${EXT[f.mimeType] ?? 'bin'}`; if (!(await exists(im, name))) await writeFile(im, name, toBlob(f.dataURL)); }
    });
    if (!backupErr) n++;
  }
  changed();
  if (backupErr) throw new Error(backupErr);
  return n;
}
