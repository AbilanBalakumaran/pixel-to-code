# ForumForge — TODO

## Parcours guidé — livré
- La première page ne montre que des thèmes proposés, chacun avec une illustration liée à un anime.
- Un clic sur un thème ouvre un parcours unique et linéaire, sans sidebar, filtres, historique, paramètres ou cartes d’analyse.
- Les étapes visibles sont : Générer le script → Préparer la voix off → Choisir les illustrations → Générer la vidéo finale.

## Script et voix off — livré
- Le bouton de génération utilise la recherche publique et l’analyse côté serveur, avec un mode démo si Tavily ou Gemini ne sont pas configurés.
- Le script français reste éditable avant de continuer.
- La voix off est prévisualisable dans le navigateur via Web Speech API.
- Les secrets Tavily et Gemini restent côté serveur/Cloudflare.

## Illustrations et rendu — livré
- Les scènes affichent uniquement les illustrations horizontales liées au thème choisi.
- Chaque scène accepte un import d’image local et reçoit un mouvement de zoom/dézoom.
- Le rendu final conserve le format paysage 16:9, les sous-titres et les mouvements Ken Burns du rendu WebM navigateur.
- Une vidéo finale est lisible dans l’interface et téléchargeable.

## Limites connues
- La prévisualisation vocale navigateur n’embarque pas encore de piste audio dans le WebM ; le contrat TTS serveur est prêt.
- Une URL d’image distante peut nécessiter CORS ; l’import local reste disponible comme solution fiable.

## Illustrations ciblées — livré
- [x] Afficher une seule image par plan, sans galerie de propositions sous les cartes.
- [x] Ajouter une icône accessible pour changer uniquement l’image du plan concerné, sans modifier son texte ni les autres plans.
- [x] Utiliser le véritable anime traité, pas le titre du thème éditorial : pour One Piece, ne proposer que des images de One Piece.
- [x] Supprimer les images de secours issues d’autres séries ; si aucune image pertinente n’est trouvée, afficher un état vide explicite et conserver l’import local.
- [x] Éviter les images cassées et garder une sélection cohérente lors du remplacement d’une image ou du changement d’anime.

Vérifié : 35 tests automatisés réussis, compilation Vite réussie, parcours Chromium avec API simulées (image unique, remplacement isolé, réponse d’une autre série refusée, import local, import lent invalidé et mobile sans débordement). Les limites du filtrage et de la reconnaissance visuelle sont décrites dans `docs/image-selection.md`.
