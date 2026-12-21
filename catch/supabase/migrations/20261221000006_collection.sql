-- P3-5 : file de collecte avec reprise.
--  * evidences garde la force et la polarité déclarées par le modèle (le statut, lui, reste calculé par le serveur) ;
--  * une même citation d'un même document n'est enregistrée qu'une fois par lien (reprise sans doublon) ;
--  * jobs garde l'état d'avancement (étape, pages traitées) pour reprendre sans refaire ce qui est fini ;
--  * claim_job prend une tâche de façon atomique : deux exécutions simultanées ne peuvent pas la traiter ensemble.

alter table evidences
  add column strength text not null default 'indirect' check (strength in ('explicit', 'indirect')),
  add column polarity text not null default 'supports' check (polarity in ('supports', 'contradicts'));

create unique index evidences_once_per_quote on evidences (relationship_id, document_id, md5(quote)) where document_id is not null;

alter table jobs
  add column state jsonb not null default '{}' check (jsonb_typeof(state) = 'object'),
  add column heartbeat_at timestamptz;

create function claim_job(p_id uuid, p_stale interval default interval '5 minutes') returns setof jobs
language sql security invoker as $$
  update jobs
     set status = 'running', attempts = attempts + 1, heartbeat_at = now(), updated_at = now()
   where id = p_id
     and (status in ('queued', 'partial', 'failed')
          or (status = 'running' and coalesce(heartbeat_at, updated_at) < now() - p_stale))
  returning *;
$$;
revoke all on function claim_job(uuid, interval) from public, anon, authenticated;
grant execute on function claim_job(uuid, interval) to service_role;
