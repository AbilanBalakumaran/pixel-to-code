# Déploiement automatique Cloudflare Pages

Le dépôt est configuré avec le workflow `.github/workflows/deploy-forumforge.yml`. Chaque push sur `main` qui modifie `forumforge/` installe les dépendances, exécute `npm run build`, puis lance Wrangler depuis le répertoire `forumforge`. Le dossier `functions/` est ainsi présent au moment du déploiement et les Pages Functions sont envoyées avec le site.

## Première configuration Cloudflare

Créer une application Pages nommée `forumforge` avec `main` comme branche de production. Le premier déploiement peut aussi créer le projet si Wrangler le permet dans le compte, mais la création préalable dans **Workers & Pages** est recommandée pour éviter un workflow bloqué par une invite interactive.

Créer un token API Cloudflare avec la permission **Account → Cloudflare Pages → Edit**. Dans GitHub, ouvrir **Settings → Secrets and variables → Actions** et ajouter les secrets suivants :

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

Ces deux valeurs servent uniquement à GitHub Actions pour publier. Elles ne sont jamais écrites dans le dépôt.

## Secrets utilisés par l’application

Dans les variables secrètes du projet Pages, ajouter les clés lues par les Functions :

```text
TAVILY_API_KEY
GEMINI_API_KEY
GEMINI_MODEL=gemini-2.0-flash
VOICE_PROVIDER_API_KEY   # optionnel
```

Les clés Tavily et Gemini ne doivent pas être ajoutées aux secrets GitHub si elles sont uniquement nécessaires à l’exécution de l’application. Elles doivent rester dans Cloudflare Pages, côté production.

## Vérification

Après le premier push, GitHub doit afficher le workflow **Deploy ForumForge to Cloudflare Pages** dans l’onglet Actions. Une fois terminé, le déploiement est disponible sur le domaine Pages du projet `forumforge`. Le workflow ne se déclenche que lorsque les fichiers ForumForge ou sa configuration de déploiement changent.

## Sources officielles

- [Cloudflare — Use Direct Upload with continuous integration](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
- [Cloudflare — Direct Upload and Pages Functions](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Cloudflare — GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)
