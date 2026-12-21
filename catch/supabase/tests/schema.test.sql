-- Tests des contraintes du Backend Schema. Données fictives. Tout est annulé à la fin.
begin;

create function expect_error(stmt text, pattern text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm !~* pattern then
      raise exception 'Erreur inattendue pour [%] : % (attendu : %)', stmt, sqlerrm, pattern;
    end if;
    return;
  end;
  raise exception 'Aucune erreur pour [%] (attendu : %)', stmt, pattern;
end $$;

create function expect_true(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'Échec : %', label; end if;
end $$;

-- Jeu fictif
insert into profiles (id, clerk_user_id, email, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'user_fictif_1', 'a@example.test', 'commercial');
insert into accounts (id, crm_id, name, account_type, raw_values) values
  ('00000000-0000-0000-0000-0000000000b1', 'crm-1', 'Société Fictive A', 'Customer', '["x","Dept1","Dept2"]');
insert into companies (id, name, siren, is_target, account_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Société Fictive A', '123456789', false, '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Société Fictive B', '987654321', true, null),
  ('00000000-0000-0000-0000-0000000000c3', 'Société Fictive C', null, false, null),
  ('00000000-0000-0000-0000-0000000000c4', 'Société Fictive D', null, true, null);
insert into competitors (id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Concurrent Fictif');

-- raw_values doit être un tableau (la 2e colonne « Department » ne doit pas être perdue)
select expect_error($$insert into accounts (crm_id, name, raw_values) values ('crm-2','X','{"a":1}')$$, 'raw_values|check');
-- crm_id unique
select expect_error($$insert into accounts (crm_id, name) values ('crm-1','Doublon')$$, 'duplicate key');
-- SIREN : 9 chiffres, unique
select expect_error($$insert into companies (name, siren) values ('X','12345')$$, 'siren|check');
select expect_error($$insert into companies (name, siren) values ('X','123456789')$$, 'duplicate key');
-- Contact : compte ou entreprise requis
select expect_error($$insert into contacts (last_name) values ('Dupont')$$, 'contacts_parent_required');
-- Contact collecté : coordonnée sans source refusée
select expect_error($$insert into contacts (company_id, last_name, email) values ('00000000-0000-0000-0000-0000000000c2','Martin','m@example.test')$$, 'contacts_source_required');
insert into contacts (company_id, last_name, email, source_kind, source_url, collected_at)
  values ('00000000-0000-0000-0000-0000000000c2','Martin','m@example.test','site_entreprise','https://example.test/contact', now());
-- Un contact introuvable reste vide : pas de coordonnées, pas de source exigée
insert into contacts (company_id, last_name) values ('00000000-0000-0000-0000-0000000000c2','Sans coordonnées');

-- Sites : type et coordonnées
select expect_error($$insert into sites (company_id, site_type) values ('00000000-0000-0000-0000-0000000000c1','bureau')$$, 'site_type|check');
select expect_error($$insert into sites (company_id, site_type, latitude) values ('00000000-0000-0000-0000-0000000000c1','siege',123)$$, 'latitude|check');

-- Documents : unicité (url, hash) et LinkedIn refusé
insert into documents (id, url, doc_type, content_hash) values ('00000000-0000-0000-0000-0000000000e1','https://example.test/p','site','h1');
select expect_error($$insert into documents (url, doc_type, content_hash) values ('https://example.test/p','site','h1')$$, 'duplicate key');
select expect_error($$insert into documents (url, doc_type, content_hash) values ('https://www.linkedin.com/company/x','site','h2')$$, 'documents_no_linkedin');
select expect_error($$insert into documents (url, doc_type, content_hash) values ('https://fr.LinkedIn.com/in/x','site','h3')$$, 'documents_no_linkedin');
insert into documents (url, doc_type, content_hash) values ('https://example.test/linkedin.com','site','h4'); -- simple chemin : autorisé

-- Liens : unique par couple ; décision tracée
insert into relationships (id, company_id, competitor_id, proof) values
  ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000d1','confirmed');
select expect_error($$insert into relationships (company_id, competitor_id, proof) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000d1','weak')$$, 'duplicate key');
select expect_error($$update relationships set review = 'approved' where id = '00000000-0000-0000-0000-0000000000f1'$$, 'relationships_review_trace');
update relationships set review = 'approved', reviewed_by = '00000000-0000-0000-0000-0000000000a1', reviewed_at = now()
  where id = '00000000-0000-0000-0000-0000000000f1';
select expect_true('updated_at avancé par le trigger',
  (select updated_at >= created_at from relationships where id = '00000000-0000-0000-0000-0000000000f1'));

-- Preuves : un document OU une note, jamais les deux, jamais aucun
insert into internal_notes (id, company_id, body, author_id) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 'note interne', '00000000-0000-0000-0000-0000000000a1');
select expect_error($$insert into internal_notes (company_id, body, author_id) values ('00000000-0000-0000-0000-0000000000c1','   ','00000000-0000-0000-0000-0000000000a1')$$, 'internal_notes|check');
select expect_error($$insert into evidences (relationship_id, quote, reasoning) values ('00000000-0000-0000-0000-0000000000f1','q','r')$$, 'evidences_one_source');
select expect_error($$insert into evidences (relationship_id, document_id, internal_note_id, quote, reasoning)
  values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a2','q','r')$$, 'evidences_one_source');
insert into evidences (relationship_id, document_id, quote, reasoning) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000e1','q','r');
insert into evidences (relationship_id, internal_note_id, quote, reasoning) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a2','q','r');

-- Veille : impact requis avant sélection
select expect_error($$insert into news (document_id, title, selected) values ('00000000-0000-0000-0000-0000000000e1','t', true)$$, 'news_impact_before_selection');
insert into news (document_id, title, selected, impact) values ('00000000-0000-0000-0000-0000000000e1','t', true, 'Menace sur le compte X');

-- Actions : responsable et échéance requis
select expect_error($$insert into actions (company_id, title, due_date) values ('00000000-0000-0000-0000-0000000000c1','titre fictif', current_date)$$, 'owner_id');
select expect_error($$insert into actions (company_id, title, owner_id) values ('00000000-0000-0000-0000-0000000000c1','titre fictif','00000000-0000-0000-0000-0000000000a1')$$, 'due_date');
-- Insights : valeurs de kind
select expect_error($$insert into insights (company_id, kind, summary) values ('00000000-0000-0000-0000-0000000000c1','autre','s')$$, 'insights|check');

-- Jobs : plafonds de pages et de coût
select expect_error($$insert into jobs (kind, pages_count, max_pages) values ('collect', 11, 10)$$, 'jobs_page_cap');
select expect_error($$insert into jobs (kind, cost_eur, max_cost_eur) values ('collect', 6, 5)$$, 'jobs_cost_cap');
insert into jobs (kind, pages_count, cost_eur) values ('collect', 10, 1.5);

-- Liste d'exclusion : e-mail en minuscules
select expect_error($$insert into suppression_list (email) values ('Refus@Example.test')$$, 'suppression_list|check');
insert into suppression_list (email) values ('refus@example.test');

-- Journal : ajout seul
insert into audit_log (event) values ('test');
select expect_error($$update audit_log set event = 'x'$$, 'ajout seul');
select expect_error($$delete from audit_log$$, 'ajout seul');
select expect_error($$truncate audit_log$$, 'ajout seul');

-- RLS active sur toutes les tables publiques
select expect_true('RLS active sur toutes les tables',
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'));
-- Toutes les tables ont id et created_at
select expect_true('id et created_at partout',
  (select count(*) = 0 from information_schema.tables t
     where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
       and (not exists (select 1 from information_schema.columns c where c.table_schema='public' and c.table_name=t.table_name and c.column_name='id')
         or not exists (select 1 from information_schema.columns c where c.table_schema='public' and c.table_name=t.table_name and c.column_name='created_at'))));

-- Vue company_status : cinq cas du Backend Schema (c1 client CAT, c2 cible, c3 rien, c4 cible)
create function cls(c uuid) returns text language sql as $$ select classification from company_status where company_id = c $$;
select expect_true('client CAT + lien confirmé = client commun', cls('00000000-0000-0000-0000-0000000000c1') = 'client_commun');
-- lien écarté ignoré -> client CAT seul
update relationships set review = 'rejected', reviewed_by = '00000000-0000-0000-0000-0000000000a1', reviewed_at = now() where id = '00000000-0000-0000-0000-0000000000f1';
select expect_true('lien écarté ignoré = client CAT (vert)', cls('00000000-0000-0000-0000-0000000000c1') = 'client_cat');
select expect_true('couleur client CAT', (select map_color from company_status where company_id = '00000000-0000-0000-0000-0000000000c1') = '#7f8c5e');
select expect_true('cible sans concurrent = cible', cls('00000000-0000-0000-0000-0000000000c2') = 'cible');
insert into relationships (company_id, competitor_id, proof, review, reviewed_by, reviewed_at)
  values ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000d1','probable','approved','00000000-0000-0000-0000-0000000000a1', now());
select expect_true('non client + lien + cible = pas encore chez nous', cls('00000000-0000-0000-0000-0000000000c2') = 'pas_encore_chez_nous');
insert into relationships (company_id, competitor_id, proof) values ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000d1','weak');
select expect_true('non client + lien + non cible = hors cible (rouge)', cls('00000000-0000-0000-0000-0000000000c3') = 'client_concurrent_hors_cible');
select expect_true('couleur hors cible', (select map_color from company_status where company_id = '00000000-0000-0000-0000-0000000000c3') = '#a54c45');
select expect_true('cible sans lien (c4) = cible', cls('00000000-0000-0000-0000-0000000000c4') = 'cible');
insert into companies (id, name) values ('00000000-0000-0000-0000-0000000000c5', 'Société Fictive E');
select expect_true('sans client ni lien ni cible = non classé', cls('00000000-0000-0000-0000-0000000000c5') = 'non_classe');

rollback;
