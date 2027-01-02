// 画面の下に短く出す知らせ（状態・結果だけ）
export const TOAST_EVENT = 'daylog-desk-toast';
export const toast = (text: string) => window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: text }));
