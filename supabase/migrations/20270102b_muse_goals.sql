-- Muse の道具に「目標」を足す（2027-01-02）
-- ・list_goals：今月の目標と今週の目標（月曜から）を読む。include_past が true なら前の目標も（新しい順に最大30件）。読むだけ
--   分け方はタスクの画面の goalsSection()（app/tasks.js）と同じ
-- ・関数は 20270101a_muse_night.sql のものをまるごと置きかえる（ほかの道具は同じ）

create or replace function daylog_private.mcp_tool(p_tool text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid; a jsonb := coalesce(p_args, '{}'::jsonb);
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  today date := ((now() at time zone 'Asia/Tokyo') - interval '6 hours')::date;
  d date; d2 date; t_ms bigint; n int; s text; res jsonb; cur jsonb; tid text; nid text; pj jsonb; ds bigint; sj jsonb;
begin
  select value::uuid into uid from public.push_keys where key = 'owner_uid';
  if uid is null then raise exception '持ち主が決まっていない'; end if;
  nid := to_hex(now_ms) || substr(md5(random()::text), 1, 5);

  -- ── 読む
  if p_tool = 'get_mood' then
    n := least(greatest(coalesce((a->>'days')::int, 7), 1), 60);
    select coalesce(jsonb_agg(to_jsonb(k)), '[]'::jsonb) into res from (select * from readable.kibun limit n) k;
    return jsonb_build_object('note', '1〜5（1がいちばんしんどい）。mood_from は数字の元（夜モードの締め／日中の記録の平均）', 'days', res);

  elsif p_tool = 'get_day' then
    d := coalesce(nullif(a->>'date', '')::date, today);
    select to_jsonb(r) into res from readable.days r where r.day = d;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'time', to_char(readable.jst((e->>'t')::bigint), 'MM/DD HH24:MI'), 'text', e->>'text',
        'mood', (e->>'mood')::int, 'body', (e->>'body')::int, 'nap', case when (e->>'nap')::boolean then true end))
        order by (e->>'t')::bigint), '[]'::jsonb)
      into cur from public.docs x, jsonb_array_elements(coalesce(x.data->'entries', '[]'::jsonb)) e
      where x.user_id = uid and x.collection = 'days' and x.id = d::text;
    return jsonb_build_object('date', d, 'summary', res, 'entries', cur);

  elsif p_tool = 'list_entries' then
    d2 := coalesce(nullif(a->>'to', '')::date, today);
    d := coalesce(nullif(a->>'from', '')::date, d2 - 2);
    if d2 - d > 30 then d := d2 - 30; end if;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'day', x.id, 'time', to_char(readable.jst((e->>'t')::bigint), 'MM/DD HH24:MI'), 'text', e->>'text',
        'mood', (e->>'mood')::int, 'body', (e->>'body')::int)) order by (e->>'t')::bigint), '[]'::jsonb)
      into res from public.docs x, jsonb_array_elements(coalesce(x.data->'entries', '[]'::jsonb)) e
      where x.user_id = uid and x.collection = 'days' and x.id between d::text and d2::text;
    return jsonb_build_object('from', d, 'to', d2, 'entries', res);

  elsif p_tool = 'list_tasks' then
    s := coalesce(nullif(a->>'status', ''), 'open');
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'task_id', x.id, 'title', x.data->>'title', 'status', x.data->>'status',
        'weight', case x.data->>'weight' when 'light' then '軽い' when 'mid' then 'ふつう' when 'heavy' then '重い' end,
        'deadline', x.data->>'deadline', 'planned_date', x.data->>'plannedDate',
        'subtasks', (select jsonb_agg(jsonb_build_object('subtask_id', st->>'id', 'title', st->>'title', 'done', coalesce((st->>'done')::boolean, false)))
                     from jsonb_array_elements(case when jsonb_typeof(x.data->'steps') = 'array' then x.data->'steps' else '[]'::jsonb end) st)))
        order by x.data->>'deadline' nulls last, (x.data->>'createdAt')::bigint), '[]'::jsonb)
      into res from public.docs x
      where x.user_id = uid and x.collection = 'tasks' and (s = 'all' or x.data->>'status' = s)
        and (x.data->>'status' <> 'done' or (x.data->>'doneAt')::bigint > now_ms - 14 * 86400000);
    return jsonb_build_object('status', s, 'tasks', res);

  elsif p_tool = 'list_goals' then
    s := to_char(today, 'YYYY-MM');
    d := today - (extract(isodow from today)::int - 1);
    select jsonb_build_object('month', s, 'week_start', d,
        'month_goals', coalesce(jsonb_agg(g order by c) filter (where sc = 'month' and per = s), '[]'::jsonb),
        'week_goals', coalesce(jsonb_agg(g order by c) filter (where sc = 'week' and per = d::text), '[]'::jsonb))
      into res from (
        select x.data->>'scope' sc, x.data->>'period' per, coalesce((x.data->>'createdAt')::bigint, 0) c,
          jsonb_build_object('title', x.data->>'title', 'done', coalesce(x.data->>'status' = 'done', false)) g
        from public.docs x where x.user_id = uid and x.collection = 'goals') q;
    if coalesce((a->>'include_past')::boolean, false) then
      select coalesce(jsonb_agg(g order by c desc), '[]'::jsonb) into cur from (
        select coalesce((x.data->>'createdAt')::bigint, 0) c,
          jsonb_build_object('scope', x.data->>'scope', 'period', x.data->>'period', 'title', x.data->>'title', 'done', coalesce(x.data->>'status' = 'done', false)) g
        from public.docs x where x.user_id = uid and x.collection = 'goals'
          and ((x.data->>'scope' = 'month' and x.data->>'period' = s) or (x.data->>'scope' = 'week' and x.data->>'period' = d::text)) is not true
        order by c desc limit 30) q;
      res := res || jsonb_build_object('past_goals', cur);
    end if;
    return res;

  elsif p_tool = 'list_memos' then
    n := least(greatest(coalesce((a->>'limit')::int, 20), 1), 100);
    select coalesce(jsonb_agg(m order by (m->>'at') desc), '[]'::jsonb) into res from (
      select jsonb_build_object('at', to_char(readable.jst((x.data->>'createdAt')::bigint), 'YYYY-MM-DD HH24:MI'), 'text', x.data->>'text') m
      from public.docs x where x.user_id = uid and x.collection = 'memos'
      order by (x.data->>'createdAt')::bigint desc limit n) q;
    return jsonb_build_object('memos', res);

  -- ── 足す
  elsif p_tool = 'add_entry' then
    s := left(coalesce(a->>'text', ''), 2000);
    if s = '' and coalesce(a->>'mood', a->>'body') is null then raise exception 'text か mood・body のどれかが要る'; end if;
    t_ms := now_ms;
    if coalesce(a->>'time', '') ~ '^\d{1,2}:\d{2}$' then
      -- 「HH:MM」は今日（朝6時区切り）のその時刻。0〜5時は次の日の深夜
      t_ms := floor(extract(epoch from ((today::timestamp + (a->>'time')::time + case when split_part(a->>'time', ':', 1)::int < 6 then interval '1 day' else interval '0' end) at time zone 'Asia/Tokyo')) * 1000)::bigint;
    elsif coalesce(a->>'time', '') <> '' then
      t_ms := floor(extract(epoch from ((a->>'time')::timestamp at time zone 'Asia/Tokyo')) * 1000)::bigint;
    end if;
    if t_ms > now_ms + 5 * 60000 then raise exception 'まだ来ていない時刻には記録できない'; end if;
    if t_ms < now_ms - 3 * 86400000 then raise exception '3日より前には記録できない'; end if;
    d := ((to_timestamp(t_ms / 1000.0) at time zone 'Asia/Tokyo') - interval '6 hours')::date;
    cur := jsonb_strip_nulls(jsonb_build_object('id', nid, 't', t_ms, 'text', s,
      'mood', case when (a->>'mood') ~ '^[1-5]$' then (a->>'mood')::int end,
      'body', case when (a->>'body') ~ '^[1-5]$' then (a->>'body')::int end,
      'nap', case when (a->>'nap')::boolean then true end, 'by', 'muse'));
    insert into public.docs(user_id, collection, id, data, updated_at)
      values (uid, 'days', d::text, jsonb_build_object('date', d::text, 'entries', jsonb_build_array(cur)), now())
    on conflict (user_id, collection, id) do update
      set data = public.docs_merge(public.docs.data, jsonb_build_object('entries', jsonb_build_array(cur))), updated_at = now();
    return jsonb_build_object('ok', true, 'day', d, 'time', to_char(readable.jst(t_ms), 'MM/DD HH24:MI'), 'entry', cur);

  elsif p_tool = 'set_mode' then
    s := case lower(coalesce(a->>'mode', '')) when '好調' then 'good' when '普通' then 'normal' when 'ふつう' then 'normal' when '不調' then 'bad' when '休養' then 'rest' else lower(coalesce(a->>'mode', '')) end;
    if s not in ('good', 'normal', 'bad', 'rest') then raise exception 'mode は 好調・普通・不調・休養 のどれか'; end if;
    d := coalesce(nullif(a->>'date', '')::date, today);
    if d > today or d < today - 2 then raise exception '今日か、2日前までの日だけ'; end if;
    select x.data into cur from public.docs x where x.user_id = uid and x.collection = 'days' and x.id = d::text;
    res := jsonb_build_object('mode', s, 'modeAt', now_ms);
    if d = today and not coalesce(cur ? 'wakeAt', false) and not coalesce(cur ? 'mode', false) then res := res || jsonb_build_object('wakeAt', now_ms); end if;
    insert into public.docs(user_id, collection, id, data, updated_at)
      values (uid, 'days', d::text, jsonb_build_object('date', d::text) || res, now())
    on conflict (user_id, collection, id) do update set data = public.docs_merge(public.docs.data, res), updated_at = now();
    return jsonb_build_object('ok', true, 'day', d, 'mode', case s when 'good' then '好調' when 'normal' then '普通' when 'bad' then '不調' else '休養' end);

  elsif p_tool = 'add_task' then
    s := left(trim(coalesce(a->>'title', '')), 200);
    if s = '' then raise exception 'title が要る'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', nid || 's' || i, 'title', left(trim(v), 200), 'done', false)), '[]'::jsonb) into res
      from jsonb_array_elements_text(case when jsonb_typeof(a->'subtasks') = 'array' then a->'subtasks' else '[]'::jsonb end) with ordinality q(v, i)
      where trim(v) <> '';
    cur := jsonb_strip_nulls(jsonb_build_object('id', nid, 'title', s, 'status', 'open', 'createdAt', now_ms, 'by', 'muse',
      'weight', case a->>'weight' when '軽い' then 'light' when 'ふつう' then 'mid' when '重い' then 'heavy' when 'light' then 'light' when 'mid' then 'mid' when 'heavy' then 'heavy' end,
      'deadline', case when a->>'deadline' ~ '^\d{4}-\d{2}-\d{2}$' then a->>'deadline' end,
      'plannedDate', case when a->>'planned_date' ~ '^\d{4}-\d{2}-\d{2}$' then a->>'planned_date' end)) || jsonb_build_object('steps', res);
    insert into public.docs(user_id, collection, id, data, updated_at) values (uid, 'tasks', nid, cur, now());
    return jsonb_build_object('ok', true, 'task_id', nid, 'task', cur);

  elsif p_tool in ('add_subtask', 'complete_task', 'complete_subtask') then
    -- task_id か、まだのタスクの名前（同じ名前・一部が1つだけのとき）で探す
    tid := nullif(a->>'task_id', '');
    if tid is null or not exists (select 1 from public.docs x where x.user_id = uid and x.collection = 'tasks' and x.id = tid) then
      select min(x.id), count(*) into tid, n from public.docs x where x.user_id = uid and x.collection = 'tasks' and x.data->>'status' <> 'done'
        and x.data->>'title' = coalesce(a->>'task_title', a->>'task_id', '');
      if n <> 1 then
        select min(x.id), count(*) into tid, n from public.docs x where x.user_id = uid and x.collection = 'tasks' and x.data->>'status' <> 'done'
          and coalesce(a->>'task_title', a->>'task_id', '') <> '' and x.data->>'title' ilike '%' || coalesce(a->>'task_title', a->>'task_id') || '%';
      end if;
      if n <> 1 then raise exception 'タスクが見つからない（%件）。list_tasks で task_id を確かめて', n; end if;
    end if;
    if p_tool = 'add_subtask' then
      s := left(trim(coalesce(a->>'title', '')), 200);
      if s = '' then raise exception 'title が要る'; end if;
      update public.docs x set data = public.docs_merge(x.data, jsonb_build_object('steps',
          (case when jsonb_typeof(x.data->'steps') = 'array' then x.data->'steps' else '[]'::jsonb end) || jsonb_build_array(jsonb_build_object('id', nid, 'title', s, 'done', false)))), updated_at = now()
        where x.user_id = uid and x.collection = 'tasks' and x.id = tid returning x.data into cur;
      return jsonb_build_object('ok', true, 'task_id', tid, 'subtask_id', nid, 'task_title', cur->>'title');
    elsif p_tool = 'complete_task' then
      update public.docs x set data = public.docs_merge(x.data, jsonb_build_object('status', 'done', 'doneAt', now_ms)), updated_at = now()
        where x.user_id = uid and x.collection = 'tasks' and x.id = tid returning x.data into cur;
      return jsonb_build_object('ok', true, 'task_id', tid, 'title', cur->>'title', 'status', 'done');
    else
      s := coalesce(a->>'subtask_id', '');
      select x.data into cur from public.docs x where x.user_id = uid and x.collection = 'tasks' and x.id = tid;
      if not exists (select 1 from jsonb_array_elements(coalesce(cur->'steps', '[]'::jsonb)) st where st->>'id' = s) then
        select min(st->>'id'), count(*) into s, n from jsonb_array_elements(coalesce(cur->'steps', '[]'::jsonb)) st
          where not coalesce((st->>'done')::boolean, false) and coalesce(a->>'subtask_title', '') <> '' and st->>'title' ilike '%' || (a->>'subtask_title') || '%';
        if n <> 1 then raise exception 'サブタスクが見つからない（%件）。list_tasks で subtask_id を確かめて', n; end if;
      end if;
      update public.docs x set data = public.docs_merge(x.data, jsonb_build_object('steps',
          (select jsonb_agg(case when st->>'id' = s then st || jsonb_build_object('done', true, 'doneAt', now_ms) else st end) from jsonb_array_elements(x.data->'steps') st))), updated_at = now()
        where x.user_id = uid and x.collection = 'tasks' and x.id = tid returning x.data into cur;
      return jsonb_build_object('ok', true, 'task_id', tid, 'subtask_id', s, 'task_title', cur->>'title');
    end if;

  elsif p_tool = 'add_memo' then
    s := left(trim(coalesce(a->>'text', '')), 4000);
    if s = '' then raise exception 'text が要る'; end if;
    cur := jsonb_build_object('id', nid, 'text', s, 'createdAt', now_ms, 'by', 'muse');
    insert into public.docs(user_id, collection, id, data, updated_at) values (uid, 'memos', nid, cur, now());
    return jsonb_build_object('ok', true, 'memo', cur);

  -- ── 夜（2027-01-01）：締めたか・まだのこと・約束を読む／気分・体調・一言で締める
  elsif p_tool = 'get_night_status' then
    d := coalesce(nullif(a->>'date', '')::date, today);
    if d > today or d < today - 1 then raise exception '今日か昨日だけ'; end if;
    select x.data into cur from public.docs x where x.user_id = uid and x.collection = 'days' and x.id = d::text;
    select x.data into sj from public.docs x where x.user_id = uid and x.collection = 'settings' and x.id = 'main';
    cur := coalesce(cur, '{}'::jsonb); sj := coalesce(sj, '{}'::jsonb);
    ds := floor(extract(epoch from ((d::timestamp + interval '6 hours') at time zone 'Asia/Tokyo')) * 1000)::bigint;
    pj := case when jsonb_typeof(sj->'promises') = 'array' then sj->'promises'
      else '[{"id":"p1","title":"着替える","min":"上だけ"},{"id":"p2","title":"外に出る","min":"すこし"},{"id":"p3","title":"アニメ見る","min":"半分"}]'::jsonb end;
    return jsonb_strip_nulls(jsonb_build_object(
      'date', d,
      'closed', coalesce((cur->'close'->>'done')::boolean, false),
      'closed_at', case when coalesce((cur->'close'->>'done')::boolean, false) and cur->'close'->>'at' ~ '^\d+$' then to_char(readable.jst((cur->'close'->>'at')::bigint), 'MM/DD HH24:MI') end,
      'closed_by', case when coalesce((cur->'close'->>'done')::boolean, false) then coalesce(cur->'close'->>'by', 'daylog') end,
      'mood', case when cur->'close'->>'mood' ~ '^[1-5]$' then (cur->'close'->>'mood')::int end,
      'body', case when cur->'close'->>'body' ~ '^[1-5]$' then (cur->'close'->>'body')::int end,
      'comment', nullif(cur->'close'->>'text', ''),
      'daytime_mood_avg', (select round(avg((e->>'mood')::int), 1) from jsonb_array_elements(coalesce(cur->'entries', '[]'::jsonb)) e where e->>'mood' ~ '^[1-5]$'),
      'daytime_body_avg', (select round(avg((e->>'body')::int), 1) from jsonb_array_elements(coalesce(cur->'entries', '[]'::jsonb)) e where e->>'body' ~ '^[1-5]$'),
      'entries', jsonb_array_length(coalesce(cur->'entries', '[]'::jsonb)),
      'mode', case cur->>'mode' when 'good' then '好調' when 'normal' then '普通' when 'bad' then '不調' when 'rest' then '休養' end,
      'bedtime', coalesce(cur->'bedtime'->>'time', sj->>'bedTime', '02:30'),
      'promises', (select jsonb_agg(jsonb_build_object('title', p->>'title', 'min', p->>'min',
          'status', case cur->'promises'->>(p->>'id') when 'full' then 'ふつう' when 'min' then '半分' else 'まだ' end)) from jsonb_array_elements(pj) p),
      'done_tasks', (select jsonb_agg(x.data->>'title') from public.docs x where x.user_id = uid and x.collection = 'tasks'
          and x.data->>'status' = 'done' and x.data->>'doneAt' ~ '^\d+$' and (x.data->>'doneAt')::bigint between ds and ds + 86400000 - 1),
      'yesterday_unclosed', case when d = today and extract(hour from now() at time zone 'Asia/Tokyo') between 6 and 11
          and exists (select 1 from public.docs x where x.user_id = uid and x.collection = 'days' and x.id = (today - 1)::text
            and not coalesce((x.data->'close'->>'done')::boolean, false) and (jsonb_array_length(coalesce(x.data->'entries', '[]'::jsonb)) > 0 or x.data ? 'mode')) then true end,
      'note', '気分・体調は1〜5（1がいちばんしんどい）。closed が false なら、mood・body を聞いて close_day で締める'));

  elsif p_tool = 'close_day' then
    d := coalesce(nullif(a->>'date', '')::date, today);
    if d > today or d < today - 1 then raise exception '締められるのは今日か昨日だけ'; end if;
    if not (coalesce(a->>'mood', '') ~ '^[1-5]$' and coalesce(a->>'body', '') ~ '^[1-5]$') then raise exception 'mood と body（どちらも1〜5）が要る'; end if;
    select x.data into cur from public.docs x where x.user_id = uid and x.collection = 'days' and x.id = d::text;
    cur := coalesce(cur, '{}'::jsonb);
    res := coalesce(cur->'close', '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('mood', (a->>'mood')::int, 'body', (a->>'body')::int,
      'text', nullif(left(trim(coalesce(a->>'text', '')), 2000), '')));
    if coalesce((cur->'close'->>'done')::boolean, false) then
      -- もう締めてある：数字と一言だけ直す。締めた時刻・寝た時刻は最初のまま（何度呼ばれても壊れない）
      pj := jsonb_build_object('close', res);
    else
      res := res || jsonb_build_object('done', true, 'at', now_ms, 'by', 'muse');
      pj := jsonb_build_object('close', res, 'sleepAt', now_ms,
        'bedtime', (case when jsonb_typeof(cur->'bedtime') = 'object' then cur->'bedtime' else '{}'::jsonb end) || jsonb_build_object('actual', now_ms));
    end if;
    insert into public.docs(user_id, collection, id, data, updated_at)
      values (uid, 'days', d::text, jsonb_build_object('date', d::text) || pj, now())
    on conflict (user_id, collection, id) do update set data = public.docs_merge(public.docs.data, pj), updated_at = now();
    return jsonb_strip_nulls(jsonb_build_object('ok', true, 'day', d, 'already_closed', case when not (pj ? 'sleepAt') then true end,
      'mood', res->'mood', 'body', res->'body', 'comment', res->'text', 'closed_at', to_char(readable.jst((res->>'at')::bigint), 'MM/DD HH24:MI')));

  elsif p_tool = 'owner' then
    return jsonb_build_object('uid', uid, 'today', today);
  end if;
  raise exception 'unknown tool: %', p_tool;
end $$;
revoke all on function daylog_private.mcp_tool(text, jsonb) from public, anon, authenticated;
grant execute on function daylog_private.mcp_tool(text, jsonb) to service_role;
-- Edge Function（service_role）から rpc で呼ぶための入口。anon・authenticated からは呼べない
create or replace function public.daylog_mcp(p_tool text, p_args jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select daylog_private.mcp_tool(p_tool, p_args) $$;
revoke all on function public.daylog_mcp(text, jsonb) from public, anon, authenticated;
grant execute on function public.daylog_mcp(text, jsonb) to service_role;
grant usage on schema daylog_private to service_role;
