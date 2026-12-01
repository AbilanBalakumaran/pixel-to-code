# KinetiSVG Chat Studio

Webapp 100 % autonome (zéro dépendance externe, zéro étape de compilation, prête pour **GitHub Pages**) combinant un **Chatbot spécialisé en scènes SVG animées**, un **système de mémoire persistante**, et un **Studio d'aperçu Live avec Timeline & Scrubber**.

## Fonctionnalités clés

### 1. Interface Chatbot & Conversations persistantes
- **Multi-conversations** sauvegardées localement dans **IndexedDB** (avec recherche, renommage, suppression et historique complet).
- **Itération conversationnelle** : demandez des ajouts ou ajustements (*« Ajoute une onde de choc à 2.2s »*, *« Ralentis le rythme »*, *« Passe en palette nuit »*) en injectant automatiquement le SVG actuel en contexte.
- **Moteur Auto-Suffisant Haute Précision (Sans API)** :
  - Génère et modifie localement des scènes SVG `1920×1080` multi-couches en cel-shading (bordures Jali tracées par `stroke-dashoffset`, arches festonnées, halos mandala rotatifs, et 5 archétypes articulés multi-poses : Guerrier Aura Ki, Samouraï/Ronin Katana, Roi Singe sur nuage volant, Shinobi et Mage cosmique) avec chorégraphie selon les 12 principes d'animation (`steps(1, end)`, anticipation, arcs paraboliques, squash & stretch, ondes de choc, pétales/étincelles et boucles continues).
- **Compatibilité IA directe depuis le navigateur (BYOK optionnel)** :
  - **Google Gemini**, **OpenAI**, **OpenRouter**, **Anthropic Claude**, ou **Ollama local**.
  - Votre clé API reste stockée uniquement dans votre `localStorage`.
  - Bouton **« Copier Prompt Enrichi »** pour copier le prompt système + votre mémoire + vos références vers n'importe quel autre LLM, puis **« Coller SVG »** pour réintégrer le résultat.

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

## Héberger sur GitHub Pages

1. Poussez ce dossier sur votre dépôt GitHub (`main`).
2. Dans **Settings → Pages → Build and deployment**, choisissez **GitHub Actions** (le workflow [pages.yml](.github/workflows/pages.yml) est déjà inclus) ou **Deploy from a branch (`main` / `/root`)**.
3. Votre chatbot SVG sera accessible à l'adresse `https://<VOTRE_COMPTE>.github.io/<VOTRE_REPO>/`.
