-- チャットの Claude が気分・体調を読めるように（2026-12-05）
-- ・readable.days の最後に、日中の記録（entries）の気分・体調の平均と、その日の代表の値を足す。
--   夜モードをしなかった日は締めの数字（close）が空なので、記録の平均で埋める
-- ・readable.kibun：最近の気分・体調を1回で読むための表（新しい順）
-- 記録そのものは変えない（見え方を足すだけ）

create or replace function readable.entry_score(p_data jsonb, p_key text)
returns numeric language sql immutable set search_path = '' as $$
  select round(avg((e ->> p_key)::numeric), 1)
  from jsonb_array_elements(coalesce(p_data -> 'entries', '[]'::jsonb)) e
  where (e ->> p_key) ~ '^[1-5]$'
$$;
revoke all on function readable.entry_score(jsonb, text) from public, anon, authenticated;

do $m$
declare d text;
begin
  d := pg_get_viewdef('readable.days'::regclass, true);
  if position('mood_avg' in d) > 0 then return; end if;
  d := regexp_replace(d, '\s+FROM docs d\s+LEFT JOIN', ',
    readable.entry_score(d.data, ''mood'') AS mood_avg,
    readable.entry_score(d.data, ''body'') AS body_avg,
    ( SELECT count(*) FROM jsonb_array_elements(COALESCE(d.data -> ''entries'', ''[]''::jsonb)) e WHERE (e ->> ''mood'') ~ ''^[1-5]$'' OR (e ->> ''body'') ~ ''^[1-5]$'')::integer AS scored_entries,
    COALESCE(((d.data -> ''close'') ->> ''mood'')::numeric, readable.entry_score(d.data, ''mood'')) AS mood_day,
    COALESCE(((d.data -> ''close'') ->> ''body'')::numeric, readable.entry_score(d.data, ''body'')) AS body_day,
    CASE WHEN (d.data -> ''close'') ->> ''mood'' IS NOT NULL THEN ''夜モードの締め'' WHEN readable.entry_score(d.data, ''mood'') IS NOT NULL THEN ''日中の記録の平均'' END AS mood_from
   FROM docs d
     LEFT JOIN');
  execute 'create or replace view readable.days as ' || d;
end $m$;

create or replace view readable.kibun as
select d.day,
  case d.mode when 'good' then '好調' when 'normal' then '普通' when 'bad' then '不調' when 'rest' then '休養' end as mode,
  d.mood_day as mood, d.body_day as body, d.mood_from,
  d.mood_avg, d.body_avg, d.close_mood, d.close_body, d.scored_entries, d.entry_count,
  ( select string_agg(x.t, ' / ' order by x.ts) from (
      select to_char(readable.jst((e ->> 't')::bigint), 'HH24:MI') || ' ' ||
             coalesce('気分' || (e ->> 'mood'), '') || coalesce('・体調' || (e ->> 'body'), '') ||
             case when coalesce(e ->> 'text', '') <> '' then '「' || left(e ->> 'text', 40) || '」' else '' end as t,
             (e ->> 't')::bigint as ts
      from public.docs x0, jsonb_array_elements(coalesce(x0.data -> 'entries', '[]'::jsonb)) e
      where x0.collection = 'days' and x0.id = d.day::text
        and ((e ->> 'mood') ~ '^[1-5]$' or (e ->> 'body') ~ '^[1-5]$')
    ) x ) as scores
from readable.days d
order by d.day desc;

revoke all on readable.days, readable.kibun from public, anon, authenticated;
comment on view readable.kibun is '最近の気分・体調（1〜5）。mood/body はその日の代表（夜モードの締め、なければ日中の記録の平均）。scores は数字を付けた記録の一覧';
