// タブのドラッグ（パネルをまたいで動かす・パネルの端に落として分割する）の共有の状態
export const TAB_MIME = 'application/x-daylog-tab';
export const dnd: { tid: string | null } = { tid: null };
export const startTabDrag = (tid: string) => { dnd.tid = tid; document.body.classList.add('dragtab'); window.dispatchEvent(new Event('daylog-dragtab')); };
export const endTabDrag = () => { dnd.tid = null; document.body.classList.remove('dragtab'); window.dispatchEvent(new Event('daylog-dragtab')); };
