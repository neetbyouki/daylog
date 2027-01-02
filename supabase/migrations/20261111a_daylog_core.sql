-- データベースの記録（supabase_migrations.schema_migrations の daylog_core）から写した（2027-01-02）。今のデータベースには当ててある
-- Daylogのデータ：今までと同じ「コレクション＋ドキュメント」の形で持つ
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);
alter table public.docs enable row level security;
create policy "docs: own rows select" on public.docs for select to authenticated using ((select auth.uid()) = user_id);
create policy "docs: own rows insert" on public.docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "docs: own rows update" on public.docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "docs: own rows delete" on public.docs for delete to authenticated using ((select auth.uid()) = user_id);
create index docs_user_coll on public.docs (user_id, collection);

-- PCの見張り役が送る1分ごとの記録
create table public.pc_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  t bigint not null,
  idle integer not null default 0,
  game text,
  primary key (user_id, t)
);
alter table public.pc_log enable row level security;
create policy "pc_log: own rows select" on public.pc_log for select to authenticated using ((select auth.uid()) = user_id);

-- PCの見張り役の合言葉（ハッシュだけ保存）
create table public.device_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
alter table public.device_tokens enable row level security;
create policy "device_tokens: own rows select" on public.device_tokens for select to authenticated using ((select auth.uid()) = user_id);
create policy "device_tokens: own rows delete" on public.device_tokens for delete to authenticated using ((select auth.uid()) = user_id);

-- 合言葉を作る（ログイン中の本人だけ）。平文は1回だけ返す
create or replace function public.create_device_token(p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.device_tokens(token_hash, user_id, name) values (encode(extensions.digest(tok, 'sha256'), 'hex'), auth.uid(), p_name);
  return tok;
end $$;
revoke all on function public.create_device_token(text) from public, anon;
grant execute on function public.create_device_token(text) to authenticated;

-- 見張り役が記録を送る（合言葉で本人を特定）
create or replace function public.pc_ingest(p_token text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid; n integer;
begin
  select user_id into uid from public.device_tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if uid is null then raise exception 'bad token'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'too many rows'; end if;
  insert into public.pc_log(user_id, t, idle, game)
    select uid, (r->>'t')::bigint, coalesce((r->>'idle')::int, 0), nullif(r->>'game', '-')
    from jsonb_array_elements(p_rows) r
  on conflict (user_id, t) do update set idle = excluded.idle, game = excluded.game;
  get diagnostics n = row_count;
  update public.device_tokens set last_seen = now() where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  return n;
end $$;
revoke all on function public.pc_ingest(text, jsonb) from public;
grant execute on function public.pc_ingest(text, jsonb) to anon, authenticated;

-- 見張り役が設定（就寝目安など）を読む
create or replace function public.pc_config(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid; cfg jsonb;
begin
  select user_id into uid from public.device_tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if uid is null then raise exception 'bad token'; end if;
  select data into cfg from public.docs where user_id = uid and collection = 'pcconfig' and id = 'main';
  return coalesce(cfg, '{}'::jsonb);
end $$;
revoke all on function public.pc_config(text) from public;
grant execute on function public.pc_config(text) to anon, authenticated;

-- Googleカレンダーの更新用トークン（サーバーの関数だけが読む）
create table public.google_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.google_tokens enable row level security;

-- スマホとPCの間で即時に同期する
alter publication supabase_realtime add table public.docs;
