# ForumForge

ForumForge transforme des échanges publics autour d’un anime en matière éditoriale exploitable pour une vidéo : collecte de sources, extraction des arguments, génération d’un script en français, prévisualisation de voix off et storyboard horizontal.

## Fonctionnalités

- Recherche de discussions publiques avec Tavily, ou mode démo sans clé API.
- Sélection et filtrage des sources par forums, commentaires, blogs et vidéos.
- Analyse des idées, tensions et raisonnements avec Gemini côté serveur.
- Script vidéo éditable avec accroche, contexte, développement, transition et conclusion.
- Prévisualisation vocale locale avec la Web Speech API.
- Scènes 16:9 avec image par URL publique ou import local.
- Export WebM navigateur avec images disponibles, surimpressions et sous-titres.
- Sauvegarde automatique du dossier dans le stockage local du navigateur.
- Export JSON du dossier de production.

Le WebM actuel n’embarque pas encore de piste audio. Le contrat TTS est préparé pour brancher un fournisseur audio ultérieurement.

## Lancer en local

```bash
cd forumforge
npm install
npm run dev
```

Ouvrir ensuite `http://localhost:3000`.

Sans variables d’environnement, l’application reste fonctionnelle en mode démo.

## Variables serveur

Créer `forumforge/.env` à partir de `.env.example` :

```text
TAVILY_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
VOICE_PROVIDER=
VOICE_PROVIDER_API_KEY=
```

Les secrets ne doivent jamais être préfixés par `VITE_` ni ajoutés au dépôt.

## Déploiement Cloudflare Pages

Le workflow [`.github/workflows/deploy-forumforge.yml`](./.github/workflows/deploy-forumforge.yml) construit et déploie `forumforge/` sur le projet Cloudflare Pages `forumforge`.

Les secrets GitHub nécessaires au workflow sont :

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

Les variables applicatives `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` et `VOICE_PROVIDER_API_KEY` doivent être ajoutées dans les variables secrètes Cloudflare Pages, côté Production. Voir [`forumforge/docs/cloudflare-deployment.md`](./forumforge/docs/cloudflare-deployment.md).

## Accès

- [Racine GitHub Pages](https://abilanbalakumaran.github.io/pixel-to-code/) — redirection vers ForumForge.
- [ForumForge Cloudflare](https://forumforge.pages.dev/) — application et routes API.
