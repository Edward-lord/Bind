-- Réimport du CRM (P2-6) : les instructions émises par l'application (upsert sur crm_id) ne créent aucun doublon,
-- gardent les identifiants internes et ne touchent ni aux validations ni aux notes. Données fictives. Tout est annulé.
begin;

create function expect_true(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'Échec : %', label; end if;
end $$;

insert into profiles (id, clerk_user_id, email, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'user_fictif_r', 'r@example.test', 'admin');
insert into competitors (id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Concurrent fictif R');

-- Premier import : 3 comptes, 3 contacts
insert into imports (id, kind, file_name, status) values ('00000000-0000-0000-0000-0000000000e1', 'accounts', 'comptes.csv', 'done');
insert into accounts (crm_id, name, siren, account_type, industry, raw_values, import_id) values
  ('R-1', 'Alpha Fictive', '000000018', 'Customer', 'Transport', '["R-1","Alpha Fictive"]', '00000000-0000-0000-0000-0000000000e1'),
  ('R-2', 'Beta Fictive', null, 'Prospect', null, '["R-2","Beta Fictive"]', '00000000-0000-0000-0000-0000000000e1'),
  ('R-3', 'Gamma Fictive', null, 'Customer', null, '["R-3","Gamma Fictive"]', '00000000-0000-0000-0000-0000000000e1');
insert into contacts (crm_id, account_id, first_name, last_name, email, raw_values, import_id)
  select 'K-' || n, (select id from accounts where crm_id = 'R-' || n), 'Prénom' || n, 'Nom' || n, 'k' || n || '@example.test', '["x"]', '00000000-0000-0000-0000-0000000000e1' from generate_series(1,3) n;

-- Travail humain fait entre deux imports : entreprise liée au compte R-1, lien validé
select id as acc1 from accounts where crm_id = 'R-1' \gset
insert into companies (id, name, account_id) values ('00000000-0000-0000-0000-0000000000c9', 'Alpha Fictive', :'acc1');
insert into relationships (id, company_id, competitor_id, proof, review, reviewed_by, reviewed_at)
  values ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000d1', 'confirmed', 'approved', '00000000-0000-0000-0000-0000000000a1', now());

create temp table before_ids as select crm_id, id from accounts;
create temp table before_cids as select crm_id, id from contacts;

-- Réimport du même fichier + une modification + un nouveau compte (instructions identiques à celles de l'application)
insert into imports (id, kind, file_name, status) values ('00000000-0000-0000-0000-0000000000e2', 'accounts', 'comptes-v2.csv', 'done');
insert into accounts (crm_id, name, siren, account_type, industry, raw_values, import_id) values
  ('R-1', 'Alpha Fictive Renommée', '000000018', 'Customer', 'Transport', '["R-1","Alpha Fictive Renommée"]', '00000000-0000-0000-0000-0000000000e2'),
  ('R-2', 'Beta Fictive', null, 'Prospect', null, '["R-2","Beta Fictive"]', '00000000-0000-0000-0000-0000000000e2'),
  ('R-3', 'Gamma Fictive', null, 'Customer', null, '["R-3","Gamma Fictive"]', '00000000-0000-0000-0000-0000000000e2'),
  ('R-4', 'Delta Fictive', null, 'Prospect', null, '["R-4","Delta Fictive"]', '00000000-0000-0000-0000-0000000000e2')
on conflict (crm_id) do update set
  name = excluded.name, siren = excluded.siren, account_type = excluded.account_type, industry = excluded.industry,
  raw_values = excluded.raw_values, import_id = excluded.import_id;

insert into contacts (crm_id, account_id, first_name, last_name, email, raw_values, import_id)
  select 'K-' || n, (select id from accounts where crm_id = 'R-' || n), 'Prénom' || n, case when n = 2 then 'NomModifié' else 'Nom' || n end, 'k' || n || '@example.test', '["x"]', '00000000-0000-0000-0000-0000000000e2' from generate_series(1,3) n
on conflict (crm_id) do update set
  account_id = excluded.account_id, first_name = excluded.first_name, last_name = excluded.last_name, email = excluded.email,
  raw_values = excluded.raw_values, import_id = excluded.import_id;

select expect_true('4 comptes, aucun doublon', (select count(*) from accounts) = 4);
select expect_true('3 contacts, aucun doublon', (select count(*) from contacts) = 3);
select expect_true('identifiants internes des comptes inchangés',
  (select count(*) from accounts a join before_ids b using (crm_id) where a.id = b.id) = 3);
select expect_true('identifiants internes des contacts inchangés',
  (select count(*) from contacts c join before_cids b using (crm_id) where c.id = b.id) = 3);
select expect_true('modification appliquée', (select name from accounts where crm_id = 'R-1') = 'Alpha Fictive Renommée');
select expect_true('contact mis à jour', (select last_name from contacts where crm_id = 'K-2') = 'NomModifié');
select expect_true('valeurs d''origine remplacées en tableau', (select raw_values from accounts where crm_id = 'R-1') = '["R-1","Alpha Fictive Renommée"]'::jsonb);
select expect_true('rattachement entreprise → compte conservé',
  (select account_id from companies where id = '00000000-0000-0000-0000-0000000000c9') = (select id from accounts where crm_id = 'R-1'));
select expect_true('validation du lien conservée',
  (select review from relationships where id = '00000000-0000-0000-0000-0000000000f9') = 'approved');
select expect_true('contacts toujours rattachés à leur compte',
  (select count(*) from contacts c join accounts a on a.id = c.account_id where c.crm_id = 'K-' || right(a.crm_id, 1)) = 3);

-- Un compte absent du nouvel export n'est jamais supprimé
select expect_true('compte absent du fichier conservé', exists (select 1 from accounts where crm_id = 'R-3'));

-- Garde-fou : sans clé de conflit, un doublon est refusé par la base
do $do$
begin
  begin
    insert into accounts (crm_id, name) values ('R-1', 'Doublon');
    raise exception 'Aucune erreur : le doublon aurait dû être refusé';
  exception when unique_violation then null;
  end;
  begin
    insert into contacts (crm_id, account_id, first_name) values ('K-1', (select id from accounts where crm_id = 'R-1'), 'Doublon');
    raise exception 'Aucune erreur : le doublon aurait dû être refusé';
  exception when unique_violation then null;
  end;
end $do$;

rollback;
