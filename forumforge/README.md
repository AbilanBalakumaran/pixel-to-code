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
- À l’étape **03 / Extraits vidéo**, choisissez Sakugabooru ou importez vos propres clips. Le repérage YouTube assisté par IA et son panneau de suggestions ne sont plus proposés dans l’interface.
- À l’étape **04 / Rendu final**, le récapitulatif conserve la correspondance entre chaque phrase et le clip attaché à son plan.
- Sans aucune clé de génération ni le binding Cloudflare AI, l’application utilise un jeu de données de démonstration afin de rester testable.
- La voix off essaie Gemini TTS avec `GEMINI_API_KEY`, puis Cloudflare Workers AI Aura‑2, puis une voix Google Translate gratuite sans clé. Le dernier recours est best-effort et sa disponibilité dépend du service public ; le navigateur indique lorsqu’il a été utilisé.
- L’analyse utilise `gemini-3.5-flash-lite` par défaut. `GEMINI_MODEL` peut être réglé sur `gemini-3.8-flash` ou `gemini-3.5-flash-lite`.
- La route `/api/health` indique dans l’interface si Tavily, Gemini ou le fournisseur audio sont configurés.
- Sakugabooru est disponible dans tous les modes : les clips sont recherchés et prévisualisés, puis affectés aux plans vides ou choisis manuellement. En mode général, la recherche peut couvrir plusieurs anime. Les droits de réutilisation ne sont pas vérifiés ; voir [la documentation des clips](docs/anime-clips.md).

Pour le traitement local, installez FFmpeg sur votre ordinateur. Pour le rendu GitHub Actions, configurez les bindings et secrets listés dans [`docs/async-render.md`](docs/async-render.md).

Les secrets de production doivent être injectés via les variables secrètes du fournisseur d’hébergement, notamment Cloudflare. Ne jamais créer de variable `VITE_*` pour une clé privée.

## Rendu asynchrone GitHub Actions

Le bouton **Rendre sur GitHub Actions** dépose la piste audio, les clips et le manifeste dans R2, déclenche le workflow FFmpeg via une GitHub App puis rend immédiatement la main à l’interface. Le job continue après fermeture de l’onglet ; son statut est conservé dans l’historique et la vidéo terminée est récupérée lors de la prochaine ouverture. Le rendu local reste disponible pour les clips importés et continue lorsque l’utilisateur change d’onglet, tant que le navigateur conserve la page. Pour une fermeture ou une navigation complète, utiliser le rendu GitHub Actions. La liste complète des bindings, secrets, quotas et étapes de fusion se trouve dans [`docs/async-render.md`](docs/async-render.md).

## Narration et rythme des clips

La narration est écrite pour le public, sans titres d’étapes. Le nettoyage partagé retire aussi les titres des anciens scripts (`HOOK`, `CONCLUSION`, titres Markdown, etc.), mais conserve les transitions complètes comme « In conclusion, what would you choose? ».

Chaque phrase devient un plan. Les fragments de trois mots ou moins sont rattachés à la phrase suivante, ou au plan précédent s’ils sont en fin de texte. Pour mesurer les coupes, le navigateur demande une piste TTS par groupe, avec deux requêtes simultanées maximum. Cela consomme plus de requêtes Gemini qu’une narration unique. Un compteur affiche la progression ; les phrases déjà générées sont mises en cache pendant la session, y compris après une erreur, pour éviter de les refacturer lors d’une nouvelle tentative.

Les pistes sont assemblées en WAV avec leurs durées mesurées. Le rendu suit l’horloge audio et n’étire plus cinq plans fixes : chaque phrase exige un clip vidéo et les clips distincts sont enchaînés sans boucle. Modifier le script invalide la voix et oblige à la régénérer pour conserver la synchronisation.

## Philosophie et développement personnel

Le mode général et les sujets de réflexion du mode anime précis utilisent une narration originale en six temps : constat, cause, principe expliqué par un exemple, méthode concrète, effort et limites, puis action finale. Le script reste en anglais. Google TTS gratuit est le choix par défaut en philosophie ; le mode Automatique utilise Gemini Puck puis Cloudflare Aura-2 Zeus sans repli silencieux vers une voix générique. Gemini utilise la voix préconstruite Puck (« Upbeat ») avec un registre masculin médian demandé, sans basses exagérées ; les autres modes conservent Charon. Orbit n’apparaît pas parmi les voix préconstruites de l’API TTS ; Puck est choisi comme alternative prise en charge, avec une énergie plus vive et un registre moins grave. Le fournisseur choisi sur la première phrase est conservé pour toute la narration.

Les vidéos philosophie réintègrent la musique d’ambiance sous la voix, à 8 % par défaut et réglable jusqu’à 20 %. La piste boucle si nécessaire dans les rendus locaux et GitHub Actions ; le volume zéro reste disponible. Les anciens projets philosophie jusque-là forcés au silence récupèrent le niveau par défaut de 8 %. Sakugabooru reste disponible dans tous les modes, mais ses tags ne garantissent pas à eux seuls un lien exact avec la phrase ; les clips importés et les droits restent à vérifier par l’utilisateur. Voir [le fonctionnement détaillé du parcours philosophie](docs/philosophy-mode.md).

## Déploiement Cloudflare Pages

Définir `forumforge` comme répertoire racine du projet, `npm run build` comme commande de build et `dist` comme sortie. Le dossier `functions/api/` contient les Pages Functions qui remplacent les routes Express en production. Ajouter notamment `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` et `OPENAI_API_KEY` dans les secrets Cloudflare Pages, et les secrets R2/GitHub App décrits dans [`docs/async-render.md`](docs/async-render.md), jamais dans Git.

## Structure

- `src/main.jsx` : interface et flux de production.
- `src/styles.css` : direction visuelle archive manga expérimentale.
- `server.js` : proxy API et mode démo.
- `functions/api/` : endpoints Cloudflare Pages sécurisés pour Tavily, Gemini, santé, voix et storyboard.
- `public/manus-routes.json` : routes déclarées.
