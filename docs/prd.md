<!-- Extrait automatique du PDF source (21 déc. 2026). Les tableaux et schémas peuvent être imparfaits : le PDF fait foi. -->

PRD — Customers CATch
 21 déc. 2026 · Edward

Le produit
Customers CATch transforme les données CRM et l’information publique en actions
commerciales prouvées, pour la France. Ce PRD suppose que l’application décrite dans
votre document de projet sert de base. Son état de fonctionnement reste à vérifier. La
note de cadrage fixe le ciblage.

Problème. L’information sur les clients, les cibles et les concurrents est dispersée. Les
commerciaux ne savent pas quel compte défendre ou approcher, ni sur quelle preuve
s’appuyer.

 Utilisateur               Besoin

 Commercial                Comptes prioritaires, preuve, décideurs, prochaine
                           action

 Marketing (veille)        Faits marquants et présentation prête à diffuser

 Direction commerciale     Risques sur les clients communs, opportunités,
                           avancement

 Administrateur            Import CRM, concurrents, sources, accès

 Objectif                  Mesure                                 Cible proposée sur le
                                                                  pilote

 Des conclusions           Liens « confirmés » jugés exacts par   Au moins 90 %
 fiables                   les commerciaux

 Des fiches exploitables   Comptes prioritaires avec au moins     100 %
                           une action retenue

 Moins de préparation      Temps pour produire une édition de     Divisé par deux (référence
 manuelle                  veille                                 à mesurer)

 Un usage réel             Commerciaux pilotes connectés          Au moins 3 sur 4
                           chaque semaine

                                                                                            1/8
Périmètre

 Première version (MVP)             Plus tard              Hors périmètre

 Import SugarCRM, gestion des       Connexion directe      Extraction automatisée de
 concurrents, collecte sur          au CRM                 LinkedIn ou Sales Navigator
 sources publiques

 Preuves, statuts, fiches,          Alertes par e-mail     Envoi de messages de
 décideurs, informations internes                          prospection depuis l’outil

 Carte de France interactive        Application mobile     Remplacement du CRM

 Exports PowerPoint et Excel aux    Autres pays            Pays hors France
 modèles CAT

La première version est une application web, en français, pilotée sur le pôle Moto
(proposition à valider). Votre document évoque aussi Android et iOS : le mobile est
reporté.

Parcours principal

parcours principal · 6 étapes

Une personne valide les liens avant qu’ils ne servent à une action ; ses retours affinent la
collecte suivante.

Exigences fonctionnelles
P0 est indispensable au pilote, P1 suit. « Décrit » signale une fonction déjà présente dans
votre document, à tester.

                                                                                               2/8
ID    Exigence                          Priorité   État       Critère d’acceptation

F1    Importer les exports              P0         Décrit     Un bilan liste les comptes
      SugarCRM Accounts et                                    importés, rapprochés et
      Contacts (.csv)                                         rejetés

F2    Gérer les concurrents par         P0         Décrit     Ajout, modification et
      division et secteur                                     suppression avec site web

F3    Collecter sur les sources         P0         Décrit     Chaque document garde lien,
      publiques autorisées                                    type et date

F4    Détecter les liens entre          P0         Décrit     Aucun lien sans citation
      entreprises et concurrents                              vérifiable et raisonnement

F5    Valider, corriger ou écarter un   P0         À créer    La décision garde auteur et
      lien                                                    date et résiste à une nouvelle
                                                              collecte

F6    Fiche entreprise : preuve,        P0         Décrit     Action avec responsable,
      risque ou opportunité, action                           échéance et suivi

F7    Ajouter une information           P0         Décrit     Elle apparaît sur la fiche et
      interne                                                 prime sur la source publique

F8    Exporter l’Excel de               P0         Décrit     Colonnes du template
      prospection                                             accounts et contacts
                                                              inchangées

F9    Carte de France avec filtres      P0         À créer    Filtres division, secteur,
                                                              concurrent, statut ; type de
                                                              site affiché

F10   Identifier les décideurs          P1         Décrit     Nom, fonction, source et date ;
                                                              recherche LinkedIn manuelle
                                                              par lien

F11   Fil de veille filtré France,      P1         À          Chaque information indique
      secteurs et acteurs                          vérifier   ce qu’elle change pour CAT

F12   Exporter la présentation de       P1         Décrit     Modèle et charte CAT
      veille                                                  respectés

F13   Planifier la collecte mensuelle   P1         À créer    Une collecte se lance seule et
      et les alertes                                          signale les nouveautés

                                                                                               3/8
Recherche par concurrent (P0)
L’utilisateur saisit le nom d’un concurrent. L’outil renvoie tous les clients qu’il peut établir à
partir de sources autorisées, avec preuve et statut, puis les contacts de chacun. La liste
n’est jamais présentée comme la base complète du concurrent : celle-ci n’est pas publique.

 1. Confirmer le bon concurrent (site, SIREN).
 2. Parcourir son site, ses communiqués, la presse, les appels d’offres, les offres d’emploi
    et les salons.
 3. Lister les clients avec preuve, raisonnement, statut et rapprochement CRM.
 4. Chercher les contacts dans cet ordre : direction des achats, direction transport,
    direction supply chain ou logistique, responsables achats, transport ou logistique,
    direction pièces et après-vente, direction générale en PME.
 5. Afficher les sources consultées, celles en échec et les fonctions non trouvées.

 Contacts                       Règle

 Sources admises                CRM, site de l’entreprise, communiqués, registres,
                                informations internes, fournisseur de données B2B
                                sous contrat conforme au RGPD

 LinkedIn et Sales Navigator    Lien de recherche préparé, consultation et saisie
                                manuelles

 Coordonnées                    Professionnelles uniquement, avec source et date ;
                                aucune adresse devinée présentée comme vérifiée

 Droits des personnes           Information, opposition, liste d’exclusion, durée de
                                conservation fixée

Acceptation : chaque client a au moins une preuve datée, chaque coordonnée une source,
et un contact introuvable reste vide.

La CNIL a infligé 240 000 € d’amende à KASPR en décembre 2024, notamment pour avoir
aspiré sur LinkedIn des coordonnées à visibilité limitée.

Recherche par client (P0)
L’utilisateur saisit un nom de client ou de prospect, ou une liste de noms. Pour chacun,
l’outil rassemble les informations et les contacts, puis les restitue dans les deux templates
CRM, Accounts et Contacts.

 1. Rapprocher le nom du CRM, puis confirmer la bonne entreprise (site, SIREN). En cas
    d’homonymes, l’utilisateur choisit.

                                                                                               4/8
 2. Collecter l’identité, les sites en France, l’activité, l’actualité, les concurrents liés, les
   risques et les opportunités.
 3. Chercher les contacts, avec les mêmes sources, le même ordre de priorité et les
    mêmes règles que pour la recherche par concurrent.
 4. Présenter la fiche à valider, puis exporter les fichiers Accounts et Contacts.

Pour un compte déjà dans le CRM, les valeurs existantes ne sont jamais écrasées : un écart
est proposé à côté, avec sa source. Un champ introuvable reste vide.

Acceptation : colonnes et ordre identiques aux templates, chaque valeur ajoutée a une
source et une date, aucun doublon avec un compte ou un contact du CRM.

Format des fichiers CRM (d’après vos deux exemples)
 • Séparateur point-virgule, champs entre guillemets, certains sur plusieurs lignes.
 • Les lignes d’aide à la fin du modèle sont ignorées.
 • Contacts : la colonne « Department » figure deux fois.
 • Rattachement d’un contact à son compte par « Account ID ».
 • Champs non importés : mot de passe, date de naissance, accès portail.
 • Export : mêmes colonnes, même ordre ; les ajouts à droite.

Modèles d’export
Excel (F8). Deux fichiers, Accounts (183 colonnes) et Contacts (127 colonnes), avec les
en-têtes et l’ordre des exports SugarCRM. Les colonnes d’analyse sont ajoutées à droite :
12 pour les comptes, 5 pour les contacts. Les cellules restent au format texte pour
préserver identifiants, téléphones et codes postaux. Une réimportation dans SugarCRM
se fera en CSV à point-virgule, à tester.

PowerPoint (F12). La veille reprend les masques des modèles CAT : couverture « Vehicle
presentation », puis pages avec bande bleu pétrole, logo et mention « Property of Groupe
CAT ». Police Raleway ; couleurs principales #003D4B, #0E8D9A et #F3955D. Pages : faits
marquants, clients des concurrents, risques et opportunités, actions proposées.

Acceptation : le commercial valide les trois fichiers modèles avant le développement des
exports.

Règles métier
 • Client CAT : compte de type Customer, contrat signé ou en cours, ou affaire gagnée
   depuis moins de 3 ans (règle de votre document).
 • Client confirmé : source explicite de moins de 24 mois ou information interne vérifiée.

                                                                                                    5/8
 • Client probable : au moins deux indices indépendants et concordants.
 • Signal faible : un seul indice indirect.
 • Classement : « client commun » s’il est client CAT et lié à un concurrent ; « pas encore
   chez nous » s’il est lié à un concurrent sans être client. Une cible sans concurrent
   identifié reste une cible.
 • Couleurs : vert pour client CAT sans concurrent identifié, orange pour client commun,
   bleu pour cible pas encore chez nous, rouge pour client d’un concurrent hors cibles.
 • Marque multi-activités : une fiche groupe et une ligne par activité ; si déjà cliente
   ailleurs, « extension de compte ».
 • Exclusions : concurrents, flotte propre entièrement internalisée, liquidation, filiales
   non listées de clients (Cargo) ; vente en ligne sans stock en France et concurrents
   (Moto). Les critères Véhicules restent à définir.

Exigences non fonctionnelles

 Domaine                  Exigence

 Accès                    Comptes nominatifs avec rôles, à la place d’un mot
                          de passe unique

 Données CRM              Hébergement et envoi à un service d’IA validés par
                          l’IT et le référent RGPD avant tout import réel

 Données personnelles     Source et date par contact, droit d’opposition,
                          suppression possible

 Traçabilité              Historique des imports, validations et corrections

 Fiabilité                Une source en échec est signalée sans bloquer les
                          autres

 Coûts                    Suivi et plafond des appels aux services payants

 Sources                  Respect des conditions d’utilisation de chaque site
                          ; pas d’extraction sur LinkedIn

 Interface                Français, charte Groupe CAT, déductions
                          présentées comme des hypothèses

Charte graphique
L’interface et les exports suivent la charte graphique du Groupe CAT.

                                                                                             6/8
 Élément                  Règle

 Couleur principale       Bleu CAT #19558c ; bleu canard #003d4b pour les
                          bandeaux

 Couleurs d’appui         Turquoise #0e8d9a, saumon #f3955d, gris clair
                          #dad4cc

 Texte                    Gris foncé #5a5a5a ; saumon et moutarde jamais en
                          texte sur fond blanc (peu lisibles)

 Police                   Raleway pour l’interface et les présentations ;
                          Calibri pour les e-mails et les fichiers Office
                          courants

 Logo                     Bleu, ou blanc sur fond sombre ; jamais déformé,
                          recoloré ni complété ; marge libre d’un quart de sa
                          largeur

 Carte                    Client CAT : vert forêt #7f8c5e ; client commun :
                          orange #df680f ; cible : bleu CAT #19558c ; client
                          d’un concurrent hors cibles : ocre rouge #a54c45.
                          Chaque couleur est doublée d’un symbole

Un usage exceptionnel du logo se valide auprès du service communication.

Lots de livraison
 1. Vérification : tester les fonctions « Décrit » sur des données fictives, obtenir les
    accords IT et RGPD.
 2. Fiabilité : F1 à F4, puis F5, sur le pilote.
 3. Action : F6 à F9.
 4. Veille : F10 à F13.

Le pilote démarre après le lot 3, si les accès et les données sont protégés.

Questions ouvertes
    L’application décrite fonctionne-t-elle, et où est son code ?
    Qui sont les concurrents par division ?
    Quels sont les critères de ciblage de la division Véhicules ?
    Qui utilise le pilote et qui valide les liens ?
    Quel hébergement l’IT du groupe accepte-t-il ?

                                                                                           7/8
Quels budget et date de lancement ?

                                      8/8
