-- P3-8 : jugements d'échantillon (trace obligatoire, indépendance du juge). Données fictives. Tout est annulé.
begin;
create function expect_true(label text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'Échec : %', label; end if; end $$;
insert into profiles (id, clerk_user_id, email, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'u_a', 'a@example.test', 'commercial'),
  ('00000000-0000-0000-0000-0000000000a2', 'u_b', 'b@example.test', 'commercial');
insert into competitors (id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Concurrent fictif P');
insert into companies (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Société fictive P');
insert into relationships (id, company_id, competitor_id, proof, review, reviewed_by, reviewed_at)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 'confirmed', 'approved', '00000000-0000-0000-0000-0000000000a1', now());
insert into precision_samples (id, created_by, seed, size) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 42, 1);
insert into precision_judgments (sample_id, relationship_id) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1');
do $do$ begin
  begin update precision_judgments set verdict = 'correct'; raise exception 'Échec : jugement sans auteur accepté';
  exception when check_violation then null; end;
  begin update precision_judgments set verdict = 'correct', judged_by = '00000000-0000-0000-0000-0000000000a1', judged_at = now(); raise exception 'Échec : auto-jugement accepté';
  exception when check_violation then null; end;
  begin update precision_judgments set verdict = 'peut-être', judged_by = '00000000-0000-0000-0000-0000000000a2', judged_at = now(); raise exception 'Échec : verdict inconnu accepté';
  exception when check_violation then null; end;
end $do$;
update precision_judgments set verdict = 'correct', judged_by = '00000000-0000-0000-0000-0000000000a2', judged_at = now();
select expect_true('jugement indépendant enregistré', (select verdict = 'correct' from precision_judgments));
rollback;
