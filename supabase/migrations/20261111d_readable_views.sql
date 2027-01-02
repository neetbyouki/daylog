-- データベースの記録（supabase_migrations.schema_migrations の readable_views）から写した（2027-01-02）。今のデータベースには当ててある
-- チャットのClaudeが読みやすいように、日本時間の時刻に直した「読むための表」を別の場所（公開しない schema）に作る
create schema if not exists readable;
revoke all on schema readable from public, anon, authenticated;

-- ミリ秒の時刻 → 日本時間
create or replace function readable.jst(ms bigint) returns timestamp language sql immutable as $$
  select case when ms is null then null else (to_timestamp(ms / 1000.0) at time zone 'Asia/Tokyo') end
$$;

-- 日記（記録）：1件1行、日本時間
create or replace view readable.entries as
select d.id::date as day,
       readable.jst((e->>'t')::bigint) as at_jst,
       to_char(readable.jst((e->>'t')::bigint), 'HH24:MI') as time,
       e->>'text' as text,
       (e->>'mood')::int as mood,
       (e->>'body')::int as body,
       coalesce((e->>'nap')::boolean, false) as nap
from public.docs d, jsonb_array_elements(coalesce(d.data->'entries', '[]'::jsonb)) e
where d.collection = 'days'
order by 2;

-- 予定（Daylogから入れた予定）：始まり・終わり・長さ
create or replace view readable.plans as
select (p->>'date')::date as day,
       p->>'start' as start_time,
       to_char(((p->>'date') || ' ' || (p->>'start'))::timestamp + make_interval(mins => coalesce((p->>'minutes')::int, 0))
               + case when (p->>'start') < '06:00' then interval '1 day' else interval '0' end, 'HH24:MI') as end_time,
       (p->>'minutes')::int as minutes,
       p->>'title' as title,
       p->>'taskId' as task_id,
       d.id::date as planned_on
from public.docs d, jsonb_array_elements(coalesce(d.data->'plan', '[]'::jsonb)) p
where d.collection = 'days'
order by 1, 2;

-- 予定を早く終えた／キャンセルした記録
create or replace view readable.event_changes as
select d.id::date as day,
       v->>'title' as title,
       to_char(readable.jst((v->>'start')::bigint), 'HH24:MI') as start_time,
       to_char(readable.jst((v->>'end')::bigint), 'HH24:MI') as planned_end,
       to_char(readable.jst((v->>'endedAt')::bigint), 'HH24:MI') as ended_at,
       coalesce((v->>'canceled')::boolean, false) as canceled
from public.docs d, jsonb_each(coalesce(d.data->'evlog', '{}'::jsonb)) as x(k, v)
where d.collection = 'days';

-- 1日のまとめ：体調モード・起きた/寝た・就寝目安・締めのスコア・ゲーム時間
create or replace view readable.days as
select d.id::date as day,
       d.data->>'mode' as mode,
       to_char(readable.jst(least(nullif((d.data->>'wakeAt'), '')::bigint, (pc.data->>'first')::bigint)), 'MM/DD HH24:MI') as woke,
       to_char(readable.jst(coalesce((d.data->>'sleepAt')::bigint, (pc.data->>'last')::bigint)), 'MM/DD HH24:MI') as slept,
       d.data->'bedtime'->>'time' as bedtime_target,
       (d.data->'close'->>'mood')::int as close_mood,
       (d.data->'close'->>'body')::int as close_body,
       d.data->'close'->>'text' as close_text,
       d.data->'close'->>'name' as constellation,
       coalesce((d.data->'habits'->>'bath')::boolean, false) as bath,
       coalesce((d.data->>'meds')::boolean, false) as meds,
       (pc.data->>'gameMinutes')::int - coalesce((pc.data->'games'->>'~blank')::int, 0) as game_minutes,
       coalesce((pc.data->'games'->>'~blank')::int, 0) as blank_minutes,
       jsonb_array_length(coalesce(d.data->'entries', '[]'::jsonb)) as entry_count
from public.docs d
left join public.docs pc on pc.collection = 'pc' and pc.id = d.id and pc.user_id = d.user_id
where d.collection = 'days'
order by 1;

-- タスク
create or replace view readable.tasks as
select d.data->>'title' as title,
       d.data->>'status' as status,
       d.data->>'weight' as weight,
       (d.data->>'deadline')::date as deadline,
       (d.data->>'plannedDate')::date as planned_date,
       to_char(readable.jst((d.data->>'doneAt')::bigint), 'MM/DD HH24:MI') as done_at,
       (select count(*) from jsonb_array_elements(coalesce(d.data->'steps', '[]'::jsonb)) s where (s->>'done')::boolean) || '/' ||
         jsonb_array_length(coalesce(d.data->'steps', '[]'::jsonb)) as steps,
       d.id
from public.docs d where d.collection = 'tasks';

-- 目標とメモ
create or replace view readable.goals as
select d.data->>'scope' as scope, d.data->>'period' as period, d.data->>'title' as title, d.data->>'status' as status
from public.docs d where d.collection = 'goals';
create or replace view readable.memos as
select to_char(readable.jst((d.data->>'createdAt')::bigint), 'YYYY-MM-DD HH24:MI') as created, d.data->>'text' as text
from public.docs d where d.collection = 'memos' order by 1;

revoke all on all tables in schema readable from public, anon, authenticated;
revoke all on all functions in schema readable from public, anon, authenticated;
