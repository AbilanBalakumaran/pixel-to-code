# Sélection des images par plan

L’étape Illustrations affiche une seule image par plan. Le bouton ↻ remplace uniquement l’image de ce plan ; sa narration et les autres plans ne changent pas. L’import local reste disponible. Le champ « Anime traité » définit la série autorisée pour l’ensemble du storyboard et ne doit pas contenir le titre d’un thème éditorial.

Les routes Express et Cloudflare utilisent `lib/image-search.js`. Tavily fournit des candidats avec leurs descriptions ; le serveur refuse les résultats dont la série n’est pas confirmée par les métadonnées de l’image, les crossovers, les visuels verticaux, les logos, les avatars, les photos réelles et les mangas. Les images sont téléchargées sous limites de taille et de durée, depuis une liste fermée de CDN HTTPS. Les URL précédemment utilisées ou cassées sont exclues lors du remplacement.

Avec `GEMINI_API_KEY`, les pixels des candidats sont également vérifiés par Gemini. Un verdict incertain, une panne ou une série différente entraîne un refus. Sans Gemini, seule la validation stricte des métadonnées s’applique : elle n’offre pas de certitude visuelle. Aucun classement automatique n’est infaillible.

La politique privilégie l’absence d’image à une substitution par une autre série. Les titres non reconnus par le catalogue d’alias local (22 séries/familles), les CDN non autorisés, les images insuffisamment décrites ou un budget de validation épuisé peuvent donc produire un plan vide. One Piece et Jujutsu Kaisen sont reconnus. L’utilisateur peut alors réessayer ou importer son propre visuel. Aucune image générique provenant d’une autre série n’est utilisée comme secours.

## Vérification

`npm test` couvre le contrat partagé, l’identité anime, les erreurs isolées par plan, les téléchargements, la validation Gemini simulée et la sélection côté interface. `npm run build` compile le frontend. Les tests des fournisseurs sont simulés pour ne pas engager d’appels payants ; ils ne mesurent pas la précision réelle de la reconnaissance visuelle.
