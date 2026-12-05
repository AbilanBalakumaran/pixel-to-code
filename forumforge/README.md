# ForumForge

ForumForge est un studio web qui transforme des échanges publics sur un anime en script vidéo, voix off et montage horizontal.

L’utilisateur choisit un anime et un article, relit le script, génère la narration puis exporte une vidéo horizontale à partir de clips vidéo muets. Les images de secours, la recherche d’images et les miniatures ne font plus partie du pipeline de rendu final. Le script et l’état de production restent conservés dans le stockage local du navigateur ; la voix off doit être régénérée après un rechargement.

## Démarrage

```bash
npm install
cp .env.example .env
npm run dev
```

Ouvrir `http://localhost:3000`.

## Intégrations

- `TAVILY_API_KEY` active la collecte réelle des résultats web côté serveur.
- `GEMINI_API_KEY` active la génération d’analyse côté serveur.
- La génération essaie Gemini, puis Groq (`GROQ_API_KEY`), OpenAI (`OPENAI_API_KEY`) et enfin Cloudflare Workers AI (`AI` binding). Les fournisseurs indisponibles, en erreur ou trop lents sont ignorés; le script reste soumis aux mêmes validations de JSON, durée minimale et répétitions.
- `POST /api/video-clips/analyze` analyse une vidéo YouTube avec Gemini et renvoie jusqu’à trois passages pertinents avec `start`, `end`, `score`, `description` et `reason`. Le serveur essaie `GEMINI_VIDEO_MODEL`, puis les modèles Gemini de secours configurés. Si Gemini échoue, dépasse son quota ou renvoie un résultat vide, le serveur bascule vers Groq Vision via `GROQ_API_KEY` (`GROQ_VIDEO_MODEL=qwen/qwen3.8-27b` par défaut), puis OpenAI et enfin xAI si `XAI_API_KEY` est configurée. Quand YouTube ne fournit pas de storyboard détaillé, les fournisseurs de secours analysent quatre miniatures publiques avec des positions temporelles approximatives.
- À l’étape **03 / Extraits vidéo**, **Repérer les passages YouTube** recherche par phrase sur YouTube en Creative Commons et analyse les candidats. Chaque scène affiche le meilleur passage avec son score, son timecode, un lien YouTube positionné, un aperçu borné et une commande locale `yt-dlp`. Téléchargez ensuite uniquement le passage voulu puis utilisez **Importer un clip vidéo** ; aucun téléchargement YouTube cloud n’est lancé par défaut.
- Le flux automatique revérifie la licence Creative Commons avec YouTube avant extraction. Cela ne garantit pas que la personne qui a publié la vidéo détenait tous les droits sur son contenu ; les sources restent visibles pour contrôle. Les vidéos non Creative Commons ne sont jamais téléchargées par le flux automatique.
- `POST /api/video-clip-search` recherche jusqu’à cinq vidéos candidates pour la phrase avec la YouTube Data API officielle. Ajoutez `YOUTUBE_API_KEY` pour activer cette recherche. L’analyse et la sélection automatique requièrent aussi `GEMINI_API_KEY`.
- À l’étape **04 / Rendu final**, le récapitulatif conserve pour chaque plan la phrase narrée et le lien YouTube source avec l’intervalle utilisé. Les clips Sakugabooru ne sont plus recherchés ni affectés automatiquement ; cette source anime reste facultative.
- Sans aucune clé de génération ni le binding Cloudflare AI, l’application utilise un jeu de données de démonstration afin de rester testable.
- La voix off essaie Gemini TTS avec `GEMINI_API_KEY`, puis Cloudflare Workers AI Aura‑2, puis une voix Google Translate gratuite sans clé. Le dernier recours est best-effort et sa disponibilité dépend du service public ; le navigateur indique lorsqu’il a été utilisé.
- L’analyse utilise `gemini-3.5-flash-lite` par défaut. `GEMINI_MODEL` peut être réglé sur `gemini-3.8-flash` ou `gemini-3.5-flash-lite`.
- La route `/api/health` indique dans l’interface si Tavily, Gemini ou le fournisseur audio sont configurés.
- Sakugabooru est une source facultative de cuts vidéo du même anime. Chaque candidat est prévisualisé puis confirmé manuellement ; les droits ne sont pas vérifiés. Voir [la documentation des clips](docs/anime-clips.md).

Exemple de requête :

```bash
curl -X POST http://localhost:3000/api/video-clips/analyze \
  -H 'Content-Type: application/json' \
  -d '{"videoUrl":"https://www.youtube.com/watch?v=VIDEO_ID","sentence":"Les glaciers fondent rapidement.","durationSeconds":300}'
```

Le flux gratuit ne requiert ni proxy ni runner spécial : YouTube sert uniquement à la recherche, aux miniatures et à l’aperçu ; l’utilisateur garde le contrôle du téléchargement. Si aucun passage pertinent ou licencié n’est trouvé, le plan reste vide et le rendu attend un clip ou un import.

Pour le traitement local, installez `yt-dlp` et FFmpeg sur votre ordinateur. L’extraction cloud reste disponible comme option avancée ; configurez alors les bindings et secrets listés dans [`docs/async-render.md`](docs/async-render.md). Les clés `YOUTUBE_API_KEY` et `GEMINI_API_KEY` doivent être ajoutées aux secrets du déploiement.

Les secrets de production doivent être injectés via les variables secrètes du fournisseur d’hébergement, notamment Cloudflare. Ne jamais créer de variable `VITE_*` pour une clé privée.

## Rendu asynchrone GitHub Actions

Le bouton **Rendre sur GitHub Actions** dépose la piste audio, les clips et le manifeste dans R2, déclenche le workflow FFmpeg via une GitHub App puis rend immédiatement la main à l’interface. Le job continue après fermeture de l’onglet ; son statut est conservé dans l’historique et la vidéo terminée est récupérée lors de la prochaine ouverture. Le rendu local reste disponible pour les clips importés et continue lorsque l’utilisateur change d’onglet, tant que le navigateur conserve la page. Pour une fermeture ou une navigation complète, utiliser le rendu GitHub Actions. La liste complète des bindings, secrets, quotas et étapes de fusion se trouve dans [`docs/async-render.md`](docs/async-render.md).

## Narration et rythme des clips

La narration est écrite pour le public, sans titres d’étapes. Le nettoyage partagé retire aussi les titres des anciens scripts (`HOOK`, `CONCLUSION`, titres Markdown, etc.), mais conserve les transitions complètes comme « In conclusion, what would you choose? ».

Chaque phrase devient un plan. Les fragments de trois mots ou moins sont rattachés à la phrase suivante, ou au plan précédent s’ils sont en fin de texte. Pour mesurer les coupes, le navigateur demande une piste TTS par groupe, avec deux requêtes simultanées maximum. Cela consomme plus de requêtes Gemini qu’une narration unique. Un compteur affiche la progression ; les phrases déjà générées sont mises en cache pendant la session, y compris après une erreur, pour éviter de les refacturer lors d’une nouvelle tentative.

Les pistes sont assemblées en WAV avec leurs durées mesurées. Le rendu suit l’horloge audio et n’étire plus cinq plans fixes : chaque phrase exige un clip vidéo et les clips distincts sont enchaînés sans boucle. Modifier le script invalide la voix et oblige à la régénérer pour conserver la synchronisation.

## Philosophie et développement personnel

Le mode général et les sujets de réflexion du mode anime précis utilisent une narration originale en six temps : constat, cause, principe expliqué par un exemple, méthode concrète, effort et limites, puis action finale. Le script reste en anglais. La voix masculine grave utilise Gemini Charon ou Cloudflare Aura-2 Zeus ; aucun repli silencieux vers la voix Google générique n’est accepté. Le fournisseur choisi sur la première phrase est conservé pour toute la narration.

La musique est désactivée avant tout chargement ou mixage, même si une ancienne préférence indiquait un volume positif. Les propositions de plans sont vérifiées contre chaque phrase narrée et non contre une simple ambiance. Un passage non vérifiable ou insuffisamment lié au texte laisse le plan vide. Les imports manuels restent à contrôler par l’utilisateur. Voir [le fonctionnement détaillé du parcours philosophie](docs/philosophy-mode.md).

## Déploiement Cloudflare Pages

Définir `forumforge` comme répertoire racine du projet, `npm run build` comme commande de build et `dist` comme sortie. Le dossier `functions/api/` contient les Pages Functions qui remplacent les routes Express en production. Ajouter notamment `TAVILY_API_KEY`, `GEMINI_API_KEY`, `YOUTUBE_API_KEY`, `GROQ_API_KEY` et `OPENAI_API_KEY` dans les secrets Cloudflare Pages, et les secrets R2/GitHub App décrits dans [`docs/async-render.md`](docs/async-render.md), jamais dans Git.

## Structure

- `src/main.jsx` : interface et flux de production.
- `src/styles.css` : direction visuelle archive manga expérimentale.
- `server.js` : proxy API et mode démo.
- `functions/api/` : endpoints Cloudflare Pages sécurisés pour Tavily, Gemini, santé, voix et storyboard.
- `public/manus-routes.json` : routes déclarées.
