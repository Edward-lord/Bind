# Poste Claude — CATch

L'application hébergée **ne contient aucune IA** : elle dépose des tâches dans une file (`ai_jobs`).
Ce petit script tourne sur **votre ordinateur**, récupère les tâches, les fait traiter par **Claude Code**
(votre abonnement Claude, connecté avec `claude login`) et renvoie les réponses à l'application.

- Aucun SDK Anthropic, aucune clé API, aucun appel direct à une API d'IA : seul le programme officiel `claude` est lancé.
- Le jeton de connexion de votre abonnement **reste dans Claude Code** : ce script ne le lit pas, ne le copie pas, ne l'envoie nulle part.
- Le seul secret utilisé est le **jeton du poste** (`WORKER_TOKEN`) généré dans CATch, qui n'autorise que la file de tâches.

## 1. Prérequis (une seule fois)

1. **Node.js 22.6 ou plus récent** : https://nodejs.org (version LTS). Vérifier : `node --version`.
2. **Claude Code** :
   ```bash
   npm install -g @anthropic-ai/claude-code
   ```
3. **Se connecter avec votre abonnement Claude** (ouvre le navigateur) :
   ```bash
   claude login
   ```
   Vérifier : `claude -p "Réponds OK" --output-format json` doit afficher un objet JSON contenant `"result"`.

## 2. Configurer le poste

1. Dans CATch : **Configuration → Paramètres → Poste Claude → Générer un jeton**. Le jeton ne s'affiche
   **qu'une fois** : copiez-le immédiatement (en cas de perte, cliquez « Régénérer » ; l'ancien cesse de fonctionner).
2. Dans ce dossier `worker/`, copiez `.env.example` en `.env` puis renseignez :
   ```
   APP_URL=https://votre-app.vercel.app
   WORKER_TOKEN=le-jeton-copié
   ```
   Le fichier `.env` reste sur votre ordinateur (il est ignoré par Git). Ne le partagez pas, ne le collez dans aucune conversation.

Options facultatives dans `.env` : `MODEL_LIGHT` (défaut `haiku`, extraction), `MODEL_CAPABLE` (défaut `sonnet`,
évaluations, plans, synthèses, chat), `POLL_SECONDS` (défaut 5), `CLAUDE_BIN` (chemin de `claude` s'il n'est pas dans le PATH).

## 3. Lancer

```bash
npm start
```

Le poste reste ouvert, interroge la file toutes les 5 s et envoie un signal de présence toutes les 30 s :
la pastille « Poste Claude » du tableau de bord passe au vert. Arrêt : `Ctrl+C`.

Pour traiter la file **puis s'arrêter** (utile pour une tâche planifiée) :

```bash
npm run once
```

## 4. Planifier (facultatif)

**macOS / Linux (cron)** — toutes les 15 minutes en semaine, de 8 h à 19 h :
```bash
crontab -e
```
puis ajouter la ligne (adapter le chemin) :
```
*/15 8-19 * * 1-5 cd /chemin/vers/catch/worker && /usr/local/bin/npm run once >> worker.log 2>&1
```

**Windows (Planificateur de tâches)** : Créer une tâche → Déclencheur « Quotidien », répéter toutes les 15 minutes →
Action « Démarrer un programme » : `npm.cmd`, arguments `run once`, « Commencer dans » : le dossier `worker`.

## 5. Ce que fait le script, tâche par tâche

1. `GET /api/jobs/next` (en-tête `Authorization: Bearer WORKER_TOKEN`) réserve la plus ancienne tâche.
2. Le prompt reçu est passé à `claude -p --output-format json --model <haiku|sonnet>` dans un dossier temporaire vide.
   Les outils de Claude Code sont désactivés (lecture, écriture, commandes, web) : Claude ne fait que lire les données fournies.
3. La réponse doit être un objet JSON. Sinon, une seule nouvelle tentative.
4. `POST /api/jobs/:id/result`. Si l'application refuse le format (HTTP 422 : citation introuvable, champ manquant…),
   **une seule** nouvelle tentative avec le motif ; ensuite la tâche passe en « erreur » (relançable dans Paramètres).

## Dépannage

| Symptôme | Cause probable |
|---|---|
| `Jeton refusé (401)` | `WORKER_TOKEN` incorrect ou régénéré depuis : recopiez le jeton actuel. |
| `Impossible de lancer « claude »` | Claude Code non installé ou absent du PATH : renseignez `CLAUDE_BIN`. |
| `Claude a renvoyé une erreur` | Session Claude expirée (`claude login`) ou limite d'usage atteinte : réessayez plus tard. |
| Pastille rouge dans CATch | Le script n'est pas lancé, ou l'ordinateur est en veille. |
| Tâches en « erreur » | Paramètres → « Relancer les tâches en erreur », ou mode manuel (« Copier le prompt » / « Coller la réponse »). |
