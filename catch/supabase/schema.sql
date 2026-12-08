-- CATch — schéma Supabase (Postgres). À exécuter dans Supabase → SQL Editor.
-- RLS est activé sur toutes les tables, sans aucune politique : seul le serveur (clé service role) y accède.

create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  password_hash text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,          -- SHA-256 du jeton ; le jeton lui-même n'est jamais stocké
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,                      -- cat_profile, cat_clients, worker_token_hash…
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_norm text not null unique,
  website text,
  sectors text[] not null default '{}',
  activities text[] not null default '{}',
  known_clients text[] not null default '{}',
  insights jsonb,
  insights_hash text,
  last_collected_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references competitors(id) on delete cascade,
  source text not null,                      -- site, actualites, presse, boamp, ted, emploi, linkedin, salon, recherche
  url text not null,
  title text,
  text text,
  published_at timestamptz,
  hash text not null,
  analyzed_hash text,
  created_at timestamptz not null default now(),
  unique (competitor_id, url)
);
create index if not exists documents_pending_idx on documents (competitor_id) where analyzed_hash is null;

create table if not exists mentions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  competitor_id uuid not null references competitors(id) on delete cascade,
  company text not null,
  company_norm text not null,
  relation text not null check (relation in ('client','partenaire','signal_prospect','autre')),
  strength text not null check (strength in ('explicite','implicite')),
  quote text not null,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists mentions_company_idx on mentions (company_norm);
create index if not exists mentions_competitor_idx on mentions (competitor_id);

create table if not exists cat_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_norm text not null,
  account_type text,
  prospect_status text,
  cat_status text not null check (cat_status in ('client','prospect_en_cours','perdu','a_qualifier')),
  sector text,
  sub_sector text,
  city text,
  owner text,
  won_amount numeric,
  won_date date,
  closed boolean not null default false,
  imported_at timestamptz not null default now()
);
create index if not exists cat_accounts_norm_idx on cat_accounts (name_norm);

create table if not exists cat_contacts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references cat_accounts(id) on delete cascade,
  account_name text not null,
  name text not null,
  title text,
  department text,
  email text,
  mobile text
);
create index if not exists cat_contacts_account_idx on cat_contacts (account_id);

create table if not exists targets (
  id uuid primary key default gen_random_uuid(),
  company text not null,
  company_norm text not null unique,
  norms text[] not null default '{}',
  competitors text[] not null default '{}',
  status text not null default 'signal_faible' check (status in ('client_confirme','client_probable','signal_faible')),
  kind text not null default 'opportunite' check (kind in ('risque','opportunite')),
  overlap text check (overlap in ('exact','approx')),       -- qualité du rapprochement CRM
  cat_status text,
  cat_account text,
  cat_owner text,
  segment text,
  segment_type text,
  sector text,
  sub_sector text,
  business_line text,
  priority text not null default 'basse' check (priority in ('haute','moyenne','basse')),
  score int not null default 0,
  confidence int not null default 0,
  summary text,
  angle text,
  reasoning text,
  signals jsonb not null default '[]',
  actions jsonb not null default '[]',
  services jsonb not null default '[]',
  roles jsonb not null default '[]',
  caps jsonb not null default '[]',
  registry jsonb,                             -- siren, siege, lat, lon, departement, dirigeants, naf, effectif…
  evidence_count int not null default 0,
  verified_count int not null default 0,
  pipeline_status text not null default 'a_qualifier' check (pipeline_status in ('a_qualifier','a_contacter','contacte','rdv','rejete')),
  eval_hash text,
  assessed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists targets_kind_idx on targets (kind, priority);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('entreprise','concurrent','general')),
  subject text,
  subject_norm text,
  content text not null,
  user_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists notes_subject_idx on notes (subject_norm);

create table if not exists ai_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('extraire_mentions','evaluer_entreprise','synthese_concurrent','plan_prospection','chat')),
  subject text,                                -- entreprise / concurrent concerné, pour l'affichage
  input jsonb not null,
  status text not null default 'en_attente' check (status in ('en_attente','en_cours','terminee','erreur')),
  result jsonb,
  error text,
  attempts int not null default 0,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists ai_jobs_queue_idx on ai_jobs (status, created_at);

create table if not exists worker_status (
  id text primary key default 'main',
  last_seen timestamptz,
  info jsonb
);

create table if not exists signals (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references competitors(id) on delete cascade,
  competitor_name text not null,
  kind text not null,
  title text not null,
  url text not null,
  source text,
  published_at timestamptz,
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  unique (competitor_id, url)
);
create index if not exists signals_date_idx on signals (published_at desc);

-- RLS activé partout, aucune politique : l'accès anonyme ou authentifié via l'API publique est refusé.
alter table users enable row level security;
alter table password_resets enable row level security;
alter table settings enable row level security;
alter table competitors enable row level security;
alter table documents enable row level security;
alter table mentions enable row level security;
alter table cat_accounts enable row level security;
alter table cat_contacts enable row level security;
alter table targets enable row level security;
alter table notes enable row level security;
alter table ai_jobs enable row level security;
alter table worker_status enable row level security;
alter table signals enable row level security;
