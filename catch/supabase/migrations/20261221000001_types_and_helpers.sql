-- T3 · Types énumérés et fonctions communes (Backend Schema, « Valeurs autorisées »).
create type app_role as enum ('admin', 'marketing', 'commercial', 'direction');
create type proof_status as enum ('confirmed', 'probable', 'weak');
create type review_status as enum ('pending', 'approved', 'rejected');
create type job_status as enum ('queued', 'running', 'partial', 'done', 'failed');

create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
