-- P3-5 : prise atomique des tâches et absence de doublon des indices à la reprise. Données fictives. Tout est annulé.
begin;
create function expect_true(label text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'Échec : %', label; end if; end $$;

insert into competitors (id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Concurrent fictif C');
insert into companies (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Société fictive C');
insert into jobs (id, kind, competitor_id) values ('00000000-0000-0000-0000-0000000000b1', 'competitor', '00000000-0000-0000-0000-0000000000d1');

-- Première prise : réussie ; seconde prise immédiate : refusée (déjà en cours)
select expect_true('première prise', (select count(*) from claim_job('00000000-0000-0000-0000-0000000000b1')) = 1);
select expect_true('statut running, 1 tentative', (select status = 'running' and attempts = 1 from jobs where id = '00000000-0000-0000-0000-0000000000b1'));
select expect_true('seconde prise refusée', (select count(*) from claim_job('00000000-0000-0000-0000-0000000000b1')) = 0);
-- Tâche abandonnée (plantage) : reprise possible après le délai
update jobs set heartbeat_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000000b1';
select expect_true('reprise après abandon', (select count(*) from claim_job('00000000-0000-0000-0000-0000000000b1')) = 1);
-- Tâche terminée : jamais reprise
update jobs set status = 'done' where id = '00000000-0000-0000-0000-0000000000b1';
select expect_true('tâche terminée non reprise', (select count(*) from claim_job('00000000-0000-0000-0000-0000000000b1')) = 0);
-- Tâche partielle : reprise possible
update jobs set status = 'partial' where id = '00000000-0000-0000-0000-0000000000b1';
select expect_true('tâche partielle reprise', (select count(*) from claim_job('00000000-0000-0000-0000-0000000000b1')) = 1);

-- Indices : la même citation du même document n'entre qu'une fois par lien
insert into documents (id, url, doc_type, content, content_hash) values ('00000000-0000-0000-0000-0000000000a9', 'https://exemple.test/p', 'presse', 'x', 'h1');
insert into relationships (id, company_id, competitor_id, proof) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 'weak');
insert into evidences (relationship_id, document_id, quote, reasoning, quote_verified, strength, polarity)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a9', 'citation fictive', 'r', true, 'explicit', 'supports');
do $do$ begin
  begin
    insert into evidences (relationship_id, document_id, quote, reasoning, quote_verified)
      values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a9', 'citation fictive', 'autre', true);
    raise exception 'Échec : doublon d''indice accepté';
  exception when unique_violation then null; end;
  begin
    insert into evidences (relationship_id, document_id, quote, reasoning, strength)
      values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a9', 'autre citation', 'r', 'certain');
    raise exception 'Échec : force invalide acceptée';
  exception when check_violation then null; end;
end $do$;
select expect_true('valeurs par défaut', (select strength = 'explicit' and polarity = 'supports' from evidences limit 1));

-- Décision humaine : l'upsert de la collecte (proof seulement) ne remet jamais review à zéro ; la trace auteur/date est obligatoire
insert into profiles (id, clerk_user_id, email, role) values ('00000000-0000-0000-0000-0000000000a1', 'user_fictif_c', 'c@example.test', 'commercial');
do $do$ begin
  begin
    update relationships set review = 'rejected' where id = '00000000-0000-0000-0000-0000000000f1';
    raise exception 'Échec : décision sans auteur ni date acceptée';
  exception when check_violation then null; end;
end $do$;
update relationships set review = 'rejected', reviewed_by = '00000000-0000-0000-0000-0000000000a1', reviewed_at = now(), correction = 'Contrat résilié.' where id = '00000000-0000-0000-0000-0000000000f1';
insert into relationships (company_id, competitor_id, proof) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 'confirmed')
  on conflict (company_id, competitor_id) do update set proof = excluded.proof, updated_at = now();
select expect_true('lien écarté reste écarté après recollecte', (select review = 'rejected' and reviewed_by is not null and correction = 'Contrat résilié.' and proof = 'confirmed' from relationships where id = '00000000-0000-0000-0000-0000000000f1'));

-- Notes internes (P4-2) : une note n'appuie un lien qu'une fois
insert into internal_notes (id, company_id, body, author_id, verified) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', 'Contrat vu en rendez-vous.', '00000000-0000-0000-0000-0000000000a1', true);
insert into evidences (relationship_id, internal_note_id, quote, reasoning, quote_verified) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'Contrat vu en rendez-vous.', 'Note interne', true);
do $do$ begin
  begin
    insert into evidences (relationship_id, internal_note_id, quote, reasoning, quote_verified) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'Contrat vu en rendez-vous.', 'Note interne', true);
    raise exception 'Échec : note utilisée deux fois pour le même lien';
  exception when unique_violation then null; end;
end $do$;
rollback;
