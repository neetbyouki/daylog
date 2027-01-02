-- データベースの記録（supabase_migrations.schema_migrations の docs_server_updated_at）から写した（2027-01-02）。今のデータベースには当ててある
create or replace function public.docs_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs for each row execute function public.docs_touch();
