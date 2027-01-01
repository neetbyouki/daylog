#!/usr/bin/env python3
"""claude.ai 版 Daylog（アーティファクト用の1ファイル）を、Web版と同じ元ファイルから作る。

使い方: python3 tools/build_claude.py <カレンダーidのJSONファイル> <出力先.html>
- 元にするのは index.html（見た目と骨組み）と app/ の部品（本体。app/parts.json の順につなぐ）。Web版と同じファイル。
- claude.ai 版で違うのは「つなぎ」だけ（claude/shim.js）。
- カレンダーのidは公開リポジトリに入れないので、外のJSONファイルから読む。
"""
import json, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
# 本体：アプリ版の boot.js と同じく、部品を順につないで1つの関数に入れる
parts = json.loads((root / 'app' / 'parts.json').read_text(encoding='utf-8'))
js = "(() => {\n'use strict';\n" + ''.join(f"\n/* ═══ app/{p} ═══ */\n" + (root / 'app' / p).read_text(encoding='utf-8') for p in parts) + "\n})();\n"
shim = (root / 'claude' / 'shim.js').read_text(encoding='utf-8')
store = (root / 'store.js').read_text(encoding='utf-8')  # 記録置き場（アプリ版と共通）
galaxy = (root / 'galaxy.js').read_text(encoding='utf-8')  # 銀河（アプリ版と共通。星空タブを開くまで何も動かさない）
import re
version = re.search(r"const VERSION = '([^']+)'", (root / 'boot.js').read_text(encoding='utf-8')).group(1)
cals = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
out = pathlib.Path(sys.argv[2])

def rep(s, old, new):
    if s.count(old) != 1:
        raise SystemExit(f'置き換え先が見つからない（{s.count(old)}件）: {old[:60]}')
    return s.replace(old, new)

# 本体の「つなぎ」の呼び出しを claude.ai 版のものに差し替える
js = rep(js, "  if (!window.claude || typeof window.claude.use !== 'function') { S.fatal = 'Daylogの読み込み失敗（要開き直し）'; render(); return; }",
            "  if (!window.claude || typeof window.claude.use !== 'function') { S.fatal = 'Daylogはclaude.aiの中でのみ動作'; render(); return; }")
js = rep(js, "const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);",
            "const [db, user] = await Promise.all([__rt.use('db'), __rt.use('user')]);")
js = rep(js, "  window.claude.use('mcp').then(m =>", "  __rt.use('mcp').then(m =>")
js = rep(js, "  if (!db) { S.fatal = '保存先に接続できず（要開き直し）'; render(); return; }",
            "  if (!db) { S.fatal = 'Supabaseのコネクタに接続できず（claude.aiの設定でSupabaseを接続して開き直し）'; render(); return; }")
js = rep(js, "  S.fatal = '記録の読み込み失敗（今の記録は無事。読み込めるまで書き込み停止）';",
            "  S.fatal = 'Supabaseから記録の読み込み失敗（今の記録は無事。Supabaseの使用の許可を確認して再読み込み）';")
# 設定の「つながり」：ログイン関係は claude.ai 版では使わないので、説明に差し替える
i = js.index('    <div class="item"><div class="l">Googleカレンダー<small>')
j = js.index('    <div class="item"><div class="l">PCの見張り役')
js = js[:i] + '    <div class="item"><div class="l">このページ<button class="info" data-tip="データはアプリ版（https://neetbyouki.github.io/daylog/）と同じ。もう一方で書いた分は15秒ほどで出てくる" aria-label="データはアプリ版と同じ。もう一方で書いた分は15秒ほどで出てくる">i</button><small>claude.ai版</small></div></div>\n' + js[j:]
k = js.index('    <div class="item"><div class="l">ログイン中<small>')
js = js[:k] + js[js.index('\n', k) + 1:]

head = html[html.index('<link rel="preconnect"'):html.index('</head>')].replace('<link rel="manifest" href="manifest.webmanifest">', '')
body = html[html.index('<body>') + 6:html.index('<div id="boot"')]
page = ('<title>Daylog</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">\n'
        + head.strip() + '\n' + body.strip() + '\n<script>\n'
        + 'window.__daylogCals = ' + json.dumps(cals, ensure_ascii=False) + ';\n'
        + 'window.__daylogVersion = ' + json.dumps(version) + ';\n'
        + store + '\n' + galaxy + '\n' + shim + '\n' + js + '</script>\n')
out.write_text(page, encoding='utf-8')
print('built', out, len(page))
