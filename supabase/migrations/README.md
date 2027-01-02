# データベースの変更（migrations）

- 名前は `YYYYMMDDx_なにか.sql`。並べた順に当てると、今のデータベースと同じ作りになる（2027-01-02 に照らした）
- 2026-11-11〜11-27 の一部は、claude.ai の Supabase コネクタで当てたままリポジトリに入っていなかった。2027-01-02 にデータベースの記録（`supabase_migrations.schema_migrations`）から写して足した：
  - `20261111a`〜`i`：daylog_core、pc_ingest_cleanup、pc_backup、readable_views、readable_views_more、ops_functions、readable_entries_id、pc_summarize_sql、docs_server_updated_at
  - `20261127aa_chat_kind_fix`、`20261225a_academy_readonly_summary`
- 持ち主のメールアドレスは `'<持ち主のメールアドレス>'` と伏せてある（`ops.me()`）。作り直すときだけ本物に置きかえる
- 今のデータベースに当て直さない（もう当ててある）。新しい変更は、新しいファイルを足して当てる
- 当てたものの一覧を確かめる：`select version, name from supabase_migrations.schema_migrations order by version;`
