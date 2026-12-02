# ForumForge — plan d’implémentation

## Objectif
ForumForge propose un thème anime illustré, transforme les échanges publics associés en script français, prépare une voix off, puis assemble des illustrations horizontales en vidéo paysage avec mouvements de zoom et de dézoom. L’interface doit être compréhensible sans connaissance technique : une seule action principale est proposée à chaque étape.

## Parcours utilisateur
La page d’accueil affiche uniquement une bibliothèque de thèmes. L’utilisateur clique sur un thème et voit l’anime, son illustration et son angle. Il génère ensuite le script, l’édite si nécessaire, prévisualise la voix off, choisit les illustrations des scènes et lance le rendu final. Les sources, filtres, états fournisseurs, paramètres, historique et outils d’analyse restent des détails internes et ne sont pas exposés dans le parcours principal.

## Architecture
`server.js` et les fonctions Cloudflare conservent les appels Tavily/Gemini côté serveur et fournissent un mode démo déterministe. `src/main.jsx` contient la bibliothèque de thèmes, l’état du wizard et les handlers du script, de la voix, des images et du rendu. `src/styles.css` porte la direction noir obsidienne/jaune cyber inspirée d’anime-podcast et autoshort. Le rendu navigateur produit un WebM 16:9 via `canvas.captureStream` et MediaRecorder. Aucun secret n’est inclus dans le bundle.

## Design

### Direction retenue
Une régie éditoriale minimaliste : noir obsidienne, jaune cyber réservé aux choix et aux actions, grandes images d’anime, typographie compacte et progression en quatre étapes.

### Principes
1. Montrer immédiatement quoi faire, avec un thème illustré comme point de départ.
2. Ne présenter qu’une décision à la fois : script, voix, illustrations, vidéo.
3. Garder une identité cinématographique grâce aux vignettes 16:9 et aux mouvements Ken Burns.
4. Masquer la complexité de collecte et d’analyse sans supprimer son utilisation côté serveur.

### Mise en page et interaction
La page de thèmes utilise des cartes illustrées. Le parcours de production devient une colonne unique avec une progression Script / Voix off / Illustrations / Vidéo finale. Les actions principales sont en jaune cyber, les textes d’aide restent courts et les contrôles avancés ne sont pas affichés.

### Typographie et marque
Les titres utilisent Space Grotesk, le texte DM Sans et les métadonnées IBM Plex Mono. Le cartouche `FF/` en jaune cyber accompagne ForumForge. L’essence de marque est : « une conversation anime transformée en film paysage, simplement ».

## Ajustement des illustrations
Une seule image 16:9 est visible dans chaque carte de plan. Un bouton icône de remplacement agit uniquement sur ce plan ; les alternatives restent internes et l’import local est conservé. L’anime de production est une identité explicite, distincte du titre du thème, et reste verrouillé dans toutes les recherches. Les routes Express et Cloudflare partagent la politique de pertinence ; aucun visuel générique inter-séries ne remplace une recherche sans résultat. Les anciens visuels non attribués sont écartés à la restauration et les erreurs de chargement affichent un état vide plutôt qu’une image cassée.

## Disponibilité des illustrations
La réserve `lib/anime-library.js` et ses vrais JPEG sous `public/anime-images` fournissent immédiatement huit images de Jujutsu Kaisen et huit de One Piece, même sans API d’images. `src/scene-images.js` l’utilise directement pour éviter un écran vide en cas de panne de la route ; les routes partagent la même réserve. `lib/anilist-images.js` fournit une source secondaire sans clé, identifiée par fiche anime exacte, pour les autres séries. La recherche générale reste le dernier recours et non un prérequis. Les alternatives restent internes et la rotation est circulaire après consultation de la réserve, en excluant toujours les images cassées.
