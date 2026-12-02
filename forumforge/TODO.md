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
