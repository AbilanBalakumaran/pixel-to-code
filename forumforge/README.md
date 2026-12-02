# ForumForge

ForumForge est un studio web qui transforme des échanges publics sur un anime en script vidéo, voix off de prévisualisation et storyboard de montage horizontal.

Le parcours commence désormais par une bibliothèque de thèmes à aborder : l’utilisateur choisit un angle, lance la collecte, relit le script puis clique sur « Générer la vidéo ». Le navigateur produit un premier cut `.webm` horizontal avec scènes, titres, progression, images 16:9 disponibles et sous-titres téléchargeables. Les scènes acceptent une URL publique compatible CORS ou un fichier image local ; le projet et ses modifications sont conservés dans le stockage local du navigateur.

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
- Sans ces clés, l’application utilise un jeu de données de démonstration afin de rester testable.
- La voix off de production passe par Gemini TTS avec `GEMINI_API_KEY` ; le modèle par défaut est `gemini-3.8-flash-tts` et `GEMINI_TTS_MODEL` peut choisir `gemini-3.8-flash-lite-tts`.
- L’analyse utilise `gemini-3.5-flash-lite` par défaut. `GEMINI_MODEL` peut être réglé sur `gemini-3.8-flash` ou `gemini-3.5-flash-lite`.
- La route `/api/health` indique dans l’interface si Tavily, Gemini ou le fournisseur audio sont configurés.

Les secrets de production doivent être injectés via les variables secrètes du fournisseur d’hébergement, notamment Cloudflare. Ne jamais créer de variable `VITE_*` pour une clé privée.

## Déploiement Cloudflare Pages

Définir `forumforge` comme répertoire racine du projet, `npm run build` comme commande de build et `dist` comme sortie. Le dossier `functions/api/` contient les Pages Functions qui remplacent les routes Express en production. Ajouter `TAVILY_API_KEY`, `GEMINI_API_KEY`, et facultativement `GEMINI_MODEL` ou `GEMINI_TTS_MODEL` dans les secrets/variables Cloudflare, jamais dans Git.

## Structure

- `src/main.jsx` : interface et flux de production.
- `src/styles.css` : direction visuelle archive manga expérimentale.
- `server.js` : proxy API et mode démo.
- `functions/api/` : endpoints Cloudflare Pages sécurisés pour Tavily, Gemini, santé, voix et storyboard.
- `public/manus-routes.json` : routes déclarées.
