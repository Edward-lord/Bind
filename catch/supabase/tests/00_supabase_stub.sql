-- Simule ce que Supabase fournit : rôles anon/authenticated/service_role et auth.jwt() (jeton lu dans request.jwt.claims).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language plpgsql stable as $$
begin
  return coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
end $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase donne par défaut tous les droits au rôle de service (qui contourne la RLS) sur le schéma public.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on tables to anon, authenticated;  -- défaut Supabase, que la migration T5 referme
