-- Tests RLS par rôle. Données fictives. Tout est annulé à la fin.
begin;

-- Aides : exécuter une requête sous un rôle Postgres et un jeton donnés, puis revenir superutilisateur.
--  cnt(...)  : nombre de lignes visibles (-1 si l'accès à la table est refusé)
--  wr(...)   : nombre de lignes écrites  (-1 si l'écriture est refusée ; 0 si la RLS filtre tout)
create function run_as(pg_role text, sub text, stmt text, is_write boolean) returns int language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claims', coalesce(json_build_object('sub', sub)::text, ''), true);
  perform set_config('role', pg_role, true);
  begin
    if is_write then
      execute stmt;
      get diagnostics n = row_count;
    else
      execute 'select count(*) from (' || stmt || ') q' into n;
    end if;
  exception when insufficient_privilege then
    n := -1;
  end;
  execute 'reset role';
  return n;
end $$;
create function cnt(sub text, stmt text) returns int language sql as $$ select run_as('authenticated', sub, stmt, false) $$;
create function wr(sub text, stmt text) returns int language sql as $$ select run_as('authenticated', sub, stmt, true) $$;
create function check_eq(label text, actual int, expected int) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'Échec : % (obtenu %, attendu %)', label, actual, expected; end if;
end $$;
create function check_write(label text, actual int, allowed boolean) returns void language plpgsql as $$
begin
  if (actual > 0) is distinct from allowed then
    raise exception 'Échec : % (résultat %, autorisé attendu : %)', label, actual, allowed;
  end if;
end $$;

-- Jeu fictif -----------------------------------------------------------------------------------------------------
insert into profiles (id, clerk_user_id, email, role, active) values
  ('10000000-0000-0000-0000-000000000001', 'u_admin',  'admin@example.test',  'admin', true),
  ('10000000-0000-0000-0000-000000000002', 'u_mkt',    'mkt@example.test',    'marketing', true),
  ('10000000-0000-0000-0000-000000000003', 'u_com1',   'com1@example.test',   'commercial', true),
  ('10000000-0000-0000-0000-000000000004', 'u_com2',   'com2@example.test',   'commercial', true),
  ('10000000-0000-0000-0000-000000000005', 'u_dir',    'dir@example.test',    'direction', true),
  ('10000000-0000-0000-0000-000000000006', 'u_off',    'off@example.test',    'admin', false);  -- admin DÉSACTIVÉ
insert into accounts (id, crm_id, name) values ('20000000-0000-0000-0000-000000000001', 'crm-1', 'Compte fictif');
insert into companies (id, name, account_id) values ('30000000-0000-0000-0000-000000000001', 'Entreprise fictive', '20000000-0000-0000-0000-000000000001');
insert into competitors (id, name) values ('40000000-0000-0000-0000-000000000001', 'Concurrent fictif');
insert into jobs (id, kind) values ('50000000-0000-0000-0000-000000000001', 'collect');
insert into documents (id, url, doc_type, content_hash, job_id) values ('60000000-0000-0000-0000-000000000001', 'https://example.test/a', 'site', 'h', '50000000-0000-0000-0000-000000000001');
insert into relationships (id, company_id, competitor_id, proof) values ('70000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'probable');
insert into evidences (relationship_id, document_id, quote, reasoning) values ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'q', 'r');
insert into internal_notes (id, company_id, body, author_id) values ('80000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'note de com1', '10000000-0000-0000-0000-000000000003');
insert into actions (id, company_id, title, owner_id, due_date) values ('90000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'action de com1', '10000000-0000-0000-0000-000000000003', current_date + 7);
insert into news (id, document_id, title) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'fait');
insert into imports (kind, file_name) values ('accounts', 'f.csv');
insert into audit_log (event) values ('e');
insert into suppression_list (email) values ('refus@example.test');
insert into field_sources (entity_type, entity_id, field_name) values ('company', '30000000-0000-0000-0000-000000000001', 'website');
insert into exports (kind, file_path, requested_by, expires_at) values
  ('xlsx', 'p1', '10000000-0000-0000-0000-000000000002', now() + interval '1 day'),
  ('xlsx', 'p2', '10000000-0000-0000-0000-000000000003', now() + interval '1 day');

-- 1. Anonyme, inconnu, inactif : rien ----------------------------------------------------------------------------
select check_eq('anon : accès refusé à companies', run_as('anon', null, 'select 1 from companies', false), -1);
select check_eq('anon : accès refusé à la vue', run_as('anon', null, 'select 1 from company_status', false), -1);
select check_eq('utilisateur inconnu ne voit aucune entreprise', cnt('u_ghost', 'select 1 from companies'), 0);
select check_eq('utilisateur inconnu ne voit aucun profil', cnt('u_ghost', 'select 1 from profiles'), 0);
select check_eq('admin désactivé ne voit aucun compte', cnt('u_off', 'select 1 from accounts'), 0);
select check_eq('admin désactivé ne voit pas le journal', cnt('u_off', 'select 1 from audit_log'), 0);
select check_write('admin désactivé ne peut pas écrire', wr('u_off', $$insert into competitors (name) values ('X')$$), false);
select check_eq('jeton sans sub = rien', run_as('authenticated', null, 'select 1 from companies', false), 0);

-- 2. Lecture : entreprises, preuves, veille, comptes, contacts (tous les rôles actifs) --------------------------
do $$
declare s text; t text;
begin
  foreach s in array array['u_admin','u_mkt','u_com1','u_dir'] loop
    foreach t in array array['companies','accounts','competitors','documents','evidences','relationships','news',
                             'internal_notes','actions','field_sources','company_status'] loop
      perform check_eq(format('%s lit %s', s, t), cnt(s, 'select 1 from ' || t), 1);
    end loop;
    perform check_eq(format('%s lit les profils', s), cnt(s, 'select 1 from profiles'), 6);
  end loop;
end $$;

-- 3. Lecture restreinte -----------------------------------------------------------------------------------------
select check_eq('imports : admin voit', cnt('u_admin', 'select 1 from imports'), 1);
select check_eq('imports : marketing non', cnt('u_mkt', 'select 1 from imports'), 0);
select check_eq('imports : commercial non', cnt('u_com1', 'select 1 from imports'), 0);
select check_eq('imports : direction non', cnt('u_dir', 'select 1 from imports'), 0);
select check_eq('journal : admin', cnt('u_admin', 'select 1 from audit_log'), 1);
select check_eq('journal : direction', cnt('u_dir', 'select 1 from audit_log'), 1);
select check_eq('journal : marketing non', cnt('u_mkt', 'select 1 from audit_log'), 0);
select check_eq('journal : commercial non', cnt('u_com1', 'select 1 from audit_log'), 0);
select check_eq('collectes : admin', cnt('u_admin', 'select 1 from jobs'), 1);
select check_eq('collectes : marketing', cnt('u_mkt', 'select 1 from jobs'), 1);
select check_eq('collectes : direction', cnt('u_dir', 'select 1 from jobs'), 1);
select check_eq('collectes : commercial non', cnt('u_com1', 'select 1 from jobs'), 0);
select check_eq('liste d''exclusion : admin seul', cnt('u_admin', 'select 1 from suppression_list'), 1);
select check_eq('liste d''exclusion : commercial non', cnt('u_com1', 'select 1 from suppression_list'), 0);
select check_eq('liste d''exclusion : direction non', cnt('u_dir', 'select 1 from suppression_list'), 0);
select check_eq('exports : admin voit tout', cnt('u_admin', 'select 1 from exports'), 2);
select check_eq('exports : marketing voit les siens', cnt('u_mkt', 'select 1 from exports'), 1);
select check_eq('exports : commercial voit les siens', cnt('u_com1', 'select 1 from exports'), 1);
select check_eq('exports : com2 ne voit rien', cnt('u_com2', 'select 1 from exports'), 0);

-- 4. Écriture : imports/concurrents/utilisateurs = administrateur seul -------------------------------------------
select check_write('admin ajoute un concurrent', wr('u_admin', $$insert into competitors (name) values ('Nouveau')$$), true);
select check_write('marketing ne peut pas ajouter un concurrent', wr('u_mkt', $$insert into competitors (name) values ('M')$$), false);
select check_write('commercial ne peut pas ajouter un concurrent', wr('u_com1', $$insert into competitors (name) values ('C')$$), false);
select check_write('direction ne peut pas ajouter un concurrent', wr('u_dir', $$insert into competitors (name) values ('D')$$), false);
select check_write('commercial ne modifie pas un concurrent', wr('u_com1', $$update competitors set website = 'x'$$), false);
select check_write('commercial ne modifie pas une entreprise', wr('u_com1', $$update companies set is_target = true$$), false);
select check_write('admin modifie une entreprise', wr('u_admin', $$update companies set is_target = true$$), true);
select check_write('commercial ne supprime pas un compte', wr('u_com1', $$delete from accounts$$), false);
-- escalade de privilège
select check_write('commercial ne peut pas se promouvoir admin', wr('u_com1', $$update profiles set role = 'admin' where clerk_user_id = 'u_com1'$$), false);
select check_write('commercial ne crée pas de profil', wr('u_com1', $$insert into profiles (clerk_user_id, email, role) values ('u_x','x@example.test','admin')$$), false);
select check_write('admin crée un profil', wr('u_admin', $$insert into profiles (clerk_user_id, email, role) values ('u_new','n@example.test','commercial')$$), true);
select check_write('commercial n''écrit pas la liste d''exclusion', wr('u_com1', $$insert into suppression_list (email) values ('x@example.test')$$), false);
select check_write('admin écrit la liste d''exclusion', wr('u_admin', $$insert into suppression_list (email) values ('x@example.test')$$), true);

-- 5. Tables réservées au serveur : aucun droit d'écriture client, même pour l'administrateur ----------------------
do $do$
declare s text;
begin
  foreach s in array array['u_admin','u_mkt','u_com1','u_dir'] loop
    perform check_write(s || ' n''écrit pas jobs', wr(s, $$insert into jobs (kind) values ('x')$$), false);
    perform check_write(s || ' n''écrit pas documents', wr(s, $$insert into documents (url, doc_type, content_hash) values ('https://example.test/z','site','z')$$), false);
    perform check_write(s || ' n''écrit pas evidences', wr(s, $$insert into evidences (relationship_id, internal_note_id, quote, reasoning) values ('70000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000001','q','r')$$), false);
    perform check_write(s || ' ne crée pas de relationship', wr(s, $$insert into relationships (company_id, competitor_id, proof) values ('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','weak')$$), false);
    perform check_write(s || ' ne supprime pas de relationship', wr(s, $$delete from relationships$$), false);
    perform check_write(s || ' n''écrit pas field_sources', wr(s, $$insert into field_sources (entity_type, entity_id, field_name) values ('company','30000000-0000-0000-0000-000000000001','x')$$), false);
    perform check_write(s || ' n''écrit pas audit_log', wr(s, $$insert into audit_log (event) values ('forge')$$), false);
    perform check_write(s || ' ne modifie pas imports', wr(s, $$update imports set status = 'done'$$), false);
    perform check_write(s || ' n''écrit pas exports', wr(s, $$insert into exports (kind, file_path, expires_at) values ('x','p', now())$$), false);
  end loop;
end $do$;

-- 6. Validation des liens : administrateur et commercial, avec traçabilité ---------------------------------------
select check_write('marketing ne valide pas', wr('u_mkt', $$update relationships set review='approved', reviewed_by='10000000-0000-0000-0000-000000000002', reviewed_at=now()$$), false);
select check_write('direction ne valide pas', wr('u_dir', $$update relationships set review='approved', reviewed_by='10000000-0000-0000-0000-000000000005', reviewed_at=now()$$), false);
select check_write('commercial ne signe pas au nom d''un autre', wr('u_com1', $$update relationships set review='approved', reviewed_by='10000000-0000-0000-0000-000000000004', reviewed_at=now()$$), false);
select check_write('commercial ne change pas le statut de preuve', wr('u_com1', $$update relationships set proof='confirmed'$$), false);
select check_write('commercial ne réattribue pas le lien', wr('u_com1', $$update relationships set company_id = company_id$$), false);
select check_write('commercial valide un lien', wr('u_com1', $$update relationships set review='approved', reviewed_by='10000000-0000-0000-0000-000000000003', reviewed_at=now()$$), true);
select check_write('commercial écarte un lien avec correction', wr('u_com1', $$update relationships set review='rejected', correction='Mauvaise entreprise', reviewed_by='10000000-0000-0000-0000-000000000003', reviewed_at=now()$$), true);
select check_write('admin valide un lien', wr('u_admin', $$update relationships set review='approved', reviewed_by='10000000-0000-0000-0000-000000000001', reviewed_at=now()$$), true);

-- 7. Notes et actions : le commercial crée et modifie les siennes ------------------------------------------------
select check_write('com1 crée sa note', wr('u_com1', $$insert into internal_notes (company_id, body, author_id) values ('30000000-0000-0000-0000-000000000001','n','10000000-0000-0000-0000-000000000003')$$), true);
select check_write('com1 ne crée pas une note au nom de com2', wr('u_com1', $$insert into internal_notes (company_id, body, author_id) values ('30000000-0000-0000-0000-000000000001','n','10000000-0000-0000-0000-000000000004')$$), false);
select check_write('com1 modifie sa note', wr('u_com1', $$update internal_notes set body='maj' where id='80000000-0000-0000-0000-000000000001'$$), true);
select check_write('com2 ne modifie pas la note de com1', wr('u_com2', $$update internal_notes set body='piratage' where id='80000000-0000-0000-0000-000000000001'$$), false);
select check_write('com1 ne s''approprie pas une note', wr('u_com2', $$update internal_notes set author_id='10000000-0000-0000-0000-000000000004' where id='80000000-0000-0000-0000-000000000001'$$), false);
select check_write('com1 ne supprime pas sa note', wr('u_com1', $$delete from internal_notes where id='80000000-0000-0000-0000-000000000001'$$), false);
select check_write('marketing ne crée pas de note', wr('u_mkt', $$insert into internal_notes (company_id, body, author_id) values ('30000000-0000-0000-0000-000000000001','n','10000000-0000-0000-0000-000000000002')$$), false);
select check_write('direction ne crée pas de note', wr('u_dir', $$insert into internal_notes (company_id, body, author_id) values ('30000000-0000-0000-0000-000000000001','n','10000000-0000-0000-0000-000000000005')$$), false);
select check_write('admin supprime une note', wr('u_admin', $$delete from internal_notes where id='80000000-0000-0000-0000-000000000001'$$), true);

select check_write('com1 crée son action', wr('u_com1', $$insert into actions (company_id, title, owner_id, due_date) values ('30000000-0000-0000-0000-000000000001','action fictive','10000000-0000-0000-0000-000000000003', current_date)$$), true);
select check_write('com1 ne crée pas d''action pour com2', wr('u_com1', $$insert into actions (company_id, title, owner_id, due_date) values ('30000000-0000-0000-0000-000000000001','action fictive','10000000-0000-0000-0000-000000000004', current_date)$$), false);
select check_write('com1 modifie son action', wr('u_com1', $$update actions set status='done' where id='90000000-0000-0000-0000-000000000001'$$), true);
select check_write('com2 ne modifie pas l''action de com1', wr('u_com2', $$update actions set status='done' where id='90000000-0000-0000-0000-000000000001'$$), false);
select check_write('com1 ne réattribue pas son action', wr('u_com1', $$update actions set owner_id='10000000-0000-0000-0000-000000000004' where id='90000000-0000-0000-0000-000000000001'$$), false);
select check_write('marketing ne modifie pas une action', wr('u_mkt', $$update actions set status='done'$$), false);
select check_write('direction ne modifie pas une action', wr('u_dir', $$update actions set status='done'$$), false);
select check_write('com1 ne supprime pas une action', wr('u_com1', $$delete from actions$$), false);

-- 8. Veille : sélection par marketing et administrateur ----------------------------------------------------------
select check_write('marketing sélectionne un fait', wr('u_mkt', $$update news set impact='Impact pour CAT', selected=true$$), true);
select check_write('admin sélectionne un fait', wr('u_admin', $$update news set selected=false$$), true);
select check_write('commercial ne sélectionne pas', wr('u_com1', $$update news set selected=true$$), false);
select check_write('direction ne sélectionne pas', wr('u_dir', $$update news set selected=true$$), false);
select check_write('marketing ne modifie pas le titre d''un fait', wr('u_mkt', $$update news set title='autre'$$), false);
select check_write('marketing ne crée pas de fait', wr('u_mkt', $$insert into news (document_id, title) values ('60000000-0000-0000-0000-000000000001','x')$$), false);

-- 9. Le serveur (rôle de service) contourne la RLS et peut écrire dans les tables réservées -----------------------
select check_write('service_role écrit audit_log', run_as('service_role', null, $$insert into audit_log (event) values ('import')$$, true), true);
select check_write('service_role écrit jobs', run_as('service_role', null, $$insert into jobs (kind) values ('collect')$$, true), true);

-- 10. Toute table publique a la RLS active et au moins une policy (sauf vue) --------------------------------------
select check_eq('table sans policy',
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)),
  0);
select check_eq('anon sans aucun droit de table',
  (select count(*)::int from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'), 0);

rollback;
