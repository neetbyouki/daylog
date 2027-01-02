-- データベースの記録（supabase_migrations.schema_migrations の readable_entries_id）から写した（2027-01-02）。今のデータベースには当ててある
create or replace view readable.entries as
select d.id::date as day,
       readable.jst((e->>'t')::bigint) as at_jst,
       to_char(readable.jst((e->>'t')::bigint), 'HH24:MI') as time,
       e->>'text' as text,
       (e->>'mood')::int as mood,
       (e->>'body')::int as body,
       coalesce((e->>'nap')::boolean, false) as nap,
       e->>'id' as id
from public.docs d, jsonb_array_elements(coalesce(d.data->'entries', '[]'::jsonb)) e
where d.collection = 'days'
order by 2;
revoke all on all tables in schema readable from public, anon, authenticated;
