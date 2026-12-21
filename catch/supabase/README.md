# supabase/

- `migrations/` : schéma **Customers CATch** (Backend Schema), versionné. À appliquer sur un **nouveau** projet Supabase (région Paris) : `supabase db push`.
- `tests/` : tests SQL. Lancer : `bash tests/run.sh` (Postgres 16 local, aucun compte requis).
- `schema.sql` (dans ce dossier) : **ancien schéma** de l'application actuelle (`cat_accounts`, `mentions`, `targets`…), conservé jusqu'au portage de la phase 2. Ne pas l'appliquer sur le même projet : les noms `competitors` et `documents` entrent en conflit.
