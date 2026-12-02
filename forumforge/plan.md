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
- `src/styles.css` : direction visuelle Archive manga expérimentale.
- `public/manus-routes.json` : déclaration de la route `/`.
- `.env.example` : variables attendues pour le déploiement Cloudflare ou autre hébergeur.

## Design

### Directions explorées
- Studio nocturne — 0,06
- Archive manga expérimentale — 0,04 (choisie)
- Signal audiovisuel — 0,08

### Mouvement
Une esthétique de dossier d’archives anime et d’atelier éditorial : papier chaud, encre noire, annotations rouges et modules qui rappellent les fiches de montage sans imiter une page de manga.

### Principes
1. Faire sentir la matière des sources : citations, domaines, marqueurs et statuts restent visibles.
2. Donner la priorité au raisonnement : les arguments et tensions sont présentés avant le script.
3. Garder une sensation d’atelier : actions courtes, feedback immédiat, étapes explicites.
4. Contraster le calme de l’archive avec des accents rouges pour les décisions de production.

### Palette
Le fond crème évoque le papier d’archive et réduit la fatigue visuelle. L’encre presque noire garde une lecture éditoriale forte. Le rouge corail devient la signature des actions, des tensions et des éléments à relire.

### Mise en page
Une colonne latérale étroite pour le dossier et les étapes, puis un espace de travail principal en deux zones : matière collectée à gauche, fiche de production à droite. Les panneaux sont légèrement décalés, comme des feuilles superposées, plutôt qu’un tableau de bord parfaitement symétrique.

### Signature
- Onglets de section en capitales condensées.
- Étiquettes `SOURCE`, `ARGUMENT`, `SCÈNE` et `VOIX OFF` comme annotations de régie.
- Ligne de progression en points rouges et noirs.

### Interaction et animation
Les états de travail se signalent par des transitions courtes : pulsation discrète lors de la collecte, surlignage au survol des sources, apparition décalée des cartes et barre de progression de storyboard. Les actions critiques restent explicites, sans animation décorative qui ralentirait l’édition.

### Typographie
- Titres : `Bebas Neue`, larges, condensés, avec un léger espacement pour le ton d’affiche.
- Texte : `DM Sans`, lisible et neutre.
- Métadonnées : `IBM Plex Mono`, pour l’impression d’outil de post-production.

### Essence
**ForumForge est un établi éditorial qui transforme le bruit d’un débat anime en narration vidéo vérifiable.** Curieux, méthodique, nerveux.

### Voix de marque
Les titres sont directs : « Le débat qui n’en finit pas ». Les actions sont concrètes : « Lancer la collecte », « Relire le raisonnement », « Préparer le montage ». La microcopie rappelle toujours l’origine : « 6 sources · 3 arguments · 1 angle ».

### Mot-symbole
Un petit cartouche `FF/` en rouge, traité comme un numéro de dossier tamponné, accompagne le nom ForumForge.

### Couleur propriétaire
Rouge corail `#C94C4C`, réservé aux décisions, aux contradictions et aux appels à l’action.
