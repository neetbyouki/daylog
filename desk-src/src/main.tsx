import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// スマホなど狭い画面は、今の Daylog の画面へ
if (matchMedia('(max-width: 759px)').matches && !new URLSearchParams(location.search).has('force')) location.replace('../');
else {
  // ホーム画面用（今の Daylog と同じ sw.js。一度開いたファイルはつながらないときも出せる）
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}
