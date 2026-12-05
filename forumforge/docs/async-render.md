# Rendu vidéo asynchrone ForumForge

Le bouton **Rendre sur GitHub Actions** crée un job dans R2, enregistre le manifeste et la piste WAV, puis appelle `workflow_dispatch` via une GitHub App. Le workflow télécharge les entrées, assemble les scènes avec FFmpeg et renvoie le MP4 à la route Pages. Le navigateur ne conserve qu’un identifiant et un token de job ; aucun jeton GitHub n’est envoyé au client.

## Cloudflare Pages

Créer un bucket R2 puis ajouter le binding Pages suivant dans `wrangler.toml` :

```toml
[[r2_buckets]]
binding = "RENDER_BUCKET"
bucket_name = "forumforge-renders"
```

Variables/secrets à configurer :

- `GITHUB_APP_ID` : identifiant numérique de la GitHub App.
- `GITHUB_APP_PRIVATE_KEY` : clé privée PEM de la GitHub App, en secret Pages. Les PEM dont les retours à la ligne sont encodés en `\\n` sont acceptés ; ne pas ajouter d’espaces ou de guillemets superflus.
- `GITHUB_APP_INSTALLATION_ID` : installation de l’App sur le dépôt privé.
- `GITHUB_REPOSITORY` : `owner/repository`.
- `GITHUB_WORKFLOW_FILE` : `forumforge-render.yml` (optionnel, cette valeur est la valeur par défaut).
- `GITHUB_VIDEO_CLIP_WORKFLOW_FILE` : `forumforge-video-clip.yml` (optionnel, valeur par défaut pour les clips YouTube).
- `GITHUB_DEFAULT_REF` : `main` (optionnel).
- `RENDER_CALLBACK_SECRET` : chaîne aléatoire longue, partagée uniquement avec le secret GitHub homonyme.
- `RENDER_MAX_JOBS_PER_DAY` : plafond préventif, par exemple `20`.
- `RENDER_MAX_STORAGE_BYTES` : plafond préventif, par exemple `8589934592`.

Les secrets existants `TAVILY_API_KEY` et `GEMINI_API_KEY` restent inchangés. Ne jamais placer une clé dans `VITE_*`, dans le manifeste client, dans `localStorage` ou dans Git.

## GitHub Actions / GitHub App

Installer une GitHub App privée sur le dépôt avec la permission **Actions: Read and write** et **Contents: Read**. Le fichier `.github/workflows/forumforge-render.yml` doit être présent sur `main` avant le premier appel réel à `workflow_dispatch`, conformément à la contrainte GitHub du projet.

Créer dans les secrets Actions :

- `FORUMFORGE_APP_URL` : URL Pages publique, par exemple `https://forumforge.pages.dev`.
- `FORUMFORGE_CALLBACK_SECRET` : exactement la même valeur que `RENDER_CALLBACK_SECRET`.

Le callback est accepté uniquement par l’en-tête `X-Render-Callback`; le token propre au job reste destiné au navigateur et aux URLs de suivi.

Si YouTube renvoie « Sign in to confirm you’re not a bot » aux adresses IP GitHub Actions, ajouter dans les secrets Actions, sans les exposer dans les logs, `YOUTUBE_COOKIES` avec un export Netscape récent des cookies YouTube. `YOUTUBE_PROXY` et `YOUTUBE_USER_AGENT` sont également acceptés en option si un proxy autorisé et son user-agent correspondant sont disponibles. Le workflow installe Deno et le solveur EJS yt-dlp automatiquement ; ces options ne contournent pas à elles seules un blocage d’adresse IP.

## Extraction de clips YouTube

Depuis le storyboard, le flux par défaut recherche des résultats Creative Commons, fait sélectionner à l’IA une fenêtre courte puis retourne les métadonnées du passage : vidéo, score, timecodes, lien YouTube positionné, aperçu `embed` borné et commande locale `yt-dlp`. L’utilisateur télécharge le passage autorisé depuis son navigateur puis utilise **Importer un clip vidéo**. Le média importé est ensuite envoyé vers R2 lors de la création du job de rendu et traité par le pipeline FFmpeg existant.

L’ancien workflow `.github/workflows/forumforge-video-clip.yml` reste disponible comme extraction cloud avancée. Il crée un job `video-clip-jobs/{jobId}/`, revalide la licence via YouTube Data API, encode un WebM VP9 puis appelle `/api/video-clips/{jobId}/result`. Il est soumis aux blocages anti-bot YouTube et nécessite, si YouTube bloque l’IP du runner, les secrets optionnels documentés ci-dessus.

Le workflow vidéo doit être disponible sur la branche de référence et ses six inputs `jobId`, `sceneId`, `youtubeUrl`, `startSeconds`, `endSeconds` et `callbackUrl` doivent rester inchangés. Le mode automatique n’accepte que les vidéos dont YouTube renvoie `status.license=creativeCommon`; les vidéos sans ce statut exigent une action manuelle et ne sont pas téléchargées automatiquement. Une licence Creative Commons déclarée par YouTube ne garantit pas que l’uploader détenait tous les droits sur le contenu ; la source demeure affichée afin que l’utilisateur puisse la vérifier.

## Déploiement contrôlé

1. Installer les dépendances puis exécuter `npm test` et `npm run build` depuis `forumforge/`.
2. Relire `git diff` et pousser la branche de fonctionnalité active.
3. Fusionner la branche vers `main` uniquement après revue. Cette fusion active le workflow sur GitHub et doit donc être explicitement approuvée.
4. Configurer les secrets Pages et Actions, puis déployer Pages avec `npm run build` et `dist` depuis `forumforge/`.
5. Tester un rendu de 20 secondes : création du job, fermeture de l’onglet, suivi depuis une nouvelle session, puis téléchargement du MP4.

Le rendu local ne s’arrête plus lorsque l’utilisateur change d’onglet : `MediaRecorder`, l’horloge audio et les clips continuent autant que le navigateur conserve la page. Une navigation complète vers une autre URL ou la fermeture définitive de l’onglet détruit le contexte local ; dans ce cas, utiliser le rendu GitHub Actions, conçu pour continuer sans la page.

Les objets R2 sont préfixés par `render-jobs/{jobId}/` pour les rendus et `video-clip-jobs/{jobId}/` pour les clips. Prévoir une règle de cycle de vie R2 pour supprimer les jobs et résultats après 24 à 72 heures. Le garde-fou applicatif bloque les créations quotidiennes et le stockage estimé, mais ne remplace pas une règle de cycle de vie ni la surveillance du quota GitHub.
