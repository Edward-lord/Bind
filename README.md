# Dépôt Bind

- **`catch/`** — **Customers CATch**, l'application web du Groupe CAT : données CRM et informations publiques
  transformées en actions commerciales prouvées (Next.js, Supabase, Clerk, Vercel). Documentation : [`catch/README.md`](catch/README.md).
- **`docs/`** — documents de référence (PRD, TRD, parcours, UX/UI, schéma, plan de réalisation). À lire avant toute tâche.
- **`CLAUDE.md`** — règles fixes du dépôt (données fictives, aucun secret, pas d'extraction LinkedIn/Instagram/Facebook, RLS, preuve calculée par le serveur).

L'ancien agent Python de prospection (`cat_prospecting/`) et sa veille hebdomadaire GitHub ont été retirés : ils
ne servaient pas CATch et dupliquaient la collecte, qui sera refaite côté serveur avec contrôle des citations (phase 3).
Ils restent consultables dans l'historique Git.

Intégration continue : `.github/workflows/` (`guard.yml` refuse les `.csv` et les secrets évidents, `catch-ci.yml` lance
typecheck, lint, tests, build et tests SQL).
