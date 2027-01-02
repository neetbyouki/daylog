import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PC画面（desk/）。GitHub Pages の /daylog/desk/ に置くので、相対パスで組み立てる
export default defineConfig({
  base: './',
  plugins: [react()],
  // ホワイトボード（Excalidraw）は BoardEditor を開いたときに読む（lazy）。最初に読むのは小さいファイルだけ
  build: {
    outDir: '../desk', emptyOutDir: true, target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 4000,
  },
});
