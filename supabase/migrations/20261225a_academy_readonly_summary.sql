-- データベースの記録（supabase_migrations.schema_migrations の academy_readonly_summary）から写した（2027-01-02）。今のデータベースには当ててある
-- CREATIVE ACADEMY 用の読み取り専用の入口。
-- 返すのは数値と時刻だけ（起床・就寝・体調モード・気分/体調の点数・就寝予定・PCの稼働分数・カレンダーの表示設定）。
-- 日記の本文、締めの文章、服薬、タスク、メモは返さない。書き込みは一切しない（STABLE）。
create or replace function api_daylog.academy(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $fn$
  with me as (select ops.me() as id),
  lim as (select least(greatest(coalesce(p_days, 14), 1), 31) as n),
  d as (
    select x.id, x.data, x.updated_at
      from public.docs x, me, lim
     where x.user_id = me.id and x.collection = 'days' and x.id ~ '^\d{4}-\d{2}-\d{2}$'
       and x.id >= to_char((now() at time zone 'Asia/Tokyo') - make_interval(days => lim.n + 1), 'YYYY-MM-DD')
  ),
  p as (
    select x.id, x.data
      from public.docs x, me, lim
     where x.user_id = me.id and x.collection = 'pc' and x.id ~ '^\d{4}-\d{2}-\d{2}$'
       and x.id >= to_char((now() at time zone 'Asia/Tokyo') - make_interval(days => lim.n + 2), 'YYYY-MM-DD')
  )
  select jsonb_build_object(
    'v', 1,
    'at', floor(extract(epoch from now()) * 1000)::bigint,
    'updated', (select floor(extract(epoch from max(d.updated_at)) * 1000)::bigint from d),
    'days', coalesce((select jsonb_agg(jsonb_build_object(
        'd', d.id,
        'wakeAt', case when jsonb_typeof(d.data->'wakeAt') = 'number' then d.data->'wakeAt' end,
        'wakeFix', (d.data->>'wakeFix') = 'true',
        'sleepAt', case when jsonb_typeof(d.data->'sleepAt') = 'number' then d.data->'sleepAt' end,
        'mode', case when d.data->>'mode' in ('good', 'normal', 'bad', 'rest') then d.data->'mode' end,
        'closeMood', case when jsonb_typeof(d.data->'close'->'mood') = 'number' then d.data->'close'->'mood' end,
        'closeBody', case when jsonb_typeof(d.data->'close'->'body') = 'number' then d.data->'close'->'body' end,
        'bedPlan', case when (d.data->'bedtime'->>'time') ~ '^\d{1,2}:\d{2}$' then d.data->'bedtime'->'time' end,
        'marks', (select coalesce(jsonb_agg(jsonb_build_object(
                     't', case when jsonb_typeof(e->'t') = 'number' then e->'t' end,
                     'mood', case when jsonb_typeof(e->'mood') = 'number' then e->'mood' end,
                     'body', case when jsonb_typeof(e->'body') = 'number' then e->'body' end)), '[]'::jsonb)
                    from jsonb_array_elements(case when jsonb_typeof(d.data->'entries') = 'array' then d.data->'entries' else '[]'::jsonb end) e
                   where jsonb_typeof(e) = 'object' and (jsonb_typeof(e->'mood') = 'number' or jsonb_typeof(e->'body') = 'number')),
        'u', floor(extract(epoch from d.updated_at) * 1000)::bigint
      ) order by d.id) from d), '[]'::jsonb),
    'pc', coalesce((select jsonb_object_agg(p.id, jsonb_build_object(
        'first', case when jsonb_typeof(p.data->'first') = 'number' then p.data->'first' end,
        'last', case when jsonb_typeof(p.data->'last') = 'number' then p.data->'last' end,
        'active', case when jsonb_typeof(p.data->'activeMinutes') = 'number' then p.data->'activeMinutes' end,
        'game', case when jsonb_typeof(p.data->'gameMinutes') = 'number' then p.data->'gameMinutes' end)) from p), '{}'::jsonb),
    'cals', (select case when jsonb_typeof(x.data->'cals') = 'object' then x.data->'cals' end
               from public.docs x, me where x.user_id = me.id and x.collection = 'settings' and x.id = 'main')
  )
$fn$;

alter function api_daylog.academy(int) owner to daylog_api;
revoke all on function api_daylog.academy(int) from public;
grant execute on function api_daylog.academy(int) to postgres;

comment on function api_daylog.academy(int) is 'CREATIVE ACADEMY 用。読み取り専用。数値と時刻だけ返す。';
