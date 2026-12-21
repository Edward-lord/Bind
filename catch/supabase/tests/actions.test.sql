-- P4-3 : contraintes des actions. Données fictives. Tout est annulé.
begin;
insert into profiles (id, clerk_user_id, email, role) values ('00000000-0000-0000-0000-0000000000a1', 'user_fictif_act', 'act@example.test', 'commercial');
insert into companies (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Société fictive actions');
insert into actions (company_id, title, owner_id, due_date) values ('00000000-0000-0000-0000-0000000000c1', 'Appeler les achats', '00000000-0000-0000-0000-0000000000a1', '2027-01-15');
do $do$ begin
  begin insert into actions (company_id, title, owner_id, due_date, status) values ('00000000-0000-0000-0000-0000000000c1', 'Relancer', '00000000-0000-0000-0000-0000000000a1', '2027-01-15', 'fini'); raise exception 'Échec : statut inconnu accepté';
  exception when check_violation then null; end;
  begin insert into actions (company_id, title, owner_id, due_date) values ('00000000-0000-0000-0000-0000000000c1', '  ', '00000000-0000-0000-0000-0000000000a1', '2027-01-15'); raise exception 'Échec : titre vide accepté';
  exception when check_violation then null; end;
  begin insert into actions (company_id, title, owner_id, due_date) values ('00000000-0000-0000-0000-0000000000c1', 'Sans échéance', '00000000-0000-0000-0000-0000000000a1', null); raise exception 'Échec : échéance absente acceptée';
  exception when not_null_violation then null; end;
  begin insert into actions (company_id, title, owner_id, due_date) values ('00000000-0000-0000-0000-0000000000c1', 'Sans responsable', null, '2027-01-15'); raise exception 'Échec : responsable absent accepté';
  exception when not_null_violation then null; end;
end $do$;
rollback;
