# KinetiSVG Chat Studio

Webapp 100 % autonome (zéro dépendance externe, zéro étape de compilation, prête pour **GitHub Pages**) combinant un **Chatbot spécialisé en scènes SVG animées**, un **système de mémoire persistante**, et un **Studio d'aperçu Live avec Timeline & Scrubber**.

## Fonctionnalités clés

### 1. Interface Chatbot & Conversations persistantes
- **Multi-conversations** sauvegardées localement dans **IndexedDB** (avec recherche, renommage, suppression et historique complet).
- **Itération conversationnelle** : demandez des ajouts ou ajustements (*« Ajoute une onde de choc à 2.2s »*, *« Ralentis le rythme »*, *« Passe en palette nuit »*) en injectant automatiquement le SVG actuel en contexte.
- **Moteur de Réflexion IA en 3 étapes (zéro modèle préfabriqué)** :
  1. **Planification artistique** : analyse libre de n'importe quel prompt (composition, plans avant/arrière, palette exacte, `<defs>` à sculpter, chronologie CSS et contraintes).
  2. **Sculpture vectorielle haute précision** : génération complète avec cel-shading multi-couches, détails anatomiques/architecturaux et chorégraphie CSS selon les 12 principes d'animation.
  3. **Validation XML & Auto-réparation** : vérification automatique du DOM SVG et du respect des contraintes (ex. zéro `<text>` si interdit).
  - Bouton **« ✨ Détailler davantage »** pour demander à l'IA d'approfondir les ombres cel-shading, plis et micro-animations sur un SVG existant.
- **Compatibilité IA directe depuis le navigateur (BYOK)** :
  - **Google Gemini** (clé gratuite via Google AI Studio), **OpenRouter** (modèles gratuits `:free` ou Pro), **Groq**, **Anthropic Claude**, **OpenAI**, ou **Ollama local**.
  - Bouton **« Copier Prompt Enrichi »** pour exporter le prompt système + votre mémoire + les `<defs>` de référence vers n'importe quel LLM externe, puis **« Coller SVG »** pour l'animer dans le studio.

### 2. Système de Mémoire & Archive des Générations
- **Règles de style mémorisées** (pré-configurées sur la palette parchemin/terracotta/or, architecture `<defs>` + `<style>`, et les 12 principes d'animation) : modifiables, activables/désactivables et enrichies automatiquement depuis vos prompts.
- **Archive des générations** : conserve vos anciens SVG avec leurs symboles `<defs>`, permet de les **épingler en référence (`📌 Réutiliser`)** pour que le chatbot s'en inspire dans de nouvelles conversations.
- **Sauvegarde & Portabilité (`.json`)** : exportez et importez l'intégralité de vos conversations, règles mémoire et générations.

### 3. Studio Live, Timeline & Exports autonomes
- **Scrubber précis au centième de seconde** (synchronisé via Web Animations API), Play/Pause, image par image, boucle, vitesse `0.25×` à `2×`.
- **Timeline interactive**, éditeur visuel de courbes `cubic-bezier(...)`, explorateur de symboles `<defs>` et éditeur de code SVG/CSS en direct.
- **Exports** : `.svg` autonome (CSS pur sans JS), `.html` lecteur autonome, `.png` à l'instant T, et vidéo `.webm`.

## Lancer en local

```bash
python -m http.server 8080
```

Ouvrez ensuite `http://localhost:8080`.

## ForumForge — studio de production vidéo anime

Le sous-dossier [`forumforge/`](./forumforge/) contient un studio autonome qui collecte des discussions publiques, extrait les arguments, prépare un script vidéo en français, prévisualise une voix off et construit un storyboard horizontal. Les sources peuvent être filtrées, le dossier est conservé localement, et chaque scène accepte une image 16:9 par URL publique ou import local. Le rendu WebM navigateur ajoute l’image disponible, les surimpressions et les sous-titres, avec un fond de secours si une URL distante ne permet pas le rendu Canvas. Il fonctionne en mode démo sans clé API, ou utilise Tavily et Gemini côté serveur via des variables d’environnement. Les secrets de production doivent être injectés par Cloudflare Pages/Workers et ne doivent jamais être ajoutés au dépôt.

Pour le lancer :

```bash
cd forumforge
npm install
npm run dev
```

La configuration Cloudflare doit utiliser `forumforge` comme répertoire racine et `npm run build` comme commande de build, avec les variables `TAVILY_API_KEY`, `GEMINI_API_KEY` et `GEMINI_MODEL` déclarées comme secrets.

Le déploiement automatique est configuré dans [`.github/workflows/deploy-forumforge.yml`](./.github/workflows/deploy-forumforge.yml). La procédure de création du projet Pages et d’ajout des secrets GitHub est décrite dans [`forumforge/docs/cloudflare-deployment.md`](./forumforge/docs/cloudflare-deployment.md).

## Héberger sur GitHub Pages

La racine GitHub Pages redirige désormais vers ForumForge : [`https://abilanbalakumaran.github.io/pixel-to-code/`](https://abilanbalakumaran.github.io/pixel-to-code/). L’ancien studio SVG reste accessible à [`kinetisvg.html`](./kinetisvg.html) dans le même dépôt.

ForumForge complet et ses routes API sont déployés sur [Cloudflare Pages](https://forumforge.pages.dev/), car GitHub Pages ne peut pas exécuter le serveur Express ni les Pages Functions.
