-- VALO の解禁（2027-01-02）
-- ・その日の必須タスク（days/<日付>.valoGate.ids）がぜんぶ完了なら解禁。未完了に戻したらロック。時刻の条件なし。0件は「未設定」でロック扱い
-- ・判定はここ（サーバー）が正。PC の見張り役は pc_config で受け取る（Daylog の画面の valoGate() と同じ決まり）
-- ・ロック中に起動したら、見張り役が pc_valo で days/<日付>.valo.hits に記録する（強制終了はしない）
-- ・表は増やさない

create or replace function daylog_private.valo_state(p_uid uuid, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb; ids jsonb; need int; done int;
begin
  select data->'valoGate' into g from public.docs where user_id = p_uid and collection = 'days' and id = p_day::text;
  ids := case when jsonb_typeof(g->'ids') = 'array' then g->'ids' else '[]'::jsonb end;
  need := jsonb_array_length(ids);
  select count(*) into done from public.docs x
    where x.user_id = p_uid and x.collection = 'tasks' and x.data->>'status' = 'done'
      and x.id in (select jsonb_array_elements_text(ids));
  return jsonb_build_object('date', p_day, 'need', need, 'done', done,
    'state', case when need = 0 then 'unset' when done >= need then 'open' else 'locked' end);
end $$;
revoke all on function daylog_private.valo_state(uuid, date) from public, anon, authenticated;

-- PC の設定（pcconfig/main）に、今日の解禁の状態（valo）を足して返す
create or replace function daylog_private.pc_config(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; cfg jsonb; t date;
begin
  uid := daylog_private.pc_auth(p_token, 'config');
  t := ((now() at time zone 'Asia/Tokyo') - interval '6 hours')::date;
  select data into cfg from public.docs where user_id = uid and collection = 'pcconfig' and id = 'main';
  return coalesce(cfg, '{}'::jsonb) || jsonb_build_object('valo', daylog_private.valo_state(uid, t));
end $$;

-- ロック中の起動の記録（1日30件まで。同じ時刻の重複は1つにする）
create or replace function daylog_private.pc_valo(p_token text, p_date text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; t date; d date; h jsonb; cur jsonb; hits jsonb;
begin
  uid := daylog_private.pc_auth(p_token, 'valo');
  t := ((now() at time zone 'Asia/Tokyo') - interval '6 hours')::date;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
  d := p_date::date;
  if d < t - 1 or d > t then raise exception 'bad date'; end if;
  if jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 500 then raise exception 'bad data'; end if;
  if coalesce(p_data->>'at', '') !~ '^\d{10,14}$' then raise exception 'bad data'; end if;
  h := jsonb_strip_nulls(jsonb_build_object(
    'at', (p_data->>'at')::bigint,
    'exe', left(regexp_replace(coalesce(p_data->>'exe', ''), '[^A-Za-z0-9_.\- ]', '', 'g'), 60),
    'state', case when p_data->>'state' in ('locked', 'unset') then p_data->>'state' end,
    'need', case when p_data->>'need' ~ '^\d{1,2}$' then (p_data->>'need')::int end,
    'done', case when p_data->>'done' ~ '^\d{1,2}$' then (p_data->>'done')::int end));
  select data into cur from public.docs where user_id = uid and collection = 'days' and id = d::text;
  hits := case when jsonb_typeof(cur->'valo'->'hits') = 'array' then cur->'valo'->'hits' else '[]'::jsonb end;
  if exists (select 1 from jsonb_array_elements(hits) x where abs((x->>'at')::bigint - (h->>'at')::bigint) < 60000) then return h; end if;
  if jsonb_array_length(hits) >= 30 then raise exception 'too many'; end if;
  hits := hits || jsonb_build_array(h);
  insert into public.docs(user_id, collection, id, data, updated_at)
    values (uid, 'days', d::text, jsonb_build_object('date', d::text, 'valo', jsonb_build_object('hits', hits)), now())
  on conflict (user_id, collection, id) do update
    set data = public.docs_merge(public.docs.data, jsonb_build_object('valo', coalesce(public.docs.data->'valo', '{}'::jsonb) || jsonb_build_object('hits', hits))), updated_at = now();
  return h;
end $$;
revoke all on function daylog_private.pc_valo(text, text, jsonb) from public;
grant execute on function daylog_private.pc_valo(text, text, jsonb) to anon, authenticated;
create or replace function public.pc_valo(p_token text, p_date text, p_data jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select daylog_private.pc_valo(p_token, p_date, p_data) $$;
revoke all on function public.pc_valo(text, text, jsonb) from public;
grant execute on function public.pc_valo(text, text, jsonb) to anon, authenticated;
