# Sélection des images par plan

L’étape Illustrations affiche une seule image par plan. Le bouton ↻ remplace uniquement l’image de ce plan ; sa narration et les autres plans ne changent pas. Chaque image vient d’une recherche distante et est contrôlée contre le texte de la scène. L’import local reste disponible. Le champ « Anime traité » définit la série autorisée et reste distinct du titre du thème éditorial.

## Disponibilité, dans l’ordre

**Recherche par scène.** Il n’existe aucune réserve locale ni sélection de couverture générique. Chaque phrase produit une requête Tavily contenant l’anime, les personnages, le lieu et l’action ; l’image est téléchargée puis envoyée à Gemini Vision avec la narration complète. Elle n’est conservée que si Gemini confirme les pixels, la série et la correspondance avec la scène.

**Filtrage et refus.** Tavily refuse les images dont la série n’est pas confirmée, les crossovers, les logos, les avatars, les photos réelles et les mangas. Les téléchargements sont limités en domaine, taille et durée. Gemini Vision est obligatoire pour la route d’images : il vérifie les pixels, les personnages, le lieu et l’action de la narration ; une réponse incertaine est refusée plutôt que remplacée par une image générique.

Une panne de fournisseur ou une clé manquante laisse le plan vide et expose la raison `image_providers_not_configured` ; aucune image générique ou d’une autre série n’est substituée silencieusement.

## Vérification

`npm test` couvre l’identité de série, le filtrage Tavily, les erreurs de téléchargement, la validation Gemini et l’association des images aux narrations. `npm run build` compile le frontend.
