-- データベースの記録（supabase_migrations.schema_migrations の ops_functions）から写した（2027-01-02）。今のデータベースには当ててある
-- 持ち主のメールアドレスは伏せた（20261113b_api と同じ書き方）。当てるときは本物に置きかえる
-- チャットのClaudeがDaylogを操作するための関数（公開しない schema `ops`）。アプリと同じ形でデータを書くので、開いている画面にもすぐ反映される
create schema if not exists ops;
revoke all on schema ops from public, anon, authenticated;

create or replace function ops.me() returns uuid language sql stable as $$
  select id from auth.users where email = '<持ち主のメールアドレス>' limit 1
$$;
create or replace function ops.uid() returns text language sql volatile as $$
  select to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint) || substr(md5(random()::text), 1, 5)
$$;
create or replace function ops.now_ms() returns bigint language sql volatile as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint
$$;
-- 朝6時区切りの日付（日本時間）
create or replace function ops.logical_day(ms bigint default null) returns text language sql stable as $$
  select to_char((to_timestamp(coalesce(ms, ops.now_ms()) / 1000.0) at time zone 'Asia/Tokyo') - interval '6 hours', 'YYYY-MM-DD')
$$;
-- 日本時間の「2026-11-11 21:30」→ ミリ秒
create or replace function ops.ms(jst timestamp) returns bigint language sql immutable as $$
  select (extract(epoch from (jst at time zone 'Asia/Tokyo')) * 1000)::bigint
$$;
create or replace function ops.put(p_col text, p_id text, p_data jsonb) returns jsonb language sql as $$
  insert into public.docs(user_id, collection, id, data, updated_at) values (ops.me(), p_col, p_id, p_data, now())
  on conflict (user_id, collection, id) do update set data = excluded.data, updated_at = now()
  returning data
$$;
create or replace function ops.get(p_col text, p_id text) returns jsonb language sql stable as $$
  select data from public.docs where user_id = ops.me() and collection = p_col and id = p_id
$$;
create or replace function ops.day_doc(p_day text) returns jsonb language sql stable as $$
  select coalesce(ops.get('days', p_day), jsonb_build_object('date', p_day, 'entries', '[]'::jsonb))
$$;

-- 日記を1件書く（at を省くと今。mood/body は1〜5、nap は昼寝）
create or replace function ops.add_entry(p_text text, p_mood int default null, p_body int default null, p_nap boolean default false, p_at timestamp default null)
returns jsonb language plpgsql as $$
declare t bigint := coalesce(ops.ms(p_at), ops.now_ms()); d text := ops.logical_day(t); doc jsonb; e jsonb;
begin
  e := jsonb_strip_nulls(jsonb_build_object('id', ops.uid(), 't', t, 'text', coalesce(p_text, ''),
        'mood', case when p_mood between 1 and 5 then p_mood end, 'body', case when p_body between 1 and 5 then p_body end,
        'nap', case when p_nap then true end, 'by', 'claude-chat'));
  doc := ops.day_doc(d);
  doc := jsonb_set(doc, '{entries}', coalesce(doc->'entries', '[]'::jsonb) || jsonb_build_array(e));
  perform ops.put('days', d, doc);
  return jsonb_build_object('day', d, 'entry', e);
end $$;

-- 書いた日記を消す（day と id は readable.entries で確認）
create or replace function ops.delete_entry(p_day text, p_id text) returns jsonb language plpgsql as $$
declare doc jsonb := ops.get('days', p_day);
begin
  if doc is null then raise exception 'その日の記録がない'; end if;
  doc := jsonb_set(doc, '{entries}', coalesce((select jsonb_agg(e) from jsonb_array_elements(doc->'entries') e where e->>'id' <> p_id), '[]'::jsonb));
  perform ops.put('days', p_day, doc);
  return jsonb_build_object('day', p_day, 'deleted', p_id);
end $$;

-- 体調モード（good/normal/bad/rest）
create or replace function ops.set_mode(p_mode text, p_day text default null) returns jsonb language plpgsql as $$
declare d text := coalesce(p_day, ops.logical_day()); doc jsonb := ops.day_doc(d); t bigint := ops.now_ms();
begin
  if p_mode not in ('good','normal','bad','rest') then raise exception 'mode は good/normal/bad/rest'; end if;
  doc := doc || jsonb_build_object('mode', p_mode, 'modeAt', t);
  if not (doc ? 'wakeAt') and p_day is null then doc := doc || jsonb_build_object('wakeAt', t); end if;
  perform ops.put('days', d, doc);
  return jsonb_build_object('day', d, 'mode', p_mode);
end $$;

-- お風呂・薬のチェック
create or replace function ops.check_habit(p_what text, p_done boolean default true, p_day text default null) returns jsonb language plpgsql as $$
declare d text := coalesce(p_day, ops.logical_day()); doc jsonb := ops.day_doc(d);
begin
  if p_what = 'bath' then doc := jsonb_set(doc, '{habits}', coalesce(doc->'habits', '{}'::jsonb) || jsonb_build_object('bath', p_done, 'bathAt', case when p_done then ops.now_ms() end));
  elsif p_what = 'meds' then doc := doc || jsonb_build_object('meds', p_done);
  else raise exception 'p_what は bath か meds'; end if;
  perform ops.put('days', d, doc);
  return jsonb_build_object('day', d, p_what, p_done);
end $$;

-- タスクを足す（weight は light/mid/heavy、deadline と planned は日付）
create or replace function ops.add_task(p_title text, p_weight text default null, p_deadline date default null, p_planned date default null, p_goal_title text default null)
returns jsonb language plpgsql as $$
declare id text := ops.uid(); gid text; t jsonb;
begin
  if p_goal_title is not null then select d.id into gid from public.docs d where d.user_id = ops.me() and d.collection = 'goals' and d.data->>'title' = p_goal_title limit 1; end if;
  t := jsonb_strip_nulls(jsonb_build_object('id', id, 'title', p_title, 'weight', case when p_weight in ('light','mid','heavy') then p_weight end,
        'deadline', p_deadline::text, 'plannedDate', p_planned::text, 'goalId', gid, 'status', 'open', 'steps', '[]'::jsonb, 'createdAt', ops.now_ms(), 'by', 'claude-chat'));
  t := t || jsonb_build_object('steps', '[]'::jsonb);
  perform ops.put('tasks', id, t);
  return t;
end $$;

-- タスクの状態を変える（タイトルの一部でも可。status は done/open/held）
create or replace function ops.set_task(p_title text, p_status text default 'done') returns jsonb language plpgsql as $$
declare r record; n int := 0; patch jsonb;
begin
  if p_status not in ('done','open','held') then raise exception 'status は done/open/held'; end if;
  patch := case p_status when 'done' then jsonb_build_object('status','done','doneAt', ops.now_ms())
                         when 'held' then jsonb_build_object('status','held','heldAt', ops.now_ms())
                         else jsonb_build_object('status','open','doneAt', null) end;
  for r in select d.id, d.data from public.docs d where d.user_id = ops.me() and d.collection = 'tasks'
           and (d.data->>'title' = p_title or d.id = p_title) loop
    perform ops.put('tasks', r.id, r.data || patch); n := n + 1;
  end loop;
  if n = 0 then
    for r in select d.id, d.data from public.docs d where d.user_id = ops.me() and d.collection = 'tasks' and d.data->>'title' ilike '%' || p_title || '%' and d.data->>'status' <> 'done' loop
      perform ops.put('tasks', r.id, r.data || patch); n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('changed', n, 'status', p_status);
end $$;

-- メモを置く
create or replace function ops.add_memo(p_text text) returns jsonb language plpgsql as $$
declare id text := ops.uid(); m jsonb;
begin
  m := jsonb_build_object('id', id, 'text', p_text, 'createdAt', ops.now_ms(), 'by', 'claude-chat');
  perform ops.put('memos', id, m);
  return m;
end $$;

-- 目標を置く（scope は month/week。period を省くと今月／今週）
create or replace function ops.add_goal(p_title text, p_scope text default 'month') returns jsonb language plpgsql as $$
declare id text := ops.uid(); d date := ops.logical_day()::date; per text; g jsonb;
begin
  if p_scope not in ('month','week') then raise exception 'scope は month か week'; end if;
  per := case when p_scope = 'month' then to_char(d, 'YYYY-MM') else to_char(d - ((extract(isodow from d)::int - 1)), 'YYYY-MM-DD') end;
  g := jsonb_build_object('id', id, 'title', p_title, 'scope', p_scope, 'period', per, 'status', 'active', 'createdAt', ops.now_ms());
  perform ops.put('goals', id, g);
  return g;
end $$;

revoke all on all functions in schema ops from public, anon, authenticated;
