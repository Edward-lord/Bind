<!-- Extrait automatique du PDF source (21 déc. 2026). Les tableaux et schémas peuvent être imparfaits : le PDF fait foi. -->

TRD — Customers CATch
 21 déc. 2026 · Edward

Choix techniques
Customers CATch sera une application web Next.js en TypeScript, déployée sur Vercel
avec Supabase pour les données. Ce TRD répond au PRD ; les repères F1 à F13 y renvoient.

 Besoin             Choix                            Point d’attention

 Développement      Claude Code                      Relecture humaine avant fusion

 Application        Next.js, TypeScript, Tailwind,   Interface en français
                    shadcn/ui (proposé)

 Base et fichiers   Supabase (Postgres, Storage),    Sécurité par ligne (RLS) sur toutes
                    région Paris                     les tables

 Code               GitHub, dépôt privé              Aucun secret ni fichier CRM dans le
                                                     dépôt

 Authentification   Clerk                            Comptes sur invitation, double
                                                     facteur

 Déploiement        Vercel, offre Pro                L’offre gratuite ne convient pas à un
                                                     usage professionnel

 Recherche web      Firecrawl                        LinkedIn bloqué dans le code

 Analyse            API Claude                       Accord sur les données requis

 E-mails            Resend                           Domaine d’envoi à configurer

 Erreurs            Sentry                           Données personnelles masquées

 Domaine            Hostinger ou domaine du groupe   À décider avec l’IT

                                                                                           1/7
Architecture

architecture · composants et flux

Les clés restent côté serveur. Les collectes longues sont découpées en étapes
enregistrées dans une file de travaux, donc reprenables après un échec.

Authentification et sécurité
Clerk se branche sur Supabase comme fournisseur d’authentification tiers. L’ancienne
méthode par modèle JWT est dépréciée et ne doit pas être générée par l’assistant de
code. Les règles RLS lisent le jeton avec auth.jwt() .

 Rôle                 Droits

 Administrateur       Imports, concurrents, utilisateurs, réglages

 Marketing            Veille, lancement des collectes, présentations

 Commercial           Validation, informations internes, actions, export
                      de ses comptes

 Direction            Lecture de tout et exports

  • Une seule organisation Clerk, inscription sur invitation, double facteur.
  • Clé de service Supabase réservée aux traitements serveur.

                                                                                       2/7
 • Webhooks Clerk et Resend acceptés après vérification de signature.
 • Fichiers CRM et exports dans des espaces privés, avec liens temporaires.
 • Journal des imports, validations et exports.
 • Contenu des pages web traité comme donnée non fiable : il ne déclenche aucune
    action de l’IA.

Modèle de données

 Table                 Contenu principal                            Liens

  imports              Fichier, type, auteur, bilan

  accounts             ID CRM, nom, SIREN, type, secteur,           imports
                       colonnes d’origine en JSON

  contacts             ID CRM, nom, fonction, coordonnées,          accounts
                       source, date, opposition

  competitors          Nom, site, divisions, secteurs

  companies            Entreprise repérée, SIREN, alias, cible ou   accounts
                       non

  sites                Adresse, type (siège, entrepôt,              companies
                       logistique), position

  documents            Lien, type, date, texte, empreinte           competitors

  evidences            Citation, raisonnement, vérification         documents ,
                                                                    relationships

  relationships        Statut de preuve, validation, auteur         companies ,
                                                                    competitors

  insights             Risque ou opportunité, signaux               companies

  actions              Responsable, échéance, suivi                 insights

  internal_notes       Information interne, auteur, date            companies

  news                 Fait de veille, impact pour CAT              documents

  jobs                 Étape, état, essais, coût                    competitors

  suppression_list     Personnes ayant refusé la prospection

Le classement et la couleur de carte se calculent à partir des relations et du statut CRM,
sans être saisis. Un nouvel import met à jour par ID CRM et conserve validations et notes.

                                                                                         3/7
Collecte, analyse et API

 API                                 Usage                                          Priorité

 Firecrawl                           Recherche web, lecture et exploration de       P0
                                     sites

 API Claude                          Extraction des liens, classement, synthèse     P0
                                     (modèle claude-sonnet-5-5 )

 Recherche d’entreprises             SIREN, dirigeants, établissements              P0

 Géocodage de la Géoplateforme       Position des sites                             P0
 (IGN)

 BOAMP et TED                        Consultations et attributions                  P1

 BODACC                              Procédures collectives, pour exclure les       P1
                                     liquidations

 France Travail (offres d’emploi)    Signaux de recrutement                         P1

 Fournisseur de contacts B2B         Coordonnées professionnelles, sous             À
                                     contrat                                        choisir

Pappers est une option payante. PLACE, Marchés Online, Doubletrade et Klekoon sont à
intégrer seulement si un accès autorisé existe.

Chaîne de traitement
 1. Firecrawl trouve et lit les pages ; les domaines LinkedIn sont refusés avant l’appel.
 2. Les pages inchangées, reconnues par empreinte, ne sont pas réanalysées.
 3. Claude renvoie un JSON validé par schéma : entreprise, concurrent, citation,
    raisonnement.
 4. Le code vérifie que la citation figure mot pour mot dans la page. Sinon, le lien est
    rejeté.
 5. Le statut est calculé par les règles du PRD, pas choisi par le modèle.
 6. Une personne valide avant tout usage commercial.

Chaque collecte a un plafond de pages et de coût.

Recherche par client
L’utilisateur saisit un ou plusieurs noms. Chaque nom crée un travail dans jobs , exécuté
par étapes :

                                                                                               4/7
 1. Rapprochement avec accounts et les alias, puis confirmation par l’API Recherche
    d’entreprises.
 2. Recherche et lecture des pages avec Firecrawl, informations légales par les API
    publiques.
 3. Extraction par Claude vers un schéma calé sur les colonnes des templates. Une table
    de correspondance indique, pour chaque colonne remplie, sa source autorisée.
 4. Contacts depuis le CRM, les pages publiques et le fournisseur B2B, avec contrôle des
    doublons et de suppression_list .
 5. Validation, puis génération des fichiers Accounts et Contacts.

La table field_sources garde, pour chaque valeur ajoutée, la source, la date et l’auteur
de la validation.

Imports, exports, carte et e-mails
 • Import (F1) : envoi direct vers Supabase Storage, puis lecture côté serveur. CSV à
    point-virgule, champs multilignes, lignes d’aide ignorées, double colonne «
    Department » distinguée. Mots de passe, dates de naissance et accès portail écartés ;
    le fichier source est supprimé après import.
 • Excel (F8) : openpyxl dans une fonction Python sur Vercel, cellules au format texte.
 • PowerPoint (F12) : python-pptx sur les masques CAT, comme les modèles déjà
    générés. Les gabarits sont stockés en privé.
 • Carte (F9) : MapLibre GL avec un fond de carte IGN, points groupés et filtres ; un
    symbole complète la couleur.
 • E-mails (F13) : Resend, pour les invitations de travail internes, les alertes et la fin de
    collecte. Aucun e-mail de prospection ne part de l’outil.

Charte graphique dans le code
 • Couleurs de la charte déclarées une seule fois, en variables Tailwind ( cat-blue
    #19558c, cat-duck #003d4b, cat-turquoise #0e8d9a, cat-grey #5a5a5a) ; aucune
    valeur en dur dans les écrans.
 • Raleway auto-hébergée avec next/font .
 • Logo officiel fourni par le service communication, en fichier vectoriel, jamais
    redessiné.
 • E-mails Resend en Calibri, avec police de repli.
 • Détail des règles dans la section « Charte graphique » du PRD.

                                                                                                5/7
Déploiement, qualité et supervision

 Environnement      Déclencheur                  Données

 Local              Poste du développeur         Fictives

 Aperçu             Demande de fusion GitHub     Fictives, projet Supabase de test

 Production         Fusion dans main             Réelles, après accord IT et RGPD

 • GitHub : branche main protégée, tests et analyse des dépendances et des secrets
    avant fusion.
 • Base : schéma géré par migrations Supabase versionnées.
 • Tests : unitaires sur les règles et l’import, tests RLS par rôle, parcours complet avec
    Playwright.
 • Traitements : les fonctions Vercel Pro ont une durée limitée, 300 s par défaut ; chaque
    étape reste en dessous.
 • Sentry : erreurs client et serveur, alertes sur les collectes échouées, sans noms ni e-
    mails.
 • Sauvegardes : quotidiennes, avec un essai de restauration avant le pilote.

Coûts
Les postes payants sont Vercel, Supabase, Clerk, Firecrawl, l’API Claude, Resend, Sentry
et le fournisseur de contacts. Les montants sont à chiffrer sur les volumes du pilote.

Plan de réalisation
 1. Dépôt, environnements, Clerk, schéma et RLS.
 2. Import CRM et concurrents (F1, F2).
 3. Collecte, preuves et validation (F3 à F5).
 4. Fiches, notes, Excel et carte (F6 à F9).
 5. Décideurs, veille, PowerPoint et planification (F10 à F13).

Si l’application existante fonctionne, l’étape 1 commence par l’audit de son code, pour
migrer plutôt que réécrire.

                                                                                             6/7
Risques et points à vérifier

 Risque                                          Parade

 Clerk, Resend ou l’API Claude traitent des      Vérifier les régions et contrats avec le
 données hors UE                                 référent RGPD

 L’IA invente un lien                            Vérification de citation et validation humaine

 Une source change ou bloque l’accès             Alerte et poursuite avec les autres

 Dérive des coûts                                Plafonds par collecte et par mois

 Dépendance à une seule personne                 Documentation dans le dépôt, comptes au
                                                 nom du groupe

   L’IT du groupe accepte-t-il ces services ou impose-t-il un hébergement ?
   Qui détient les comptes et paie les abonnements ?
   Où est le code de l’application existante ?
   Quel fournisseur de contacts ?

                                                                                              7/7
