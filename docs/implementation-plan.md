<!-- Extrait automatique du PDF source (21 déc. 2026). Les tableaux et schémas peuvent être imparfaits : le PDF fait foi. -->

Implementation Plan — Customers CATch
 21 déc. 2026 · Edward

Feuille de route
Le projet avance en cinq phases, avec un pilote après la quatrième.

feuille de route · 5 phases et un pilote

Les durées restent à chiffrer : ni date cible ni temps disponible ne sont fixés.

Prérequis
Le développement peut démarrer sur données fictives pendant que les accords sont
demandés.

 Prérequis                                          Auprès de                 Bloque

 Code de l’application existante, s’il existe       Auteur du projet          Phase 1

 Comptes GitHub, Vercel Pro, Supabase, Clerk,       IT                        Phase 1
 Sentry au nom du groupe

                                                                                        1/4
 Prérequis                                          Auprès de              Bloque

 Exemples d’exports CRM anonymisés                  Administrateur CRM     Phase 2

 Liste des concurrents par division                 Direction              Phase 2
                                                    commerciale

 Clés Firecrawl et API Claude, budget plafond       IT et direction        Phase 3

 Choix du fournisseur de contacts B2B               Achats et RGPD         Phase 4

 Logo vectoriel et gabarits PowerPoint              Communication          Phase 4

 Accord sur l’hébergement et l’envoi de données     IT et référent RGPD    Tout import
 à une IA                                                                  réel

 Domaine d’envoi Resend                             IT                     Phase 5

Tâches par phase
Une phase ne commence que lorsque le critère de la précédente est atteint. Les repères F
renvoient au PRD.

Phase 1 : socle
    Auditer le code existant et décider : migrer ou réécrire
    Créer le dépôt privé, Next.js, les environnements et Sentry
    Brancher Clerk et Supabase, avec invitation et double facteur
    Appliquer les migrations du Backend Schema et les règles RLS
    Déclarer les couleurs et polices de la charte, poser la navigation

Terminé quand les tests montrent que chaque rôle ne voit que ce qu’il doit voir.

Phase 2 : CRM et concurrents (F1, F2)
    Importer Accounts et Contacts, avec bilan des rejets
    Écarter mots de passe, dates de naissance et accès portail
    Gérer les concurrents par division et secteur

Terminé quand un réimport ne crée aucun doublon.

Phase 3 : collecte et preuves (F3 à F5)
    Créer la file de travaux avec reprise et plafonds
    Collecter avec Firecrawl, LinkedIn refusé dans le code

                                                                                         2/4
   Extraire les liens avec Claude et vérifier chaque citation
   Calculer le statut de preuve
   Construire les écrans de recherche et de validation

Terminé quand au moins 90 % des liens « confirmés » d’un échantillon sont jugés exacts.

Phase 4 : contacts, fiches et exports (F6 à F10)
   Ajouter la recherche par client et la recherche des contacts
   Construire la fiche entreprise, les notes et les actions
   Construire la carte et le tableau de bord
   Exporter les deux fichiers Excel aux colonnes des modèles

Terminé quand un commercial trouve une preuve, crée une action et exporte, sans aide.

Pilote
   Restaurer une sauvegarde à titre d’essai
   Ouvrir l’accès à 3 ou 4 commerciaux, sur le pôle Moto (à valider)
   Recueillir les retours et corriger

Terminé quand au moins 3 commerciaux sur 4 se connectent chaque semaine.

Phase 5 : veille (F11 à F13)
   Construire le fil de veille
   Générer la présentation au modèle CAT
   Planifier la collecte mensuelle et les alertes e-mail

Terminé quand une édition de veille se produit en deux fois moins de temps qu’à la main.

Travailler avec Claude Code
Chaque tâche ci-dessus devient une demande de fusion courte, relue avant d’entrer dans
main .

 1. Placer dans le dépôt le PRD, le TRD, l’App Flow, le brief UX/UI et le schéma, en
    Markdown.
 2. Écrire un fichier CLAUDE.md avec les règles fixes : données fictives, aucun secret
    dans le code, LinkedIn interdit, RLS sur chaque table.
 3. Demander un plan avant le code, puis les tests avec le code.
 4. Vérifier l’aperçu Vercel avant de fusionner.

Première demande proposée :

                                                                                          3/4
 Lis CLAUDE.md et les documents du dossier docs/. Propose un plan pour la
 phase 1 (socle), tâche par tâche, avec les tests prévus. N'écris pas de code
 avant que j'aie validé le plan.

Décisions à prendre
   Date visée pour le pilote et temps disponible chaque semaine, pour chiffrer les phases
   Qui relit le code ?
   La recherche des contacts (F10) passe en priorité P0 ? Ce plan la place avant le pilote,
   car les deux recherches P0 la demandent, alors que le PRD la classe P1.

                                                                                         4/4
