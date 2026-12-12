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
GROQ_API_KEY              # optionnel : Groq Orpheus TTS et voix Orpheus supplémentaires
ELEVENLABS_API_KEY        # optionnel : ElevenLabs TTS et catalogue des voix du compte ; serveur uniquement
MISTRAL_API_KEY           # optionnel : Mistral Voxtral TTS (Rob, anglais US chaleureux) ; serveur uniquement
YOUTUBE_API_KEY
GEMINI_MODEL=gemini-3.6-flash
VOICE_PROVIDER_API_KEY   # optionnel
```

Les clés Tavily, Gemini et YouTube peuvent rester dans Cloudflare Pages, côté production. Si elles sont aussi ajoutées aux secrets GitHub, le workflow les resynchronise vers les Pages Functions après chaque déploiement ; `GEMINI_MODEL` peut être défini comme secret ou variable GitHub. Ne pas confondre les secrets GitHub avec les variables runtime : sans cette étape de synchronisation, une clé présente uniquement dans GitHub n’est pas visible par une Pages Function. La validation d’images remplace automatiquement `gemini-2.0-flash` et `gemini-2.0-flash-001`, désormais retirés, par `gemini-3.6-flash`; il reste recommandé de mettre à jour la valeur dans Cloudflare et dans GitHub Actions pour éviter qu’un ancien secret ne soit resynchronisé.

Pour ElevenLabs, ajouter uniquement `ELEVENLABS_API_KEY` dans les **secrets de production** du projet Cloudflare Pages. Le studio charge ensuite les voix disponibles sur le compte via l’API ElevenLabs et permet de choisir chaque voix dans le sélecteur, comme les autres moteurs. La clé reste côté serveur ; le navigateur ne reçoit que les noms, identifiants et métadonnées minimales nécessaires au choix. En mode philosophie, seules les voix indiquées comme masculines sont sélectionnables. Les appels de synthèse utilisent `eleven_multilingual_v2`.

Pour activer Mistral Voxtral, ajouter `MISTRAL_API_KEY` dans les **secrets de production** du projet Cloudflare Pages. Le fournisseur utilise `voxtral-mini-tts-3-0` et la voix Rob (`voice_485`, anglais US masculin), avec les balises de chaleur et de rythme modéré prises en charge par Voxtral. Cette sélection vise un rendu chaleureux et conversationnel dans le même esprit qu’Orbit, sans promettre une imitation exacte. Si la clé est aussi enregistrée dans GitHub Actions, lancer le workflow manuellement avec l’option de synchronisation des secrets activée pour la copier vers Pages ; sinon, le secret peut être ajouté directement dans Cloudflare. La clé n’est jamais envoyée au navigateur.

La recherche d’images n’impose pas une liste de domaines d’images ou un filtre de droits d’auteur. Elle accepte les CDN publics retournés par Tavily, puis vérifie HTTPS, redirections, type MIME, taille, dimensions et contenu animé avec Gemini. Les erreurs Tavily 408/429/5xx sont retentées une fois avant de signaler l’échec.

## Vérification

Après le premier push, GitHub doit afficher le workflow **Deploy ForumForge to Cloudflare Pages** dans l’onglet Actions. Une fois terminé, le déploiement est disponible sur le domaine Pages du projet `forumforge`. Le workflow ne se déclenche que lorsque les fichiers ForumForge ou sa configuration de déploiement changent.

## Sources officielles

- [Cloudflare — Use Direct Upload with continuous integration](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
- [Cloudflare — Direct Upload and Pages Functions](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Cloudflare — GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)
