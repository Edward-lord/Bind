# Composants — CATch v1.0.0

Toutes les classes sont définies dans `app/globals.css`. Les composants React correspondants sont dans `components/`.

| Composant | Classes / fichier | Usage |
|---|---|---|
| Navigation latérale | `.sidebar`, `.nav`, `.nav-section`, `[aria-current=page]` — `Sidebar.tsx` | 264 px, fond bleu canard ; élément actif : bordure gauche orange. |
| En-tête de page | `.page-head` | Titre `h1` + phrase d'explication grise (max 720 px). |
| Carte | `.card`, `.card-head`, `.card.flush` | Conteneur blanc, bordure `--line`, rayon 4 px. |
| Indicateurs | `.kpis`, `.kpi .n`, `.kpi .l` | Chiffre 22 px 800 + libellé 12 px. |
| Boutons | `.btn`, `.btn.primary`, `.btn.ghost`, `.btn.danger`, `.btn.small` | Un seul bouton primaire par zone. |
| Champs | `.field`, `.input`, `select.input`, `textarea.input` | Libellé toujours visible au-dessus du champ. |
| Badges | `.badge.green/.ocher/.red/.grey/.blue/.turq/.new` — `Badges.tsx` | Niveau de preuve, priorité, statut CRM, pipeline, état de tâche. |
| Tableaux | `.table-wrap`, `.table`, `tr.clickable`, `.num` | En-têtes collants, tri au clic, chiffres alignés à droite. |
| Onglets | `.tabs` | Bordure basse ; onglet actif souligné. |
| Tiroir de détail | `.drawer`, `.drawer-backdrop` — `TargetDrawer.tsx` | 760 px, au-dessus de la carte (z 70/71), fermeture Échap. |
| Alertes | `.alert.ok/.warn/.error`, `.small` | Messages d'état en français, jamais de code d'erreur brut. |
| Pastille poste Claude | `WorkerPill.tsx` | Vert : connecté ; rouge : déconnecté (renvoie au mode manuel). |
| Palette de commandes | `CommandPalette.tsx` | Ctrl+K / ⌘K, z-index 80. |
| Assistant | `Assistant.tsx` | Bulle en bas à droite, onglets Discussion / Notes. |
| Carte de France | `FranceMap.tsx` | Leaflet chargé côté client ; points bleus (opportunités) et rouges (clients communs). |

## Règles de rédaction
- Français par défaut, anglais via Paramètres → Langue (`lib/i18n-en.ts`).
- Verbes d'action sur les boutons (« Collecter », « Recalculer », « Copier le prompt »).
- Toujours rappeler qu'une déduction est une hypothèse étayée par des preuves.
