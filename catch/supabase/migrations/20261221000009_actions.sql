-- P4-3 : une action a un titre, un responsable, une échéance et un statut connu.
alter table actions
  add constraint actions_status_known check (status in ('todo', 'doing', 'done', 'cancelled')),
  add constraint actions_title_not_blank check (length(btrim(title)) >= 3);
