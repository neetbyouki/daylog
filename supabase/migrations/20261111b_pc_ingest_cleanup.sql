-- データベースの記録（supabase_migrations.schema_migrations の pc_ingest_cleanup）から写した（2027-01-02）。今のデータベースには当ててある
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
  -- 60日より古い1分ごとの記録は消す（日ごとのまとめはDaylogの方に残る）
  delete from public.pc_log where user_id = uid and t < (extract(epoch from now()) * 1000 - 60::bigint * 86400000)::bigint;
  update public.device_tokens set last_seen = now() where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  return n;
end $$;
