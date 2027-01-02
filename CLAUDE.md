# Daylog — Claude Code 用のメモ

持ち主ひとりのための生活アプリ（日記・予定・タスク・自分との約束・夜モード・星空）。ペットの機能は 2026-12-30 に消した。
**返事はいつも日本語。** 結論から、表や箇条書きで。推測は「（推測）」と書く。

くわしい仕様（機能ごとの記録）と公開しない値は、**非公開リポジトリ `neetbyouki/daylog-private`** にある：`docs/構成.md`・`cals.json`。読めないときは持ち主に聞く。出し方は `RELEASE.md`、テストは `tests/README.md`。

## 必ず守ること
1. **Web版と claude.ai 版は同じ仕様にする。** 直すのは `index.html`（見た目）と `app/*.js`（本体）だけ。違うのは「つなぎ」だけ：Web版 `boot.js`／claude.ai版 `claude/shim.js`。片方だけの機能を作らない
   - 例外（持ち主の決定・2027-01-02）：**PC画面（`desk/`）は Web版だけ。** サイドバー・タブ・パネル（これから分割・ワークスペース・ホワイトボード）の「入れ物」は `desk-src/`（Vite）で作る。パネルの中身は今の Daylog（`?embed=画面`）なので、記録・タスク・予定などの機能は今まで通り両方の版で同じにする
2. **このリポジトリは公開。個人の値と生活のことを書かない**：メールアドレス、カレンダーの ID、持ち主のアカウント ID、APIキー、通知の鍵、合言葉、記録の中身や生活のようす（仕様の記録も含む）。
   - それらは非公開リポジトリ `neetbyouki/daylog-private` に書く。カレンダーの ID はそこの `cals.json`（手元に置くなら `private/cals.json`。git に入れない）。秘密は Supabase の Edge Function Secrets か表 `push_keys`（サーバーだけが読める）
   - コミット前に `git diff` で個人の値が入っていないか見る
3. **お金**：無料のサービスだけ。例外は Claude API（Haiku 5.5・前払いクレジット）だけ。オートチャージは絶対に入れない
4. **持ち主の記録を勝手に書きかえない。** データベースの記録（`public.docs`）を直すのは頼まれたときだけ。直したら何をしたか伝える
5. **マイクの音を受け取る機能は作らない**
6. 1日の区切りは**朝6時**、時刻はすべて**日本時間**（core.js の `today()`、サーバーの `logicalDate`）

## 画面の言葉（持ち主の希望・2027-01-01）
- 文っぽい言い方をしない。名詞で言い切る：起きた→起床、タスクを消した。→タスクを削除、まだない→なし、保存できなかった。→保存失敗（…）
- 画面に出すのは状態・エラー・結果だけ。やり方や説明は `info()`（i のボタン。PCはホバー、スマホはタップ）に入れるか、なくす
- エラーは「何が起きたか（どうすれば直るか）」を短く

## 触り心地の決まり（2027-01-02。Apple HIG・Material 3・Fluent 2 を参考に）
- 押せるものの当たり判定は 44px 以上。見た目が小さいときは `::after`（使っていれば `::before`）の透明な当たり判定で広げ、本体に `position:relative` を付ける（index.html の「触り心地の土台」にまとめてある。新しい小さい部品はそこに足す）
- 押したときの反応はまとめて付いている（少し沈んで明るくなる）。個別に `transform:scale()` を書かない（`scale` を使う）
- `:hover` は `@media (hover:hover){…}` の中だけに書く（スマホで色が残らないように）
- 角の丸みは 4・8・12・16・24・999px（小さい印は 1〜3px 可）。文字の大きさは整数の px
- 完了・約束・体調・スコアなど手応えがほしい操作は `haptic()`（Android だけ振動。控えめの設定では出ない）
- 再設計（2027-01-03・`DESIGN.md`）：色などは `theme/tokens.css` の名前を使い、数字を書かない。面は平ら・境目は細い線・ガラスは浮く物（下のナビ・記録の欄・メニュー・シート）だけ。光（にじむ影）は使わない
- 見た目はスマホも PC のパネルも `theme/nova.css`（平らな面・タスクとメモは行と細い線・選択は白く塗った丸＋黒い文字 `--sel`・`--on-sel`・主なボタンも白。青は「いま」・リンク・今日の輪だけ）。PC だけの密度（小さいボタン・細い帯）と並び（今日の2列・ノートの情報の列）は `theme/embed.css`

## 作り
| 場所 | 中身 |
|---|---|
| `index.html` | 見た目（CSS）と骨組み。見た目の元は `theme/`：`tokens.css`（共通の色・文字・角丸。PC画面の枠も読む）・`nova.css`（見た目）・`embed.css`（PC画面のパネルの中だけ＝`html.embed`）→ `python3 tools/build_theme.py` で反映。決まりは `DESIGN.md`。前の見た目（classic）は 2027-01-03 に消した |
| `app/*.js` | 本体の部品。読む順は `app/parts.json`（core → drag → calendar → today → tasks → memos → sky → night → settings → fx → main）。全部つないで1つの関数の中で動くので、部品どうしで名前をそのまま使える。一番外ですぐ動く文は、先に読む部品の const/let しか使えない |
| `store.js` | 記録の置き場（両方の版で共通。送る箱・端末の控え・取り直し） |
| `boot.js` | Web版のつなぎ（ログイン・Supabase・カレンダーの中継）。`VERSION` がある |
| `claude/shim.js` | claude.ai 版のつなぎ（Supabase コネクタの `api_daylog.call` だけを呼ぶ） |
| `sw.js` | ホーム画面用。キャッシュ名 `daylog-shell-vNN` |
| `galaxy.js` | 星空の銀河（WebGL） |
| `supabase/functions/` | Edge Function：daylog（カレンダー中継・PC）、daylog-chat（止めてある。ペットを消したので何が来ても 410 を返す）、daylog-push（通知）、daylog-backup（ドライブへの保存）、daylog-img（画像）、daylog-mcp（Muse など外の AI 用の MCP サーバー。合言葉はハッシュだけ push_keys に。消せるのは Daylog のカレンダーの予定だけ（delete_event）。記録を直す・消す道具はない） |
| `supabase/migrations/` | データベースの変更。名前は `YYYYMMDDx_なにか.sql` |
| `tools/build_claude.py` | claude.ai 版を1ファイルにする：`python3 tools/build_claude.py <cals.json> <出力.html>` |
| `pc/` | PC の見張り役（PowerShell）の控え。v2.2 から自動シャットダウン（休止状態。`shutdown /t` を0より大きくすると強制終了になるので使わない） |
| `desk-src/` → `desk/` | PC画面（Web版だけ。Vite + React。ワークスペース・パネルの分割・パネルごとのタブ）。`cd desk-src && npm run build` で `desk/` に出し、`desk/` も commit する。パネルの中は今の Daylog を `?embed=画面` で開く（core.js の `EMBED`）。くわしくは `desk-src/README.md` |
| `tests/` | 画面テスト（Playwright）。`node tests/run.js` |

### データ
- 表 `public.docs`（user_id, collection, id, data jsonb）に「コレクション／ドキュメント」の形。行ごとの鍵（RLS）で本人の行だけ
- 主なコレクション：`days/<YYYY-MM-DD>`（その日の全部：entries・mode・promises・close・shutdown（PCの自動シャットダウンの記録）・evsnap…）、`tasks`、`goals`、`memos`、`notes`、`settings/main`、`pc/<日付>`、`meta/*`
- ノートの本文（`notes/*` の html）は決まった形だけ（`noteClean`）。ノートへのリンクは `<a data-note="番号">名前</a>`（番号でつなぐので、名前を変えても切れない。バックリンクは html から数える）
- 書くときは `patchDay(d, { キー: 値 })`（変えたキーだけ送る。サーバーの docs_merge が足し合わせる）。days をまるごと書きかえない
- チャットの Claude 用に、読む表 `readable.*` と操作の関数 `ops.*` がある（外には公開していない）
- 新しいアカウントの登録はデータベースのトリガーで止めている（持ち主だけ）

### CSS の名前の頭（ぶつけない）
`tdc-` PC画面の今日の2列（theme/embed.css）／`ne-sd-` ノートの右の情報の列／`t2-` 使わない（前の「広いときの今日の画面」。2027-01-02 に消した）／`yk-` 自分との約束／`nv-` 夜の振り返り／`nr-` 夜モード（前から）／`gm-` ゲームの帯／`vg-` VALO の解禁／`hg-` 今日の流れの1時間1ます／`dh-` 今日の輪／`am-` 朝の画面／`fx-` ワクワクの動き（app/fx.js）

## 出し方（毎回この順）
1. 直す（`index.html`・`app/*.js`。つなぎの違いが要るときだけ `boot.js`／`claude/shim.js`）。PC画面を変えたら `cd desk-src && npm run build`
2. `boot.js` の `VERSION`（例 `'2026-11-28a'`）と `sw.js` のキャッシュ名（`daylog-shell-vNN` の数字）を上げる
3. テスト：`node tests/run.js`（一部だけなら `node tests/run.js promises quiz`）。変えた機能のテストを足す・直す
4. commit（日本語で「何を・なぜ」）→ `main` に push。GitHub Pages が1〜2分で Web版を更新
5. claude.ai 版：`python3 tools/build_claude.py <daylog-private の cals.json> daylog.html` で作り、claude.ai のアーティファクト「Daylog」に公開（Claude Code から公開できないときは、作った daylog.html を claude.ai のチャットに渡して公開してもらう）
6. サーバーを変えたとき：
   - 関数：`supabase functions deploy <名前> --project-ref etsuxjcrnyoevrasdhde --no-verify-jwt`（どの関数も中で自分で確かめるので verify_jwt は切っている）
   - データベース：`supabase/migrations/` に SQL を置いて当てる。当てたら両方の版で読めるか確かめる
7. 大きく変えたら、daylog-private の `docs/構成.md` に機能の記録を足す（公開側には書かない）

## テスト
- `tests/README.md` を見る。作り物の設定（`tests/fixtures/settings.json`）と作り物のカレンダー（`tests/fixtures/cals.json`）で claude.ai 版を作り、本物のサーバーにはつながない
- 時計は `p.clock.setFixedTime` で止める。画面写真は `tests/.out/` に出る（git に入れない）
- サーバーはテストの中で作り物の返事にする
