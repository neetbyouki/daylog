# Daylog のテスト

Playwright で claude.ai 版の画面を開き、押して確かめる。本物のサーバー・カレンダーにはつながない（作り物の返事を返す）。

## はじめて回すとき
```
cd tests
npm install
npx playwright install chromium
```
Python 3 も要る（`tools/build_claude.py` で画面を作るため）。

## 回し方
```
node tests/run.js              # 全部（suites.json の順）
node tests/run.js promises tm # 一部だけ
```
- まず作り物のカレンダー（`fixtures/cals.json`）で `tests/.out/daylog.html` を作り、各テストを `tests/.out` の中で動かす
- 画面写真（`*.png`）も `tests/.out` に出る。git には入れない
- 最後に「ぜんぶ通った」か、通らなかったテストの名前が出る

## 主なテスト
| 名前 | 確かめること |
|---|---|
| promises | 自分との約束（今日タブのピル・今日の流れ・夜モード・目標の編集・ふりかえりのグラフ） |
| flow | 今日の流れ（空きの帯・予定・記録） |
| mo | カレンダーの月の画面で選んだ日の流れ |
| sleepfix | 寝た時刻の手直し |
| notes / tm | メモ・ノート／タイマー |
| drag / motion / jitter | ドラッグ／画面の動き／左右のずれ |
| board | PC画面のボード（Excalidraw）：最初は読まない・新規・描いて自動保存・読み直し・保存先のフォルダ（作り物の OPFS）へ移す・画像は images/・削除は trash/・まだない機能の知らせ |
| webembed | Web版のつなぎ（boot.js）：ログインのあと URL の ?embed=・&note= を消さない（PC画面のパネルが「今日」になる不具合） |
| panels | PC画面のパネル用の画面（題の帯・今日の2列・ノートの情報の列・右クリック）：?embed=notes（ノートだけ）・?embed=memos（ひとことだけ）・?embed=timer（タイマーだけ・閉じない）。タイマーは別のパネルと同じ。スマホは今まで通り |
| links | ノートのリンク（[[ の候補・新規ノート・押して移動・バックリンク・名前の追従・消したノート・行頭の記号）と、PC画面の中でノートを開いたときの知らせ |
| desk | PC画面（desk/）：サイドバー・タブ・右クリック・コマンド検索・保存と復元・分割・境目・パネルをまたぐドラッグ・スペース・Phase 1 からの引っ越し、今の画面の埋め込みの形（?embed=）。先に `cd desk-src && npm run build` |
| allday | 終日の予定 |
| gx / gx3 | 星空の銀河 |
| bk | 記録の守り（バックアップ・エラー） |
| claude | claude.ai 版のつなぎ |
| tmpush / look / nova2 | タイマーの通知・見た目 |
| nopet | ペットを消したあと：どの画面にもペット・作業の約束・夜のペットの一言が出ない（古いデータが残っていても）。自動シャットダウンの設定（0時を過ぎたゆるい変更は今夜効かない） |
| bedtime | 寝る時刻（自分で決める）：設定の毎日の時刻・今日だけ変える・前の目安を置きかえる・体調モードを決めたら置く |
| wide | PCで広く開いても今日の画面は1列（右のタスクは 2027-01-02 に消した）。組み直しのカードは出さない |

## 書き方のきまり
- `common.js` の `D`（今日・朝6時区切り）、`Y`（きのう）、`at(日付, 時, 分)`（日本時間の時刻）、`seedDocs()`（最初の記録）を使う
- 時計は `p.clock.setFixedTime(new Date(at(D, 13, 0)))` で止める
- カレンダーの作り物は `a.calendarId.startsWith('test-app')` のときだけ予定を返す
- 本物の値（メール・カレンダー ID・持ち主の ID・日記の中身）を書かない
- 1行ずつ `OK  名前` / `NG  名前` を出し、最後に `ALL OK` か `SOME NG`
