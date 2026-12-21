<!-- Extrait automatique du PDF source (21 déc. 2026). Les tableaux et schémas peuvent être imparfaits : le PDF fait foi. -->

Backend Schema — Customers CATch
 21 déc. 2026 · Edward

Conventions
La base est un Postgres Supabase (région Paris), qui détaille le modèle du TRD.

  • Noms en anglais, snake_case , tables au pluriel.
  • Chaque table a id uuid (clé primaire) et created_at timestamptz . Les tables
     modifiables ont aussi updated_at . Ces colonnes ne sont pas répétées ci-dessous.
  • Une personne est désignée par profiles.id , relié à Clerk par clerk_user_id .
  • Le schéma évolue uniquement par migrations versionnées.
  • Les règles RLS sont actives sur toutes les tables.

Modèle relationnel
Une preuve relie toujours un lien à une page collectée ou à une note interne.

tables principales et liens

Les tables de traitement et de conformité sont détaillées plus bas.

                                                                                        1/6
Utilisateurs et données CRM

 Table          Colonnes                                Contraintes

  profiles      clerk_user_id text , email text ,       clerk_user_id unique
                full_name text , role app_role ,
                divisions text[] , active bool

  imports       kind text , file_name text ,            kind : accounts ou contacts
                headers jsonb , imported_by uuid ,
                rows_total int , rows_matched int ,
                rows_rejected int , rejects jsonb ,
                status job_status

  accounts      crm_id text , name text , siren         crm_id unique
                char(9) , account_type text ,
                industry text , owner_id uuid ,
                raw_values jsonb , import_id uuid

  contacts      crm_id text , account_id uuid ,         crm_id unique s’il existe ;
                company_id uuid , first_name text ,     account_id ou company_id requis
                last_name text , job_title text ,
                email text , phone text ,
                source_kind text , source_url
                text , collected_at timestamptz ,
                retention_until date , raw_values
                jsonb , import_id uuid

raw_values garde les valeurs d’origine sous forme de tableau, dans l’ordre de
imports.headers . Un objet JSON perdrait la seconde colonne « Department » des
contacts. Mots de passe, dates de naissance et accès portail ne sont jamais enregistrés.

Entreprises, preuves et veille

 Table               Colonnes                                 Contraintes

  competitors        name text , website text , siren         name unique
                     char(9) , divisions text[] , sectors
                     text[]

  companies          name text , siren char(9) , aliases      siren unique s’il est connu
                     text[] , website text , sector text ,
                     is_target bool , excluded_reason
                     text , account_id uuid

                                                                                            2/6
 Table             Colonnes                                Contraintes

  sites             company_id uuid , address text ,       type : siège, entrepôt,
                    postcode text , city text ,            logistique
                    site_type text , latitude float8 ,
                    longitude float8

  relationships     company_id uuid , competitor_id        couple entreprise et
                   uuid , proof proof_status , review      concurrent unique
                   review_status , reviewed_by uuid ,
                    reviewed_at timestamptz ,
                    correction text

  documents         url text , doc_type text ,             couple url , content_hash
                    published_at date , fetched_at         unique
                   timestamptz , content text ,
                    content_hash text , job_id uuid

  evidences         relationship_id uuid , document_id     un document ou une note,
                   uuid , internal_note_id uuid , quote    jamais les deux
                   text , reasoning text ,
                    quote_verified bool

  insights          company_id uuid , kind text ,           kind : risque ou opportunité
                    summary text , signals jsonb ,
                    is_hypothesis bool , document_id
                   uuid

  news              document_id uuid , title text ,         impact requis avant sélection
                    impact text , divisions text[] ,
                    company_id uuid , competitor_id
                   uuid , selected bool

  field_sources     entity_type text , entity_id uuid ,    une ligne par valeur ajoutée
                    field_name text , value text ,
                    document_id uuid , validated_by
                   uuid , validated_at timestamptz

Un lien écarté reste en base. Grâce au couple unique, une nouvelle collecte ne le recrée
pas.

                                                                                            3/6
Traitements, actions et conformité

 Table                  Colonnes                                  Contraintes

  jobs                  kind text , input jsonb ,                 plafond de pages et de
                        competitor_id uuid , company_id           coût
                        uuid , step text , status job_status ,
                        attempts int , errors jsonb ,
                        pages_count int , cost_eur numeric ,
                        requested_by uuid

  actions               company_id uuid , insight_id uuid ,       responsable et échéance
                        title text , owner_id uuid , due_date     requis
                        date , status text , follow_up text

  internal_notes        company_id uuid , body text ,
                        author_id uuid , verified bool

  exports               kind text , file_path text , filters      lien temporaire
                        jsonb , requested_by uuid ,
                        expires_at timestamptz

  suppression_list      email text , full_name text ,             email en minuscules
                        company_name text , reason text

  audit_log             actor_id uuid , event text ,              ajout seul, sans
                        entity_type text , entity_id uuid ,       modification
                        details jsonb

exports et audit_log s’ajoutent au modèle du TRD, pour les liens de téléchargement et
le journal qu’il demande.

Valeurs autorisées et règles calculées

 Type                Valeurs

  app_role           admin , marketing , commercial , direction

  proof_status       confirmed , probable , weak

  review_status      pending , approved , rejected

  job_status         queued , running , partial , done , failed

Le serveur calcule le statut de preuve, jamais le modèle d’IA :

                                                                                            4/6
 • confirmed : source explicite de moins de 24 mois, ou note interne vérifiée.
 • probable : au moins deux indices indépendants et concordants.
 • weak : un seul indice indirect.
La vue company_status donne le classement et la couleur de carte, sans saisie. Elle
ignore les liens écartés.

 Client CAT   Lien concurrent   Cible   Classement

 oui          non                       Client CAT (vert)

 oui          oui                       Client commun (orange)

 non          oui               oui     Pas encore chez nous (bleu)

 non          oui               non     Client d’un concurrent hors cibles (rouge)

 non          non               oui     Cible (bleu)

« Client CAT » désigne un compte de type Customer, un contrat signé ou en cours, ou une
affaire gagnée depuis moins de 3 ans.

Droits d’accès et fichiers
Le rôle est lu dans profiles à partir de auth.jwt()->>'sub' , par une fonction SQL
dédiée. Un utilisateur inactif ou inconnu ne voit rien.

                                                                                      5/6
 Données                Admin     Marketing                  Commercial           Direction

 Entreprises,           Tout      Lire, lancer des           Lire                 Lire
 preuves, veille                  collectes, sélectionner
                                  la veille

 Validation des liens   Oui       Non                        Oui                  Non

 Notes et actions       Tout      Lire                       Créer, modifier      Lire
                                                             les siennes

 Comptes et             Tout      Lire                       Lire ; exporter      Lire et
 contacts                                                    ses comptes          exporter

 Imports,               Tout      Lire les concurrents       Lire les             Lire les
 concurrents,                                                concurrents          concurrents
 utilisateurs

 Journal                Lire      Aucun                      Aucun                Lire

Seul le serveur, avec la clé de service, écrit dans jobs , documents , evidences ,
relationships (création), field_sources et audit_log .

 Espace de fichiers     Contenu                          Règle

  imports               CSV du CRM                       Privé, supprimé après import

  exports               Excel et PowerPoint produits     Privé, lien temporaire

  templates             Gabarits CAT                     Privé, géré par l’administrateur

Points à trancher
    Un commercial voit-il tous les comptes, ou seulement les siens ?
    Qui est le « responsable » d’un compte : la colonne du CRM suffit-elle à remplir
    owner_id ?
    Combien de temps conserver les contacts et les pages collectées ?

                                                                                                6/6
