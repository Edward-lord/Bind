-- P3-8 : mesure du critère « 90 % des liens confirmés sont justes ».
-- Un échantillon tiré au hasard (graine enregistrée) de liens « confirmed » est jugé par une personne qui n'a pas elle-même
-- validé le lien. Le taux est calculé par l'application à partir de ces jugements.
create table precision_samples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid not null references profiles(id),
  seed int not null,
  size int not null check (size between 1 and 500)
);

create table precision_judgments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sample_id uuid not null references precision_samples(id) on delete cascade,
  relationship_id uuid not null references relationships(id) on delete cascade,
  verdict text check (verdict in ('correct', 'incorrect', 'unclear')),
  note text check (note is null or length(note) <= 1000),
  judged_by uuid references profiles(id),
  judged_at timestamptz,
  unique (sample_id, relationship_id),
  -- Un jugement porte toujours son auteur et sa date.
  constraint precision_trace check ((verdict is null) = (judged_by is null) and (verdict is null) = (judged_at is null))
);

-- Indépendance : on ne juge pas un lien qu'on a soi-même validé ou écarté.
create function precision_independent() returns trigger language plpgsql as $$
begin
  if new.judged_by is not null and exists (select 1 from relationships r where r.id = new.relationship_id and r.reviewed_by = new.judged_by) then
    raise exception 'Un lien ne peut pas être jugé par la personne qui l''a validé.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger precision_independent before insert or update on precision_judgments for each row execute function precision_independent();

alter table precision_samples enable row level security;
alter table precision_judgments enable row level security;
grant select on precision_samples, precision_judgments to authenticated;
create policy precision_samples_read on precision_samples for select to authenticated using (current_app_role() in ('admin', 'direction'));
create policy precision_judgments_read on precision_judgments for select to authenticated using (current_app_role() in ('admin', 'direction'));
