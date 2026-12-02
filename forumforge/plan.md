# ForumForge — plan d’implémentation

## Objectif
ForumForge transforme des échanges publics sur un anime en matière éditoriale exploitable pour une vidéo : collecte de sources, extraction des arguments, génération d’un script en français, prévisualisation de voix off et préparation d’un storyboard horizontal avec images superposées.

## Périmètre MVP
- Recherche côté serveur via Tavily si `TAVILY_API_KEY` est disponible, sinon mode démo déterministe.
- Affichage des sources avec titre, URL, extrait, domaine et sélection manuelle.
- Analyse éditoriale des idées, arguments, désaccords et raisonnements via Gemini si `GEMINI_API_KEY` est disponible, sinon résultat de démonstration.
- Génération d’un script modifiable en français avec introduction, développement, transitions et conclusion.
- Prévisualisation de voix off via Web Speech API dans le navigateur, avec contrat serveur prêt à recevoir un fournisseur audio.
- Storyboard horizontal : scènes, durées, textes de narration et images à associer.
- Export d’un dossier de production JSON téléchargeable.
- Aucun secret dans le navigateur, le dépôt ou les fichiers versionnés.

## Architecture
- `server.js` : serveur Express, proxy Tavily/Gemini, réponses de secours et service statique.
- `src/main.jsx` : application React en une page, états de collecte/analyse/script/audio/montage, interactions et export.
- `src/styles.css` : direction visuelle Studio Pro inspirée d’anime-podcast/autoshort, noir obsidienne et jaune cyber.
- `public/manus-routes.json` : déclaration de la route `/`.
- `.env.example` : variables attendues pour le déploiement Cloudflare ou autre hébergeur.

## Design

### Direction retenue
- Studio professionnel minimaliste inspiré des références anime-podcast et autoshort.

### Mouvement
Une esthétique de régie de post-production : noir obsidienne mat, cartes compactes, jaune cyber réservé aux actions et aux états actifs, avec navigation latérale et format 1920×1080 omniprésent.

### Principes
1. Faire sentir la matière des sources : citations, domaines, marqueurs et statuts restent visibles.
2. Donner la priorité au raisonnement : les arguments et tensions sont présentés avant le script.
3. Garder une sensation d’atelier : actions courtes, feedback immédiat, étapes explicites.
4. Rendre le montage concret : chaque scène associe un visuel horizontal, une durée, une narration et un mouvement Ken Burns.

### Palette
Le noir obsidienne évoque une console de production et laisse les visuels anime prendre la priorité. Le jaune cyber sert de couleur propriétaire pour les actions, les sélections et les indicateurs de rendu. Le vert reste réservé aux états système positifs.

### Mise en page
Une colonne latérale de studio regroupe Production, Sujets, Historique et Paramètres, puis le contenu principal conserve deux zones : collecte/raisonnement à gauche et fiche de production à droite. Une fiche anime est placée avant les sources pour identifier clairement le sujet de la vidéo.

### Signature
- Navigation active en jaune cyber.
- Étiquettes `SOURCE`, `ARGUMENT`, `SCÈNE` et `VOIX OFF` comme annotations de régie.
- Vignettes 16:9 et contrôles `zoom-in`, `zoom-out`, panoramique dans chaque scène.

### Interaction et animation
Les états de travail se signalent par des transitions courtes : surlignage jaune lors de la sélection, cartes qui se soulèvent légèrement au survol et aperçu vidéo avec mouvement Ken Burns. Les actions critiques restent explicites, sans animation décorative qui ralentirait l’édition.

### Typographie
- Titres : `Space Grotesk`, géométrique et compact pour une console contemporaine.
- Texte : `DM Sans`, lisible et neutre.
- Métadonnées : `IBM Plex Mono`, pour l’impression d’outil de post-production.

### Essence
**ForumForge est un studio qui transforme le raisonnement d’une communauté anime en longue vidéo paysage vérifiable.** Minimaliste, précis, cinématographique.

### Voix de marque
Les titres sont directs : « Le débat qui n’en finit pas ». Les actions sont concrètes : « Lancer la collecte », « Relire le raisonnement », « Générer la vidéo ». La microcopie rappelle toujours l’origine : « 6 sources · 3 arguments · 1 anime · 16:9 ».

### Mot-symbole
Un petit cartouche `FF/` en jaune cyber accompagne le nom ForumForge comme une marque de régie.

### Couleur propriétaire
Jaune cyber `#FACC15`, réservé aux décisions, aux contradictions, aux sélections et aux appels à l’action.
