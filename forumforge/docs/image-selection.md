# Sélection des images par plan

L’étape Illustrations affiche une seule image par plan. Le bouton ↻ remplace uniquement l’image de ce plan ; sa narration et les autres plans ne changent pas. Une fois la réserve parcourue, l’icône continue de faire défiler les images, sans réutiliser une image ayant échoué au chargement. L’import local reste disponible. Le champ « Anime traité » définit la série autorisée et reste distinct du titre du thème éditorial.

## Disponibilité, dans l’ordre

**Réserve intégrée.** Jujutsu Kaisen et One Piece disposent chacun de huit vraies images d’anime contrôlées visuellement et conservées dans `public/anime-images`. L’interface peut les sélectionner sans appeler de service externe, et les routes Express/Cloudflare utilisent la même réserve. Les plans neutres reçoivent des images initiales différentes. Les noms de personnages présents dans les passages permettent de prioriser certaines images. La provenance est conservée dans `public/anime-images/SOURCES.md`.

**Catalogue anime.** Pour les séries sans réserve, AniList est interrogé une seule fois par requête de storyboard, sans clé. Le navigateur tente directement l’API publique compatible CORS avant le serveur pour éviter les blocages de certains réseaux de centres de données ou Workers. Le type ANIME et l’identité exacte du titre sont vérifiés avant d’accepter les images associées à l’identifiant de la fiche. Bannières, couvertures et éventuelles vignettes de bande-annonce peuvent être proposées puis recadrées en 16:9 par l’interface. Cela ne constitue pas une galerie de captures d’épisode et certaines séries disposent de peu d’images distinctes. Les résultats sont mis en cache en mémoire une heure ; les URL acceptées sont limitées aux CDN attendus.

**Recherche complémentaire.** Si le catalogue ne suffit pas, le filtrage Tavily existant reste disponible. Il refuse les images dont la série n’est pas confirmée, les crossovers, les logos, les avatars, les photos réelles et les mangas. Les téléchargements sont limités en domaine, taille et durée. Avec `GEMINI_API_KEY`, les pixels des candidats externes sont également vérifiés ; une réponse incertaine est refusée. Sans Gemini, seules les métadonnées sont vérifiées. Aucun classement automatique n’est infaillible.

La panne d’un fournisseur ou une clé manquante n’empêche plus les séries disposant d’une réserve d’afficher leurs images. Les autres séries peuvent rester sans image si aucune source ne confirme leur identité ; aucune image d’une autre série n’est substituée silencieusement.

## Vérification

`npm test` couvre l’identité de série, les réserves et leurs vrais octets JPEG, les rotations, les erreurs de téléchargement, les fournisseurs externes simulés et l’association des images aux fiches de catalogue. `npm run build` compile le frontend. Une vérification Chromium sans interception de routes a chargé cinq vraies images de chaque réserve et testé dix-huit changements successifs. Le chargement des fichiers et de la route est également vérifié sur la version déployée.
