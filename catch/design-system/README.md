# Design system CATch — v1.0.0

Système visuel de CATch, aligné sur la charte Groupe CAT. Style éditorial sobre : fonds clairs, bandeaux bleu canard,
accents orange et turquoise, aucune ombre forte, coins quasi droits. Accessibilité visée : WCAG 2.1 AA.

| Fichier | Contenu |
|---|---|
| `tokens.css` | Variables CSS (copie du bloc `:root` de `app/globals.css`, qui reste la source de vérité). |
| `tokens.json` | Mêmes jetons au format JSON, plus z-index et typographie. |
| `components.md` | Composants, classes, règles d'usage. |
| `preview.html` | Aperçu visuel de tous les composants (ouvrir dans un navigateur depuis le dépôt). |

## Principes

1. **Couleurs de la charte uniquement** : bleu `#19558c` (actions, liens), bleu canard `#003d4b` (navigation, bandeaux),
   orange `#df680f` (élément actif, accent), turquoise `#0e8d9a` (titres de blocs), ocre / rouge / vert pour les états,
   taupe `#a59683` en neutre chaud.
2. **Le sens ne repose jamais sur la couleur seule** : chaque badge porte un libellé, une bordure gauche colorée
   et un fond teinté (contraste du texte ≥ 4,5:1 grâce aux variantes `*-text`).
3. **Hiérarchie typographique** : Raleway 800 pour les titres de page, 700 pour les titres de carte, 500 pour le texte ;
   chiffres tabulaires (`.mono`) dans les tableaux et indicateurs.
4. **Hypothèses, pas certitudes** : les niveaux de preuve (Client confirmé, Client probable, Signal faible) ont toujours
   un badge dédié ; une preuve non vérifiée est signalée en clair.
5. **Superpositions** : carte isolée à `z-index: 0`, bulle assistant 59/60, tiroir de détail 70/71, palette Ctrl+K 80.
6. **Mouvement réduit** respecté (`prefers-reduced-motion`), focus visible (contour bleu 2 px) partout.
7. **Exports PowerPoint** : mêmes couleurs, police 11 pt minimum, aucun débordement (textes coupés proprement par `fit()`).

## Versions

- **1.0.0** (décembre 2026) — première version : jetons, navigation, cartes, KPI, boutons, champs, badges, tableaux,
  onglets, tiroir, alertes, pastille du poste Claude, palette de commandes, assistant.

Toute évolution des jetons se fait dans `app/globals.css`, puis est recopiée ici avec une nouvelle version (SemVer :
majeure si un jeton est supprimé ou renommé, mineure si un composant est ajouté, correctif sinon).
