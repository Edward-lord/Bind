-- T3 · Tables du Backend Schema. Chaque table : id uuid, created_at ; updated_at si modifiable.
-- Valeurs de texte contraintes (ASCII, reprises du schéma) : site_type, insight kind, import kind.

create table profiles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  clerk_user_id text not null unique,
  email text not null,
  full_name text,
  role app_role not null default 'commercial',
  divisions text[] not null default '{}',
  active boolean not null default true
);

create table imports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('accounts', 'contacts')),
  file_name text not null,
  headers jsonb not null default '[]',
  imported_by uuid references profiles(id),
  rows_total int not null default 0,
  rows_matched int not null default 0,
  rows_rejected int not null default 0,
  rejects jsonb not null default '[]',
  status job_status not null default 'queued'
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  crm_id text not null unique,
  name text not null,
  siren char(9) check (siren ~ '^[0-9]{9}$'),
  account_type text,
  industry text,
  owner_id uuid references profiles(id),
  -- Valeurs d'origine, en TABLEAU dans l'ordre de imports.headers (un objet perdrait la 2e colonne « Department »).
  raw_values jsonb not null default '[]' check (jsonb_typeof(raw_values) = 'array'),
  import_id uuid references imports(id)
);

create table competitors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null unique,
  website text,
  siren char(9) check (siren ~ '^[0-9]{9}$'),
  divisions text[] not null default '{}',
  sectors text[] not null default '{}'
);

create table companies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  siren char(9) unique check (siren ~ '^[0-9]{9}$'),
  aliases text[] not null default '{}',
  website text,
  sector text,
  is_target boolean not null default false,
  excluded_reason text,
  account_id uuid references accounts(id)
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  crm_id text unique,
  account_id uuid references accounts(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  first_name text,
  last_name text,
  job_title text,
  email text,
  phone text,
  source_kind text,
  source_url text,
  collected_at timestamptz,
  retention_until date,
  raw_values jsonb not null default '[]' check (jsonb_typeof(raw_values) = 'array'),
  import_id uuid references imports(id),
  constraint contacts_parent_required check (account_id is not null or company_id is not null),
  -- Une coordonnée ajoutée par la collecte doit avoir sa source et sa date (PRD : « chaque coordonnée une source »).
  constraint contacts_source_required check (
    (email is null and phone is null) or crm_id is not null or (source_kind is not null and collected_at is not null)
  )
);

create table sites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id uuid not null references companies(id) on delete cascade,
  address text,
  postcode text,
  city text,
  site_type text not null check (site_type in ('siege', 'entrepot', 'logistique')),
  latitude float8 check (latitude between -90 and 90),
  longitude float8 check (longitude between -180 and 180)
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null,
  input jsonb not null default '{}',
  competitor_id uuid references competitors(id),
  company_id uuid references companies(id),
  step text,
  status job_status not null default 'queued',
  attempts int not null default 0,
  errors jsonb not null default '[]',
  pages_count int not null default 0,
  cost_eur numeric(10, 4) not null default 0,
  -- Plafonds par collecte (TRD). Valeurs par défaut à confirmer avec l'IT et la direction.
  max_pages int not null default 100 check (max_pages > 0),
  max_cost_eur numeric(10, 2) not null default 5 check (max_cost_eur > 0),
  requested_by uuid references profiles(id),
  constraint jobs_page_cap check (pages_count <= max_pages),
  constraint jobs_cost_cap check (cost_eur <= max_cost_eur)
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  url text not null,
  doc_type text not null,
  published_at date,
  fetched_at timestamptz not null default now(),
  content text,
  content_hash text not null,
  job_id uuid references jobs(id),
  unique (url, content_hash),
  -- LinkedIn : aucune extraction (règle fixe, double sécurité en base).
  constraint documents_no_linkedin check (url !~* '^https?://([^/]*\.)?(linkedin\.com|licdn\.com)(/|$)')
);

create table relationships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references companies(id) on delete cascade,
  competitor_id uuid not null references competitors(id) on delete cascade,
  proof proof_status not null,
  review review_status not null default 'pending',
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  correction text,
  -- Un lien écarté reste en base : ce couple unique empêche une nouvelle collecte de le recréer.
  unique (company_id, competitor_id),
  constraint relationships_review_trace check (review = 'pending' or (reviewed_by is not null and reviewed_at is not null))
);

create table internal_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references companies(id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  author_id uuid not null references profiles(id),
  verified boolean not null default false
);

create table evidences (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  relationship_id uuid not null references relationships(id) on delete cascade,
  document_id uuid references documents(id),
  internal_note_id uuid references internal_notes(id),
  quote text not null,
  reasoning text not null,
  quote_verified boolean not null default false,
  -- Un document OU une note, jamais les deux.
  constraint evidences_one_source check (num_nonnulls(document_id, internal_note_id) = 1)
);

create table insights (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references companies(id) on delete cascade,
  kind text not null check (kind in ('risque', 'opportunite')),
  summary text not null,
  signals jsonb not null default '[]',
  is_hypothesis boolean not null default true,
  document_id uuid references documents(id)
);

create table actions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references companies(id) on delete cascade,
  insight_id uuid references insights(id) on delete set null,
  title text not null,
  owner_id uuid not null references profiles(id),
  due_date date not null,
  status text not null default 'todo',
  follow_up text
);

create table news (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  document_id uuid not null references documents(id),
  title text not null,
  impact text,
  divisions text[] not null default '{}',
  company_id uuid references companies(id),
  competitor_id uuid references competitors(id),
  selected boolean not null default false,
  constraint news_impact_before_selection check (not selected or length(btrim(coalesce(impact, ''))) > 0)
);

create table field_sources (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  entity_type text not null,
  entity_id uuid not null,
  field_name text not null,
  value text,
  document_id uuid references documents(id),
  validated_by uuid references profiles(id),
  validated_at timestamptz
);

create table exports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null,
  file_path text not null,
  filters jsonb not null default '{}',
  requested_by uuid references profiles(id),
  expires_at timestamptz not null
);

create table suppression_list (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique check (email = lower(email)),
  full_name text,
  company_name text,
  reason text
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references profiles(id),
  event text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'
);

-- Journal en ajout seul : ni modification ni suppression, même avec la clé de service.
create function audit_log_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log est en ajout seul';
end $$;
create trigger audit_log_no_update before update or delete on audit_log
  for each row execute function audit_log_append_only();
create trigger audit_log_no_truncate before truncate on audit_log
  for each statement execute function audit_log_append_only();

-- updated_at automatique sur les tables modifiables.
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','competitors','companies','contacts','jobs','relationships',
                           'internal_notes','insights','actions','news']
  loop
    execute format('create trigger %I before update on %I for each row execute function set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Index de jointure utiles.
create index on contacts (account_id);
create index on contacts (company_id);
create index on companies (account_id);
create index on sites (company_id);
create index on relationships (competitor_id);
create index on evidences (relationship_id);
create index on insights (company_id);
create index on actions (owner_id, due_date);
create index on news (document_id);
create index on field_sources (entity_type, entity_id);
create index on jobs (status);

-- RLS active partout dès maintenant. Sans policy, seul le serveur (clé de service) accède aux données ;
-- les policies par rôle arrivent en T5.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t.tablename);
  end loop;
end $$;
