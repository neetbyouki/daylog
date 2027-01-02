# PC画面（desk/）の元

PC 用の画面（サイドバー・ワークスペース・分割したパネル・パネルごとのタブ）。Vite + React + TypeScript。スマホの画面と claude.ai 版は今まで通り（ここは使わない）。

- 組み立て：`cd desk-src && npm install && npm run build` → `../desk/` に出る。**`desk/` も commit する**（GitHub Pages は組み立てをしないで、そのまま出す）
- 開く場所：`https://<Pages の場所>/desk/`。幅が 760px より狭いと今の画面へ移る
- パネルの中は今の Daylog を `../?embed=<画面>`（ノートは `&note=番号`）で開く（app/core.js の `EMBED`・`deskSync`）。中からの知らせ：`type:'item'`（今出しているもの。`view:○○` か `note:番号`）、`'notes'`（ノートの名前の一覧）、`'open'`（ノートのリンクの Ctrl+クリック＝新しいタブ、Ctrl+Shift＝右に分割）、`'key'`（PC画面のショートカット）、`'view'`（前からの形）
- 端末に保存するもの：`daylog-desk-v2`（ワークスペース＝パネルの木（分割の向き・割合・パネルごとのタブ）、閉じたタブ・最近・ピン留め）、`daylog-desk-ui`（サイドバーの開閉と幅）。記録の中身は持たない。Phase 1 の `daylog-desk-v1` は最初に開いたときに引き継ぐ
- パネルの中身（iframe）はパネルの木の中に置かず、上の層（`.frames`）に重ねてパネルの場所に合わせる。分割・移動・大きさの変更で読み直さないため
- 古い版の Daylog（`EMBED` がない）がキャッシュから出ても、PC画面が下のタブを消す CSS を入れる（`patchOld`）
- ショートカット：Ctrl+B サイドバー／Ctrl+K 検索／Ctrl+\ 右に分割（Shift で下）／Ctrl+1〜9 パネル／Ctrl+Alt+1〜9 ワークスペース／Ctrl+Tab タブ／Ctrl+Shift+T 閉じたタブ
- テスト：`node tests/run.js desk`（先に組み立てておく）

| ファイル | 中身 |
|---|---|
| `src/App.tsx` | シェル本体（パネルの管理・知らせ・ショートカット） |
| `src/store.ts` | ワークスペース・パネルの木・タブ・最近・ピン留めの状態と保存（操作はすべて `reduce`） |
| `src/Layout.tsx` | パネルの木・境目・タブを落とす場所 |
| `src/dnd.ts` | タブのドラッグの共有の状態 |
| `src/Sidebar.tsx`（ワークスペースも）/ `src/TabBar.tsx`（パネルごと）/ `src/Menu.tsx` / `src/Palette.tsx` | サイドバー／タブ／右クリックメニュー／コマンド検索 |
| `src/items.tsx` | 開けるもの：Daylog の画面と、ノート（`note:番号` → `?embed=memos&note=番号`）。ノートの名前は中の Daylog が `type:'notes'` で知らせ、`daylog-desk-notes` に控える |

## ホワイトボード（Phase 4）
| ファイル | 中身 |
|---|---|
| `src/boards.ts` | 置き場。保存先のフォルダを選ぶと（File System Access API・Chrome／Edge）`boards/<番号>.excalidraw`・`images/<番号>.<拡張子>`・削除は `trash/`。選ぶまではブラウザの中（IndexedDB `daylog-desk`）。選んだらそこへ移す。Daylog のデータベースには送らない |
| `src/BoardList.tsx` | 一覧（`view:boards`）。保存先・新規・名前の変更・削除 |
| `src/BoardEditor.tsx` | 描く画面。Excalidraw 0.18 をそのまま使う（lazy。初めて開いたときに読む）。書いて 0.8 秒で保存。表・マインドマップ・PDF書き出しは「この機能はまだありません」 |
| `public/fonts/` | Excalidraw の字（手書き風の日本語の字 Xiaolai を含む）。`EXCALIDRAW_ASSET_PATH` で desk/ から読む |

- パネルの中身には2種類ある：`kind:'web'`（今の Daylog を iframe）と `kind:'native'`（PC画面の中で直接描く。ホワイトボード）。どちらも同じ「上の層」に置くので、分割・移動で作り直さない
- `.excalidraw` は Excalidraw と同じ形なので、excalidraw.com でも開ける（画像は中に入れず images/ に置くので、そこでは画像だけ出ない）
- フォルダの許可はブラウザを閉じると「許可待ち」に戻ることがある（Chrome の決まり）。一覧の「許可」で戻す

## 今の機能のパネル（Phase 6）
- サイドバー：今日・タスク・タイマー・メモ・ノート・カレンダー・星空・ホワイトボード
- タイマー（`view:timer` → `?embed=timer`）・ノート（`view:notes` → `?embed=notes`）はパネル用の画面。スマホの画面は今まで通り（メモの中の「ひとこと／ノート」、タスクの画面の右上のタイマー）
- メモのパネル（`?embed=memos`）はひとことだけ。ノートのタブ（`note:番号`）は `?embed=notes&note=番号`
- タイマーは端末の控え（localStorage `daylog-timer`）を共有していて、ほかのパネル・タブで動かしても合う（storage イベント。終わりを二重に鳴らさない）

## 仕上げ（Phase 7）
- エラー：PC画面のエラー（`desk:error`・`desk:promise`・`desk:render:board` など）は、パネルの中の Daylog に postMessage（`src:'daylog-desk', type:'err'`）で渡し、いつものエラーの記録（設定）に入れる。PC画面は Supabase の鍵を持たない
- ホワイトボードのパネルが描けなくなったら、そのパネルだけ「表示失敗」（`Boundary.tsx`）。PC画面ぜんぶは止めない
- 起動の指定：`desk/?open=項目`（例 `view:timer`）。アプリのショートカット（タスクバーの右クリック）は manifest の `shortcuts`
- Ctrl+T：新しいタブ（今日）。Ctrl+W：タブを閉じる。どちらもホーム画面のアプリとして開いたときに効く（ブラウザのタブではブラウザが先に取る。推測）
- 入口：Web版の設定の「つながり」に「PC画面」（claude.ai 版には出さない）
- 電波なし：手元のサーバーと sw.js で、PC画面・タブ・ホワイトボードが開くことを確かめた（2027-01-02）

## ホワイトボードの控え
- ホワイトボードの一覧の「控え」で、保存先とは別のフォルダを選ぶ。保存するたびに同じ形（boards/・images/）で控えにも書く
- 控えからは消さない（削除したボードも控えに残る）。Google ドライブ（パソコン版）や OneDrive が同期しているフォルダを選べば、ネットにも残る
- 控えに書けなくても保存は止めない（一覧に「控え失敗（…）」）。「今すぐ控え」で全部を写し直す
- 保存先と同じフォルダは選べない。控えのフォルダの鍵は IndexedDB `daylog-desk` の kv `backup`
