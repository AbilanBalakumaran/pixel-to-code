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
- `POST /api/video-clips` analyse une vidéo YouTube publique avec Gemini et renvoie jusqu’à trois passages pertinents avec `start`, `end`, `score`, `description` et `reason`. Le serveur essaie `GEMINI_VIDEO_MODEL`, puis les modèles Gemini de secours configurés.
- À l’étape **03 / Extraits vidéo**, chaque phrase dispose de son propre bouton de recherche YouTube. La requête reprend le sujet dit par la voix off, sans ajouter de terme générique « anime » ou « b-roll » ; les résultats sont choisis explicitement puis associés au plan. Une confirmation des droits et des timestamps reste requise avant le téléchargement.
- `POST /api/video-clip-search` recherche jusqu’à cinq vidéos candidates pour la phrase avec la YouTube Data API officielle. Ajoutez `YOUTUBE_API_KEY` pour activer cette recherche. Les résultats affichent un lien de source à vérifier avant de choisir.
- À l’étape **04 / Rendu final**, le récapitulatif conserve pour chaque plan la phrase narrée et le lien YouTube source avec l’intervalle utilisé. Les clips Sakugabooru ne sont plus recherchés ni affectés automatiquement ; cette source anime reste facultative.
- Sans aucune clé de génération ni le binding Cloudflare AI, l’application utilise un jeu de données de démonstration afin de rester testable.
- La voix off essaie Gemini TTS avec `GEMINI_API_KEY`, puis Cloudflare Workers AI Aura‑2, puis une voix Google Translate gratuite sans clé. Le dernier recours est best-effort et sa disponibilité dépend du service public ; le navigateur indique lorsqu’il a été utilisé.
- L’analyse utilise `gemini-3.5-flash-lite` par défaut. `GEMINI_MODEL` peut être réglé sur `gemini-3.8-flash` ou `gemini-3.5-flash-lite`.
- La route `/api/health` indique dans l’interface si Tavily, Gemini ou le fournisseur audio sont configurés.
- Sakugabooru est une source facultative de cuts vidéo du même anime. Chaque candidat est prévisualisé puis confirmé manuellement ; les droits ne sont pas vérifiés. Voir [la documentation des clips](docs/anime-clips.md).

Exemple de requête :

```bash
curl -X POST http://localhost:3000/api/video-clips \
  -H 'Content-Type: application/json' \
  -d '{"videoUrl":"https://www.youtube.com/watch?v=VIDEO_ID","sentence":"Les glaciers fondent rapidement.","durationSeconds":300}'
```

La sélection des timestamps et le téléchargement sont séparés afin de pouvoir vérifier les droits avant toute récupération de fichier.

Pour activer le téléchargement local, installez `yt-dlp` dans le serveur qui exécute Express. FFmpeg doit également être présent dans le `PATH`. Cloudflare Pages peut rechercher et analyser les URLs via les API, mais ne peut pas exécuter ces binaires système ; utilisez alors le serveur local ou un worker de traitement dédié. Les clés `YOUTUBE_API_KEY` et `GEMINI_API_KEY` doivent être ajoutées aux secrets du déploiement.

Les secrets de production doivent être injectés via les variables secrètes du fournisseur d’hébergement, notamment Cloudflare. Ne jamais créer de variable `VITE_*` pour une clé privée.

## Rendu asynchrone GitHub Actions

Le bouton **Rendre sur GitHub Actions** dépose la piste audio, les clips et le manifeste dans R2, déclenche le workflow FFmpeg via une GitHub App puis rend immédiatement la main à l’interface. Le job continue après fermeture de l’onglet ; son statut est conservé dans l’historique et la vidéo terminée est récupérée lors de la prochaine ouverture. Le rendu local reste disponible pour les clips importés et continue lorsque l’utilisateur change d’onglet, tant que le navigateur conserve la page. Pour une fermeture ou une navigation complète, utiliser le rendu GitHub Actions. La liste complète des bindings, secrets, quotas et étapes de fusion se trouve dans [`docs/async-render.md`](docs/async-render.md).

## Narration et rythme des clips

La narration est écrite pour le public, sans titres d’étapes. Le nettoyage partagé retire aussi les titres des anciens scripts (`HOOK`, `CONCLUSION`, titres Markdown, etc.), mais conserve les transitions complètes comme « In conclusion, what would you choose? ».

Chaque phrase devient un plan. Les fragments de trois mots ou moins sont rattachés à la phrase suivante, ou au plan précédent s’ils sont en fin de texte. Pour mesurer les coupes, le navigateur demande une piste TTS par groupe, avec deux requêtes simultanées maximum. Cela consomme plus de requêtes Gemini qu’une narration unique. Un compteur affiche la progression ; les phrases déjà générées sont mises en cache pendant la session, y compris après une erreur, pour éviter de les refacturer lors d’une nouvelle tentative.

Les pistes sont assemblées en WAV avec leurs durées mesurées. Le rendu suit l’horloge audio et n’étire plus cinq plans fixes : chaque phrase exige un clip vidéo et les clips distincts sont enchaînés sans boucle. Modifier le script invalide la voix et oblige à la régénérer pour conserver la synchronisation.

## Déploiement Cloudflare Pages

Définir `forumforge` comme répertoire racine du projet, `npm run build` comme commande de build et `dist` comme sortie. Le dossier `functions/api/` contient les Pages Functions qui remplacent les routes Express en production. Ajouter `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` et `OPENAI_API_KEY` dans les secrets Cloudflare Pages, et facultativement `GEMINI_MODEL` ou `GEMINI_TTS_MODEL` dans les variables Cloudflare, jamais dans Git.

## Structure

- `src/main.jsx` : interface et flux de production.
- `src/styles.css` : direction visuelle archive manga expérimentale.
- `server.js` : proxy API et mode démo.
- `functions/api/` : endpoints Cloudflare Pages sécurisés pour Tavily, Gemini, santé, voix et storyboard.
- `public/manus-routes.json` : routes déclarées.
