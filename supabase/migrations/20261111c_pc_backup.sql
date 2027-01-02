-- データベースの記録（supabase_migrations.schema_migrations の pc_backup）から写した（2027-01-02）。今のデータベースには当ててある
-- PCの見張り役が毎日のバックアップを取るための読み出し（合言葉で本人を特定）
create or replace function public.pc_backup(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid; res jsonb;
begin
  select user_id into uid from public.device_tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if uid is null then raise exception 'bad token'; end if;
  select jsonb_build_object('app', 'Daylog', 'exportedAt', now(), 'collections',
           coalesce(jsonb_object_agg(c.collection, c.docs), '{}'::jsonb))
    into res
    from (select collection, jsonb_object_agg(id, data) as docs from public.docs where user_id = uid group by collection) c;
  return res;
end $$;
revoke all on function public.pc_backup(text) from public;
grant execute on function public.pc_backup(text) to anon, authenticated;
