# supabase/

- `migrations/` : schéma **Customers CATch** (Backend Schema), versionné. À appliquer sur un **nouveau** projet Supabase (région Paris) : `supabase db push`.
- `tests/` : tests SQL. Lancer : `bash tests/run.sh` (Postgres 16 local, aucun compte requis).
- `schema.sql` (dans ce dossier) : **ancien schéma** de l'application actuelle (`cat_accounts`, `mentions`, `targets`…), conservé jusqu'au portage de la phase 2. Ne pas l'appliquer sur le même projet : les noms `competitors` et `documents` entrent en conflit.

## Droits par rôle (T5)
Matrice du Backend Schema appliquée dans `migrations/…_rls_policies.sql` et testée par `tests/rls.test.sql` (4 rôles, utilisateur inconnu, inactif, anonyme).
- Le rôle vient de `profiles` via `auth.jwt()->>'sub'` (Clerk). Inactif ou inconnu : aucune ligne.
- Écritures client réservées à la matrice ; `jobs`, `documents`, `evidences`, `field_sources`, `audit_log`, la création de `relationships` et les `exports` : **serveur seul** (clé de service).
- Validation d'un lien : droits de colonne (`review`, `reviewed_by`, `reviewed_at`, `correction`) et signature obligatoire par l'utilisateur courant.
- Les routes serveur doivent elles-mêmes vérifier le rôle avant d'utiliser la clé de service (ex. lancement d'une collecte : marketing et admin).
