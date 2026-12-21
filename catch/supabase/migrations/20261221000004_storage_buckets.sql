-- T3 · Espaces de fichiers privés : imports (CSV supprimé après import), exports (lien temporaire), templates.
-- Le schéma storage n'existe que sur Supabase ; ignoré ailleurs (tests locaux).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values
      ('imports', 'imports', false),
      ('exports', 'exports', false),
      ('templates', 'templates', false)
    on conflict (id) do update set public = false;
  end if;
end $$;
