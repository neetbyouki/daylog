# PC画面（desk/）の元

PC 用の画面（サイドバー・タブ・パネル）。Vite + React + TypeScript。スマホの画面と claude.ai 版は今まで通り（ここは使わない）。

- 組み立て：`cd desk-src && npm install && npm run build` → `../desk/` に出る。**`desk/` も commit する**（GitHub Pages は組み立てをしないで、そのまま出す）
- 開く場所：`https://<Pages の場所>/desk/`。幅が 760px より狭いと今の画面へ移る
- パネルの中は今の Daylog を `../?embed=<画面>` で開く（app/core.js の `EMBED`）。中で画面が変わると `postMessage({src:'daylog', type:'view'})`、PC画面のショートカットは `type:'key'` で知らせる
- 端末に保存するもの：`daylog-desk-v1`（タブ・閉じたタブ・最近・ピン留め）、`daylog-desk-ui`（サイドバーの開閉と幅）。記録の中身は持たない
- テスト：`node tests/run.js desk`（先に組み立てておく）

| ファイル | 中身 |
|---|---|
| `src/App.tsx` | シェル本体（パネルの管理・知らせ・ショートカット） |
| `src/store.ts` | タブ・最近・ピン留めの状態と保存 |
| `src/Sidebar.tsx` / `src/TabBar.tsx` / `src/Menu.tsx` / `src/Palette.tsx` | サイドバー／タブ／右クリックメニュー／コマンド検索 |
| `src/items.tsx` | 開けるもの（今は Daylog の画面だけ） |
