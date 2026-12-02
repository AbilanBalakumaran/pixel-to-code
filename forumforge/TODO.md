# ForumForge — TODO

## Collecter des échanges publics sur un anime — livré
- L’utilisateur peut saisir un anime, un sujet ou des mots-clés.
- L’application peut lancer une collecte côté serveur et fonctionner en mode démo si Tavily n’est pas configuré.
- Les résultats affichent titre, domaine, URL, extrait, date relative et sélection.
- Les résultats peuvent être filtrés par forums, commentaires, blogs et vidéos sans perdre les sélections.

## Comprendre le raisonnement de la communauté — livré
- L’application regroupe les discussions en idées, arguments, désaccords et angle éditorial.
- L’utilisateur peut passer de la collecte à l’analyse sans perdre les sources sélectionnées.
- Le mode démo reste utilisable sans secret et rend l’intention du futur branchement Gemini visible.
- Gemini reçoit un contrat JSON contrôlé, des extraits bornés et un rappel explicite de distinguer faits et opinions.

## Générer et relire un script vidéo — livré
- Le script est en français et comporte accroche, contexte, développement, transitions et conclusion.
- Le texte est éditable avant toute production audio.
- Le nombre de mots et le temps de lecture estimé sont affichés.

## Prévisualiser la voix off — livré / fournisseur à brancher
- Un bouton lance une prévisualisation de narration côté navigateur via Web Speech API.
- L’interface distingue la prévisualisation locale d’un futur fichier audio généré côté serveur.
- L’état de voix off apparaît dans la fiche de production.
- Le WebM actuel n’embarque pas encore de piste audio ; le contrat `VOICE_PROVIDER` est préparé mais son adaptateur TTS reste à choisir.

## Préparer un montage horizontal — livré
- Le storyboard présente des scènes horizontales avec durée, narration et visuel associé.
- Les scènes sont visibles dans l’ordre d’apparition.
- L’export comprend le script, les sources et la structure de montage.
- Chaque scène accepte une URL publique ou un import d’image local, avec aperçu 16:9.
- Le rendu WebM navigateur utilise les images CORS/locales disponibles, ajoute des surimpressions et des sous-titres, puis conserve un fond de secours si une image distante est bloquée.
- La fiche de production affiche l’anime identifié, son synopsis, sa source et son visuel de couverture.
- Les scènes peuvent recevoir des visuels horizontaux publics ou importés, être réordonnées et recevoir un mouvement zoom avant, dézoom ou panoramique.
- Le rendu WebM applique le mouvement Ken Burns sélectionné à chaque scène.

## Configurer les intégrations sans exposer de secret — livré
- Les clés ne sont jamais incluses dans le bundle navigateur.
- `.env.example` documente Tavily, Gemini et les options Cloudflare.
- Le serveur utilise des réponses de secours lorsque les variables ne sont pas définies.

## Livrer une base exploitable — livré
- L’application sert `/` et `/manus-routes.json`.
- Le projet possède un script de développement et un script de build.
- La version livrée peut être reliée au dépôt GitHub `AbilanBalakumaran/pixel-to-code` sans copier de secret.
- Le projet expose la santé des fournisseurs et conserve le dossier en local pour reprendre une session sans repartir de zéro.
