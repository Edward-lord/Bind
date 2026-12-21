<!-- Extrait automatique du PDF source (21 déc. 2026). Les tableaux et schémas peuvent être imparfaits : le PDF fait foi. -->

UX/UI Design Brief — Customers CATch
 21 déc. 2026 · Edward

Objectif et utilisateurs
L’interface doit permettre à un commercial de savoir quel compte traiter, sur quelle
preuve et avec quelle action, sans formation longue. Elle suit le PRD et l’App Flow.

 Utilisateur       Ce qu’il cherche d’abord

 Commercial        Ses comptes prioritaires et la prochaine action

 Marketing         Les faits marquants et la présentation

 Direction         Les risques, les opportunités, l’avancement

 Administrateur    Le bilan des imports et les accès

Principes de conception :

 1. La preuve à côté de l’affirmation : statut, source et date visibles sans clic
    supplémentaire.
 2. L’hypothèse dite comme telle : une déduction ne ressemble jamais à un fait validé.
 3. Une action principale par écran.
 4. Le vide reste vide : aucune valeur de remplissage.

Support : ordinateur, à partir de 1280 px de large (proposition). Le mobile est reporté.

Identité visuelle
L’interface est claire, sobre et dominée par le bleu CAT, selon la charte graphique du
groupe.

 Usage                                        Couleur       Code

 Boutons, liens, sélection                    Bleu CAT      #19558c

 Barre de navigation                          Bleu canard   #003d4b

 Texte                                        Gris foncé    #5a5a5a

 Séparateurs, fonds discrets                  Gris clair    #dad4cc

 Accents graphiques, jamais en petit texte    Turquoise     #0e8d9a

                                                                                           1/4
 Usage                                        Couleur        Code

 Succès, client CAT                           Vert forêt     #7f8c5e

 Attention, client commun                     Orange         #df680f

 Erreur, client d’un concurrent hors cibles   Ocre rouge     #a54c45

Vert et orange ne portent pas de petit texte : le libellé reste en gris foncé, à côté d’une
pastille colorée.

Typographie : Raleway partout dans l’application ; Calibri dans les e-mails. Tailles
proposées : titres 24 et 18 px, texte 14 à 16 px, jamais sous 12 px.

Logo : fichier officiel, en blanc sur la barre bleu canard, avec une marge d’un quart de sa
largeur.

Mise en page
Une barre de navigation à gauche et une zone de travail à droite structurent tous les
écrans.

schéma de la fiche entreprise

Ce schéma fixe la hiérarchie, pas le dessin final.

                                                                                              2/4
Écrans à concevoir

 Priorité   Écran                              Action principale          Élément clé

 1          Fiche entreprise                   Créer une action           Preuves et statut

 1          Recherche (concurrent ou           Lancer la recherche        Champ unique et
            client)                                                       progression

 1          Résultats et validation            Valider un lien            Citation, source, date

 2          Carte de France                    Ouvrir une fiche           Filtres et légende

 2          Tableau de bord                    Traiter ce qui attend      Liens à valider,
                                                                          échéances

 3          Veille                             Générer la                 Impact pour CAT
                                               présentation

 3          Administration                     Importer le CRM            Bilan des rejets

 3          Connexion                          Se connecter               Double facteur

Composants, états et rédaction
Les composants partent de shadcn/ui, habillés aux couleurs de la charte.

 Composant                    Règle

 Badge de preuve              « Confirmé », « Probable », « Signal faible », en toutes
                              lettres avec une forme distincte

 Carte de preuve              Citation, source cliquable, date, raisonnement

 Tableau                      Tri, filtres, sélection multiple, en-têtes fixes

 Point de carte               Couleur et symbole, regroupement quand les
                              points se touchent

 Progression de collecte      Étape en cours, sources en échec, possibilité de
                              quitter l’écran

 Confirmation                 Demandée avant d’écarter un lien ou de supprimer
                              une donnée

Chaque écran est dessiné dans cinq états : vide, chargement, résultat, résultat partiel,
erreur.

                                                                                                   3/4
Rédaction : français, vouvoiement, verbes à l’infinitif sur les boutons (« Valider le lien »).
Un message d’erreur dit ce qui s’est passé et quoi faire.

Accessibilité, livrables et validation
La cible proposée est le niveau WCAG 2.1 AA : contraste suffisant, navigation au clavier,
focus visible, et aucune information portée par la couleur seule.

Livrables :

 1. Maquettes des trois écrans de priorité 1, avec leurs états.
 2. Prototype cliquable du parcours « recherche, validation, action ».
 3. Maquettes des écrans restants.
 4. Jeu de variables (couleurs, typographie, espacements) pour le développement.

Les maquettes utilisent des entreprises et des contacts fictifs.

Test avec 3 à 4 commerciaux pilotes : chacun doit trouver la preuve d’un lien et créer une
action sans aide.

Questions ouvertes
    Disposez-vous du logo en fichier vectoriel ?
    Qui valide les maquettes : marketing, direction commerciale, communication ?

                                                                                                 4/4
