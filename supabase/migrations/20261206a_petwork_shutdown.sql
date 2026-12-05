-- ペットと作業の約束・PCの自動シャットダウン（2026-12-06）
-- ・表は増やさない。days/<日付> に新しいキー pw（作業の約束）と shutdown（自動シャットダウンの記録）が入るだけ
-- ・PCの見張り役が shutdown を書くための入口 pc_shutdown（合言葉で確かめ、days/<日付> の shutdown だけを足し合わせる。ほかのキーは触らない）
-- ・readable.days に見え方の列を足す（記録そのものは変えない）

create or replace function daylog_private.pc_shutdown(p_token text, p_date text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; t date; d date; s jsonb; cur jsonb;
begin
  uid := daylog_private.pc_auth(p_token, 'shutdown');
  t := ((now() at time zone 'Asia/Tokyo') - interval '6 hours')::date;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
  d := p_date::date;
  if d < t - 1 or d > t then raise exception 'bad date'; end if;
  if jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 2000 then raise exception 'bad data'; end if;
  -- 決まった項目だけ受け取る
  s := jsonb_strip_nulls(jsonb_build_object(
    'planned', case when p_data->>'planned' ~ '^\d{2}:\d{2}$' then p_data->>'planned' end,
    'noticeAt', case when p_data->>'noticeAt' ~ '^\d{10,14}$' then (p_data->>'noticeAt')::bigint end,
    'at', case when p_data->>'at' ~ '^\d{10,14}$' then (p_data->>'at')::bigint end,
    'obsEndAt', case when p_data->>'obsEndAt' ~ '^\d{10,14}$' then (p_data->>'obsEndAt')::bigint end,
    'ext', case when jsonb_typeof(p_data->'ext') = 'boolean' then p_data->'ext' end,
    'obs', case when jsonb_typeof(p_data->'obs') = 'boolean' then p_data->'obs' end,
    'how', case when p_data->>'how' in ('hibernate', 'shutdown') then p_data->>'how' end
  ));
  select data into cur from public.docs where user_id = uid and collection = 'days' and id = d::text;
  s := coalesce(cur->'shutdown', '{}'::jsonb) || s;
  insert into public.docs(user_id, collection, id, data, updated_at)
    values (uid, 'days', d::text, jsonb_build_object('date', d::text, 'shutdown', s), now())
  on conflict (user_id, collection, id) do update
    set data = public.docs_merge(public.docs.data, jsonb_build_object('shutdown', s)), updated_at = now();
  return s;
end $$;
revoke all on function daylog_private.pc_shutdown(text, text, jsonb) from public;
grant execute on function daylog_private.pc_shutdown(text, text, jsonb) to anon, authenticated;
create or replace function public.pc_shutdown(p_token text, p_date text, p_data jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select daylog_private.pc_shutdown(p_token, p_date, p_data) $$;
revoke all on function public.pc_shutdown(text, text, jsonb) from public;
grant execute on function public.pc_shutdown(text, text, jsonb) to anon, authenticated;

-- readable.days の最後に列を足す（作業の約束・自動シャットダウン）
do $m$
declare v text;
begin
  v := pg_get_viewdef('readable.days'::regclass, true);
  if position('pw_state' in v) > 0 then return; end if;
  v := regexp_replace(v, '\s+FROM docs d\s+LEFT JOIN', ',
    to_char(readable.jst(((d.data -> ''pw'') ->> ''at'')::bigint), ''MM/DD HH24:MI'') AS pw_at,
    ((d.data -> ''pw'') ->> ''min'')::integer AS pw_min,
    ((d.data -> ''pw'') ->> ''short'')::integer AS pw_short,
    (d.data -> ''pw'') ->> ''what'' AS pw_what,
    (d.data -> ''pw'') ->> ''state'' AS pw_state,
    round(((d.data -> ''pw'') ->> ''spent'')::numeric / 60) AS pw_spent_min,
    EXISTS ( SELECT 1 FROM jsonb_array_elements(COALESCE(d.data -> ''entries'', ''[]''::jsonb)) e WHERE (e ->> ''pw'') = ''true'') AS pw_kept,
    (d.data -> ''shutdown'') ->> ''planned'' AS shutdown_planned,
    to_char(readable.jst(((d.data -> ''shutdown'') ->> ''at'')::bigint), ''MM/DD HH24:MI'') AS shutdown_at,
    COALESCE(((d.data -> ''shutdown'') ->> ''ext'')::boolean, false) AS shutdown_extended,
    COALESCE(((d.data -> ''shutdown'') ->> ''obs'')::boolean, false) AS shutdown_obs_wait,
    (d.data -> ''shutdown'') ->> ''how'' AS shutdown_how
   FROM docs d
     LEFT JOIN');
  execute 'create or replace view readable.days as ' || v;
end $m$;
