-- Let signed-in participants receive new message envelopes as soon as they are
-- sent. RLS on public.messages decides which rows each subscriber may receive.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'messages'
     )
  then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;
end
$$;
