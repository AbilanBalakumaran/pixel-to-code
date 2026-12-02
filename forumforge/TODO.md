# ForumForge — TODO

## Collecter des échanges publics sur un anime
- L’utilisateur peut saisir un anime, un sujet ou des mots-clés.
- L’application peut lancer une collecte côté serveur et fonctionner en mode démo si Tavily n’est pas configuré.
- Les résultats affichent titre, domaine, URL, extrait, date relative et sélection.

## Comprendre le raisonnement de la communauté
- L’application regroupe les discussions en idées, arguments, désaccords et angle éditorial.
- L’utilisateur peut passer de la collecte à l’analyse sans perdre les sources sélectionnées.
- Le mode démo reste utilisable sans secret et rend l’intention du futur branchement Gemini visible.

## Générer et relire un script vidéo
- Le script est en français et comporte accroche, contexte, développement, transitions et conclusion.
- Le texte est éditable avant toute production audio.
- Le nombre de mots et le temps de lecture estimé sont affichés.

## Prévisualiser la voix off
- Un bouton lance une prévisualisation de narration côté navigateur via Web Speech API.
- L’interface distingue la prévisualisation locale d’un futur fichier audio généré côté serveur.
- L’état de voix off apparaît dans la fiche de production.

## Préparer un montage horizontal
- Le storyboard présente des scènes horizontales avec durée, narration et visuel associé.
- Les scènes sont visibles dans l’ordre d’apparition.
- L’export comprend le script, les sources et la structure de montage.

## Configurer les intégrations sans exposer de secret
- Les clés ne sont jamais incluses dans le bundle navigateur.
- `.env.example` documente Tavily, Gemini et les options Cloudflare.
- Le serveur utilise des réponses de secours lorsque les variables ne sont pas définies.

## Livrer une base exploitable
- L’application sert `/` et `/manus-routes.json`.
- Le projet possède un script de développement et un script de build.
- La version livrée peut être reliée au dépôt GitHub `AbilanBalakumaran/pixel-to-code` sans copier de secret.
