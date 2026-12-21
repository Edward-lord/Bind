-- T5 · Droits par rôle (Backend Schema, « Droits d'accès et fichiers »).
-- Principes :
--  * Le rôle est lu dans profiles à partir de auth.jwt()->>'sub' (jeton Clerk, fournisseur tiers), par une fonction dédiée.
--  * Un utilisateur inactif ou inconnu ne voit rien (le rôle vaut NULL, aucune policy ne s'applique).
--  * Le serveur (clé de service, qui contourne la RLS) est seul à écrire dans jobs, documents, evidences,
--    field_sources, audit_log, et à créer des relationships : aucun droit d'écriture client sur ces tables.
--  * La RLS filtre les lignes ; les droits de colonne (GRANT UPDATE (...)) limitent ce qu'un rôle peut modifier.

-- 1. Fonctions de rôle -------------------------------------------------------------------------------------------
create function current_profile_id() returns uuid
  language sql stable security definer set search_path = ''
as $$
  select p.id from public.profiles p
  where p.clerk_user_id = (select auth.jwt() ->> 'sub') and p.active
$$;

create function current_app_role() returns app_role
  language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p
  where p.clerk_user_id = (select auth.jwt() ->> 'sub') and p.active
$$;

revoke all on function current_profile_id(), current_app_role() from public, anon;
grant execute on function current_profile_id(), current_app_role() to authenticated;

-- 2. Droits de table : tout fermer, puis ouvrir au minimum ---------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- Lecture (la RLS décide de qui voit quoi)
grant select on
  profiles, imports, accounts, contacts, competitors, companies, sites, documents, evidences, relationships,
  insights, actions, internal_notes, news, field_sources, jobs, exports, suppression_list, audit_log, company_status
to authenticated;

-- Écriture client : uniquement ce que la matrice permet
grant insert, update, delete on profiles, accounts, contacts, competitors, companies, sites, insights to authenticated;
grant insert, update, delete on internal_notes, actions to authenticated;
grant insert, update, delete on suppression_list to authenticated;
-- Validation d'un lien : seulement ces colonnes (proof, company_id, competitor_id restent réservés au serveur)
grant update (review, reviewed_by, reviewed_at, correction) on relationships to authenticated;
-- Sélection de la veille : seulement ces colonnes
grant update (selected, impact) on news to authenticated;

-- 3. Policies ----------------------------------------------------------------------------------------------------
-- Lecture ouverte à tout utilisateur actif : entreprises, preuves, veille, comptes, contacts, concurrents, notes, actions.
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','contacts','competitors','companies','sites','documents','evidences',
                           'relationships','insights','actions','internal_notes','news','field_sources']
  loop
    execute format('create policy %I on %I for select to authenticated using (current_app_role() is not null)',
                   t || '_read', t);
  end loop;
end $$;

-- Administrateur : tout sur les données métier gérées par l'interface.
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','contacts','competitors','companies','sites','insights',
                           'internal_notes','actions','suppression_list']
  loop
    execute format('create policy %I on %I for all to authenticated using (current_app_role() = ''admin'') with check (current_app_role() = ''admin'')',
                   t || '_admin_all', t);
  end loop;
end $$;

-- Validation des liens : administrateur et commercial (pas marketing, pas direction). La décision porte l'auteur.
create policy relationships_review on relationships for update to authenticated
  using (current_app_role() in ('admin', 'commercial'))
  with check (
    current_app_role() in ('admin', 'commercial')
    and (review = 'pending' or reviewed_by = current_profile_id())
  );

-- Veille : administrateur et marketing sélectionnent les faits (impact requis avant sélection : contrainte de la table).
create policy news_select_by_marketing on news for update to authenticated
  using (current_app_role() in ('admin', 'marketing'))
  with check (current_app_role() in ('admin', 'marketing'));

-- Notes et actions : le commercial crée, et modifie les siennes (pas de suppression).
create policy internal_notes_commercial_insert on internal_notes for insert to authenticated
  with check (current_app_role() = 'commercial' and author_id = current_profile_id());
create policy internal_notes_commercial_update on internal_notes for update to authenticated
  using (current_app_role() = 'commercial' and author_id = current_profile_id())
  with check (current_app_role() = 'commercial' and author_id = current_profile_id());

create policy actions_commercial_insert on actions for insert to authenticated
  with check (current_app_role() = 'commercial' and owner_id = current_profile_id());
create policy actions_commercial_update on actions for update to authenticated
  using (current_app_role() = 'commercial' and owner_id = current_profile_id())
  with check (current_app_role() = 'commercial' and owner_id = current_profile_id());

-- Imports, collectes, journal, exports, liste d'exclusion : lecture restreinte.
create policy imports_read on imports for select to authenticated using (current_app_role() = 'admin');
create policy jobs_read on jobs for select to authenticated using (current_app_role() in ('admin', 'marketing', 'direction'));
create policy audit_log_read on audit_log for select to authenticated using (current_app_role() in ('admin', 'direction'));
create policy exports_read on exports for select to authenticated
  using (current_app_role() = 'admin' or requested_by = current_profile_id());
create policy suppression_list_read on suppression_list for select to authenticated using (current_app_role() = 'admin');
