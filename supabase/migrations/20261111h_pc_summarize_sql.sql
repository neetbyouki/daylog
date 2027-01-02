-- データベースの記録（supabase_migrations.schema_migrations の pc_summarize_sql）から写した（2027-01-02）。今のデータベースには当ててある
-- PCの記録のまとめ（起きた・寝た・ゲーム時間）を、見張り役が記録を送るたびにデータベースの中で作る
create or replace function public.pc_summarize(p_uid uuid, p_from date, p_to date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  SLEEP_GAP constant bigint := 180 * 60000;
  NAP_GAP constant bigint := 60 * 60000;
  H constant bigint := 3600000;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  t0 bigint; t1 bigint;
  act bigint[]; gs_start bigint[] := '{}'; gs_end bigint[] := '{}'; gs_len bigint[] := '{}';
  i int; d date; ws bigint; we bigint; lim bigint;
  first_t bigint; last_t bigint; n_in int; act_n int; game_min int; games jsonb; naps jsonb; doc jsonb; cur jsonb; written int := 0;
  ds text;
begin
  t0 := (extract(epoch from (((p_from - 1)::timestamp + interval '6 hours') at time zone 'Asia/Tokyo')) * 1000)::bigint;
  t1 := (extract(epoch from (((p_to + 2)::timestamp + interval '6 hours') at time zone 'Asia/Tokyo')) * 1000)::bigint;
  select coalesce(array_agg(t order by t), '{}') into act from public.pc_log
    where user_id = p_uid and t >= t0 and t < t1 and (idle < 300 or game is not null);
  for i in 2 .. coalesce(array_length(act, 1), 0) loop
    if act[i] - act[i-1] >= NAP_GAP then
      gs_start := gs_start || act[i-1]; gs_end := gs_end || act[i]; gs_len := gs_len || (act[i] - act[i-1]);
    end if;
  end loop;
  d := p_from;
  while d <= p_to loop
    ws := (extract(epoch from ((d::timestamp + interval '6 hours') at time zone 'Asia/Tokyo')) * 1000)::bigint;
    we := ws + 24 * H; lim := ws + 30 * H;
    select count(*) into n_in from public.pc_log where user_id = p_uid and t >= ws and t < we;
    if n_in > 0 then
      act_n := (select count(*) from unnest(act) a where a >= ws and a < we);
      first_t := null; last_t := null;
      for i in 1 .. coalesce(array_length(gs_len, 1), 0) loop
        if gs_len[i] >= SLEEP_GAP and gs_end[i] >= ws and gs_end[i] < we then first_t := gs_end[i]; exit; end if;
      end loop;
      for i in 1 .. coalesce(array_length(gs_len, 1), 0) loop
        if gs_len[i] >= SLEEP_GAP and gs_start[i] >= coalesce(first_t, ws) and gs_start[i] < lim then last_t := gs_start[i]; exit; end if;
      end loop;
      if last_t is null and we < now_ms - 6 * H then
        last_t := (select max(a) from unnest(act) a where a >= ws and a < lim);
      end if;
      select coalesce(sum(c), 0), coalesce(jsonb_object_agg(game, c), '{}'::jsonb) into game_min, games
        from (select game, count(*)::int c from public.pc_log where user_id = p_uid and t >= ws and t < we and game is not null group by game) g;
      naps := '[]'::jsonb;
      for i in 1 .. coalesce(array_length(gs_len, 1), 0) loop
        if gs_len[i] < SLEEP_GAP and gs_start[i] >= coalesce(first_t, ws) and gs_start[i] < coalesce(last_t, now_ms) and gs_start[i] >= ws and gs_start[i] < we then
          naps := naps || jsonb_build_array(jsonb_build_object('from', gs_start[i], 'to', gs_end[i]));
        end if;
      end loop;
      ds := to_char(d, 'YYYY-MM-DD');
      doc := jsonb_build_object('date', ds, 'first', first_t, 'last', last_t, 'activeMinutes', act_n, 'gameMinutes', game_min, 'games', games, 'naps', naps);
      select data into cur from public.docs where user_id = p_uid and collection = 'pc' and id = ds;
      if cur is distinct from doc then
        insert into public.docs(user_id, collection, id, data, updated_at) values (p_uid, 'pc', ds, doc, now())
        on conflict (user_id, collection, id) do update set data = excluded.data, updated_at = now();
        written := written + 1;
      end if;
    end if;
    d := d + 1;
  end loop;
  return written;
end $$;
revoke all on function public.pc_summarize(uuid, date, date) from public, anon, authenticated;

create or replace function public.pc_ingest(p_token text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid; n integer; today date;
begin
  select user_id into uid from public.device_tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if uid is null then raise exception 'bad token'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'too many rows'; end if;
  insert into public.pc_log(user_id, t, idle, game)
    select uid, (r->>'t')::bigint, coalesce((r->>'idle')::int, 0), nullif(r->>'game', '-')
    from jsonb_array_elements(p_rows) r
  on conflict (user_id, t) do update set idle = excluded.idle, game = excluded.game;
  get diagnostics n = row_count;
  delete from public.pc_log where user_id = uid and t < (extract(epoch from now()) * 1000 - 60::bigint * 86400000)::bigint;
  update public.device_tokens set last_seen = now() where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  today := ((now() at time zone 'Asia/Tokyo') - interval '6 hours')::date;
  perform public.pc_summarize(uid, today - 1, today);
  return n;
end $$;

create or replace function ops.del(p_col text, p_id text) returns boolean language sql as $$
  delete from public.docs where user_id = ops.me() and collection = p_col and id = p_id returning true
$$;
revoke all on all functions in schema ops from public, anon, authenticated;
