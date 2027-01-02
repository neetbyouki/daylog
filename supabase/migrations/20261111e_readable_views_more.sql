-- データベースの記録（supabase_migrations.schema_migrations の readable_views_more）から写した（2027-01-02）。今のデータベースには当ててある
-- 読むための表に、足りなかった情報を足す（今ある列はそのまま、後ろに足す）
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
       jsonb_array_length(coalesce(d.data->'entries', '[]'::jsonb)) as entry_count,
       to_char(readable.jst((d.data->>'modeAt')::bigint), 'HH24:MI') as mode_set_at,
       d.data->'wakePlan'->>'time' as wake_plan,
       d.data->'bedtime'->>'reason' as bedtime_reason,
       d.data->'close'->>'comment' as close_comment,
       coalesce((d.data->'close'->>'done')::boolean, false) as night_mode_done,
       to_char(readable.jst((d.data->'habits'->>'bathAt')::bigint), 'HH24:MI') as bath_at,
       (select string_agg(case when k ilike 'VALORANT%' then 'Valorant' else k end || ' ' || v || '分', '、' order by v::int desc)
          from jsonb_each_text(coalesce(pc.data->'games', '{}'::jsonb)) as g(k, v) where k <> '~blank') as games,
       (pc.data->>'activeMinutes')::int as pc_active_minutes,
       (select string_agg(to_char(readable.jst((n->>'from')::bigint), 'HH24:MI') || '〜' || to_char(readable.jst((n->>'to')::bigint), 'HH24:MI'), '、')
          from jsonb_array_elements(coalesce(pc.data->'naps', '[]'::jsonb)) n) as pc_naps,
       d.data->'suggest'->>'text' as claude_note
from public.docs d
left join public.docs pc on pc.collection = 'pc' and pc.id = d.id and pc.user_id = d.user_id
where d.collection = 'days'
order by 1;

create or replace view readable.tasks as
select d.data->>'title' as title,
       d.data->>'status' as status,
       d.data->>'weight' as weight,
       (d.data->>'deadline')::date as deadline,
       (d.data->>'plannedDate')::date as planned_date,
       to_char(readable.jst((d.data->>'doneAt')::bigint), 'MM/DD HH24:MI') as done_at,
       (select count(*) from jsonb_array_elements(coalesce(d.data->'steps', '[]'::jsonb)) s where (s->>'done')::boolean) || '/' ||
         jsonb_array_length(coalesce(d.data->'steps', '[]'::jsonb)) as steps,
       d.id,
       to_char(readable.jst((d.data->>'createdAt')::bigint), 'MM/DD') as created,
       (select g.data->>'title' from public.docs g where g.collection = 'goals' and g.id = d.data->>'goalId' and g.user_id = d.user_id) as goal
from public.docs d
where d.collection = 'tasks';

create or replace view readable.task_steps as
select t.data->>'title' as task, s->>'title' as step, coalesce((s->>'done')::boolean, false) as done,
       to_char(readable.jst((s->>'doneAt')::bigint), 'MM/DD HH24:MI') as done_at
from public.docs t, jsonb_array_elements(coalesce(t.data->'steps', '[]'::jsonb)) s
where t.collection = 'tasks';

create or replace view readable.settings as
select d.data->>'wakeTime' as wake_time,
       (select string_agg((array['日','月','火','水','木','金','土'])[x::int + 1], '・' order by x::int) from jsonb_array_elements_text(coalesce(d.data->'craftDays', '[]'::jsonb)) x) as craft_days,
       coalesce((d.data->>'bedtimeNotify')::boolean, false) as bedtime_notify,
       d.data->'gameExes' as game_exes
from public.docs d where d.collection = 'settings' and d.id = 'main';

create or replace view readable.pc_minutes as
select readable.jst(t) as at_jst, idle as idle_seconds,
       case when game = '~blank' then '空白（音が鳴っていた）' else game end as game
from public.pc_log;

revoke all on all tables in schema readable from public, anon, authenticated;
