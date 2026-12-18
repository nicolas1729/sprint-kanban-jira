# Sprint Kanban · Jira

Version 2 de [Sprint Kanban](https://nicolas-chevrier.github.io/sprint-kanban/) : tableau kanban de features par sprint de 3 semaines (le sprint 7 commence le 19/10/2026), construit avec [SVAR React Kanban](https://svar.dev/react/kanban/), **avec suivi de tickets Jira par feature**.

Chaque feature a : titre, type, epic, points de complexité, version de spec, version applicative, n° Jira, jours passés, et **une liste de tickets Jira** dont l'état (à faire / en cours / terminé / introuvable) est lu dans Jira via son API REST.

## Tickets Jira

- Dans l'éditeur d'une feature, champ **Tickets Jira** : saisir ou coller des clés (`PROJ-123, PROJ-124`) ou des URL Jira, puis **↻ Vérifier** pour lire leur état.
- Dans l'en-tête, **↻ Statuts Jira** actualise les tickets de toutes les features.
- Sur chaque carte : barre de progression (terminés / total) et une pastille par ticket avec sa clé, son **état** et ses **points de complexité**, colorée selon la catégorie de statut Jira (gris = à faire, bleu = en cours, vert = terminé avec clé barrée, rouge = introuvable, pointillé = jamais vérifié).
- Dans l'éditeur, chaque ticket affiche aussi son résumé et son **sprint** Jira.
- **Un clic sur un ticket ouvre sa fiche** : état, points, assigné, sprint affecté, priorité, rapporteur, date de résolution et **description** (lue dans Jira à l'ouverture, non stockée). Ctrl-clic ouvre directement le ticket dans Jira.
- **Points de complexité de la feature = somme des points des tickets Jira**, dès qu'au moins un ticket a des points : la valeur est recalculée à chaque actualisation et à l'enregistrement de la feature (une saisie manuelle est alors remplacée). Sans points dans Jira, la saisie manuelle est conservée.
- La vue **Epics** affiche aussi les tickets et leur avancement.

Les points (« Story Points ») et le sprint sont des champs personnalisés dont l'identifiant varie selon les Jira : ils sont détectés automatiquement via `/rest/api/2/field`, ou peuvent être forcés dans **Configuration → Champs Jira** (ex. `customfield_10002`).

## Graphiques

L'onglet **Graphiques** présente un **burn-up** global puis un par type de feature, sur les sprints affichés, avec un tableau récapitulatif :

- **Périmètre** : total des points des features du type, backlog compris (valeur actuelle : l'application ne garde pas d'historique).
- **Planifié** : points cumulés des features placées dans un sprint ≤ n.
- **Réalisé** : points cumulés des features dont tous les tickets Jira sont terminés, comptés au sprint où le dernier ticket a été résolu (champ Jira `resolutiondate`). Ici, un ticket compte comme terminé **dès la revue de code** : cette étape et les suivantes (test, recette, validation, livraison…) sont reconnues au nom du statut (`isChartDone` dans `src/burnup.js`), et la page liste les statuts comptés ou non. Les cartes du Kanban gardent la catégorie de Jira. Une feature sans ticket n'est jamais comptée comme réalisée ; si un ticket n'a pas de date de résolution, le sprint planifié est utilisé.

### Connexion (Jira Server / Data Center)

Onglet **Configuration** (aussi accessible par le bouton **⚙** à côté de *Statuts Jira*) :

- **Adresse de Jira** (ex. `https://jira.mon-entreprise.fr`), obligatoire.
- **Jeton d'accès personnel** (Jira → Profil → *Jetons d'accès personnels*). Il est gardé dans le navigateur (le temps de l'onglet, ou sur le poste si « Mémoriser » est coché) et **n'est jamais inclus dans l'export JSON**.
- **Mode d'accès** :
  - **Favori dans l'onglet Jira** : pour un poste où rien ne peut être installé, sans proxy, sans CORS et sans jeton. Glisser une fois le bouton « Connecter Sprint Kanban » dans la barre de favoris, ouvrir Jira avec **Relier Jira**, puis cliquer sur le favori dans cet onglet et le garder ouvert. Le favori lit Jira avec la session de l'utilisateur et répond à l'application par `postMessage` ; il n'accepte que les messages de l'application et les lectures listées plus bas. À recliquer si l'onglet Jira est rechargé ; à réinstaller si l'adresse de Jira ou de l'application change. Ne fonctionne pas si Jira coupe le lien entre onglets (`Cross-Origin-Opener-Policy`) ou si le navigateur bloque les favoris `javascript:`.
  - **Proxy local** : un navigateur ne peut pas appeler Jira depuis une autre origine sans autorisation CORS. Le script `jira-proxy.mjs` (Node 18+, aucune dépendance) relaie uniquement les lectures nécessaires :

    ```bash
    npm run proxy -- https://jira.mon-entreprise.fr
    ```

    Il écoute sur `http://127.0.0.1:8787`, n'accepte que les requêtes `GET` de recherche / lecture de ticket, et seulement depuis les origines autorisées (`ALLOWED_ORIGINS`, par défaut GitHub Pages et le serveur de dev). Variables facultatives : `JIRA_TOKEN` (le proxy porte le jeton à la place du navigateur), `PORT`, `NODE_EXTRA_CA_CERTS` (certificat d'une autorité interne).
  - **Direct** : possible si l'administrateur Jira ajoute l'origine de l'application à la liste blanche CORS de Jira. L'origine de Jira doit aussi être autorisée par la CSP de la page : définir la variable de dépôt GitHub `JIRA_ORIGINS` (ex. `https://jira.mon-entreprise.fr`), lue au build sous le nom `VITE_JIRA_ORIGINS`.

Requêtes utilisées (lecture seule) : `GET /rest/api/2/search?jql=key in (…)&fields=summary,status,assignee,resolutiondate,<points>,<sprint>` (par lots de 50, `validateQuery=warn`), `GET /rest/api/2/issue/{clé}` en repli et pour la fiche d'un ticket (avec la description), `GET /rest/api/2/field` pour détecter les champs points et sprint, `GET /rest/api/2/myself` pour le test de connexion.

> Après une mise à jour de l'application, **relancez le proxy** (`npm run proxy -- …`) depuis une copie à jour du dépôt : il doit autoriser les nouvelles requêtes (ex. `/rest/api/2/field`).

## Compatibilité avec la version 1

- Un fichier JSON exporté par la v1 s'importe tel quel (les features démarrent sans tickets).
- Au premier lancement, si l'application ne trouve pas ses propres données, elle reprend celles de la v1 présentes dans le navigateur (même origine GitHub Pages) sans les modifier.
- Les fichiers exportés par la v2 portent `"version": 2` et un tableau `tickets` par feature ; la v1 sait les relire (elle ignore simplement les tickets).

## Confidentialité

- Les données sont stockées uniquement dans le `localStorage` du navigateur ; export / import en fichier JSON local.
- La version publiée embarque une Content-Security-Policy : la page ne peut se connecter qu'au proxy local (`127.0.0.1` / `localhost`) et, si configuré au build, à l'origine Jira déclarée. En mode favori, elle échange seulement avec l'onglet Jira relié. Toutes les ressources (JS, CSS) sont servies depuis le site lui-même.

## Développement

```bash
npm install
npm run dev
```

## Déploiement sur GitHub Pages

1. Pousser ce dossier sur la branche `main` du dépôt GitHub (https://github.com/nicolas1729/sprint-kanban-jira).
2. Dans *Settings → Pages*, choisir **Source : GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` construit et publie le site à chaque push, sur https://nicolas1729.github.io/sprint-kanban-jira/.
