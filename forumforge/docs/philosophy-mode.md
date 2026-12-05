# Parcours philosophie : narration, voix et plans

Le parcours concerne le mode général (`contentMode: "general"`) et les sujets de philosophie/développement personnel choisis dans le mode anime précis (`editorialTheme`). Le parcours article conserve ses réglages habituels.

## Trame de narration

La référence fournie est [Give Me 7 minutes and I'll Force You to Lock In Now](https://www.youtube.com/watch?v=WO5l2Siz8uU). Sa transcription a été consultée le 5 décembre 2026. Seule sa progression argumentative est reprise : constat adressé au spectateur, cause réelle, principe expliqué par un exemple quotidien, méthode applicable, effort et limites, puis défi ou action finale. Les formulations, exemples et voix de la référence ne sont pas copiés.

Le script reste en anglais, conformément à la langue de narration existante de ForumForge. Les consignes s’appliquent aussi aux révisions destinées à atteindre la durée demandée. Le texte est oral, direct et original, sans titre d’étape prononcé, sans promesse de résultat garanti ni incitation à l’épuisement.

## Voix grave et absence de musique

Le profil `philosophy-deep` demande un timbre masculin grave. Les quatre choix sont conservés dans le menu ; Google TTS gratuit est sélectionné par défaut à l’entrée du mode philosophie, tandis que l’utilisateur peut choisir Gemini, Cloudflare Aura-2 ou Automatique. Google TTS n’offre pas de sélecteur de voix et ne garantit donc pas le timbre grave ou masculin. Le mode Automatique utilise Gemini (Charon), puis Cloudflare Aura-2 (Zeus) si configuré ; il s’arrête si aucun moteur compatible n’est disponible, plutôt que de basculer silencieusement vers une voix générique. Le fournisseur explicitement choisi reste identique pour les phrases suivantes. Le cache inclut le profil pour ne pas récupérer une ancienne voix générique.

Le volume musical effectif est forcé à zéro, y compris lorsque des préférences ou archives indiquent un autre volume. Le rendu local ne charge, ne décode et ne connecte aucune piste d’ambiance. Les extraits sont muets. Le workflow GitHub Actions utilise déjà uniquement la voix off et ignore les pistes sonores des clips.

Les anciens projets dépourvus du profil vocal sont restaurés sans réutiliser leur ancienne voix ni leur ancien rendu dans l’éditeur. Les médias archivés ne sont pas supprimés. La narration doit être régénérée avant un nouveau montage.

## Correspondance phrase et plan

Chaque groupe de narration devient un plan synchronisé avec sa durée audio mesurée. En philosophie, les recherches restent attachées à la phrase, sans recours au titre global de la vidéo pour remplacer une recherche infructueuse. Un plan doit illustrer une action, un objet ou une situation identifiable liés au texte ; une simple ressemblance d’ambiance ou de thème n’est pas suffisante.

L’absence de passage acceptable laisse le plan sans proposition. Un timecode déduit uniquement de miniatures publiques n’est pas présenté comme un passage vérifié. Le sélecteur Sakugabooru fondé sur des tags généraux est masqué dans ce parcours. Un utilisateur peut toujours importer un extrait de son choix ; sa pertinence et ses droits restent alors à vérifier manuellement.

La recherche requiert `YOUTUBE_API_KEY`. En mode strict, l’analyse directe de la vidéo requiert Gemini (`GEMINI_API_KEY`) : les fournisseurs de secours qui ne reçoivent que des images échantillonnées ne sont pas utilisés pour prétendre vérifier un passage et son minutage. L’évaluation reste celle d’un modèle, pas une validation humaine ni une garantie indépendante.

Les clips ne sont pas transférés automatiquement à une phrase différente lorsque la voix est régénérée. Le rendu conserve la correspondance scène par scène et attend un clip pour chaque phrase.

## Vérifications

Les tests utilisent des réponses réseau et audio simulées : ils ne dépensent pas de crédit de synthèse ou d’analyse. Ils vérifient les consignes de narration, le choix du profil, l’absence de repli automatique vers une voix générique, la disponibilité explicite de Google TTS sans fausse garantie de timbre, l’absence de requête musicale quand le volume est nul, les filtres de pertinence, la restauration des projets et la non-réutilisation d’un clip sur une autre phrase.

La compilation `npm run build` passe. Les groupes ciblés voix/script/musique/archives et vidéo passent respectivement 72 et 63 tests. La suite complète donne 278 tests réussis et 13 échecs ; ces 13 échecs étaient tous présents avant les modifications et concernent les anciens modules et tests d’images. Aucun nouvel échec n’a été constaté.

Le test navigateur simulé confirme le profil grave sur 14 requêtes de phrases, le choix automatique du premier fournisseur puis sa conservation, l’exclusion d’un candidat seulement thématique et d’un candidat au minutage approximatif, ainsi que la correspondance entre chaque requête d’analyse et la phrase affichée.

La qualité acoustique d’une voix et la pertinence des sélections restent à contrôler sur une génération réelle avec les fournisseurs configurés dans le déploiement.
