# Parcours philosophie : narration, voix et plans

Le parcours concerne le mode général (`contentMode: "general"`) et les sujets de philosophie/développement personnel choisis dans le mode anime précis (`editorialTheme`). Le parcours article conserve ses réglages habituels.

## Trame de narration

La référence fournie est [Give Me 7 minutes and I'll Force You to Lock In Now](https://www.youtube.com/watch?v=WO5l2Siz8uU). Sa transcription a été consultée le 5 décembre 2026. Seule sa progression argumentative est reprise : constat adressé au spectateur, cause réelle, principe expliqué par un exemple quotidien, méthode applicable, effort et limites, puis défi ou action finale. Les formulations, exemples et voix de la référence ne sont pas copiés.

Le script reste en anglais, conformément à la langue de narration existante de ForumForge. Les consignes s’appliquent aussi aux révisions destinées à atteindre la durée demandée. Le texte est oral, direct et original, sans titre d’étape prononcé, sans promesse de résultat garanti ni incitation à l’épuisement.

## Voix et ambiance musicale

Le profil `philosophy-deep` conserve les quatre choix de moteur ; Google TTS gratuit reste sélectionné par défaut à l’entrée du mode philosophie, tandis que l’utilisateur peut choisir Gemini, Cloudflare Aura-2 ou Automatique. Google TTS n’offre pas de sélecteur de voix. Le mode Automatique utilise Gemini (Puck), puis Cloudflare Aura-2 (Zeus) si configuré ; il s’arrête si aucun moteur compatible n’est disponible, plutôt que de basculer silencieusement vers une voix générique. Puck est une voix préconstruite décrite comme « Upbeat » ; son style demande une voix masculine, chaleureuse et de registre médian, sans basses exagérées. C’est l’alternative prise en charge retenue pour se rapprocher de l’énergie demandée par l’utilisateur, sans prétendre reproduire Orbit. Les autres modes conservent Charon. Orbit est mentionné dans un [fil de la communauté d’aide Gemini au sujet de Gemini Live](https://support.google.com/gemini/thread/383886492/gemini-live-chat-orbit-voice-different?hl=en), mais n’apparaît pas parmi les 30 voix préconstruites documentées pour l’API Gemini TTS ; la présence d’un identifiant Orbit dans la bibliothèque étendue n’a pas été vérifiée pour le projet. Le fournisseur explicitement choisi reste identique pour les phrases suivantes. Le cache inclut le profil pour ne pas récupérer une ancienne voix générique.

La musique d’ambiance est de nouveau incluse sous la voix dans les vidéos philosophie. Son niveau est de 8 % par défaut et réglable de 0 à 20 % ; le morceau boucle pour couvrir toute la durée. Le rendu local et celui de GitHub Actions utilisent le même niveau et conservent les clips vidéo muets. Les anciens snapshots version 1 de philosophie, qui avaient été enregistrés à volume zéro par la règle de silence, sont migrés à 8 %. Les nouveaux snapshots conservent le choix explicite de l’utilisateur, y compris un volume zéro.

Les anciens projets dépourvus du profil vocal sont restaurés sans réutiliser leur ancienne voix ni leur ancien rendu dans l’éditeur. Les médias archivés ne sont pas supprimés. La narration doit être régénérée avant un nouveau montage.

## Correspondance phrase et plan

Chaque groupe de narration devient un plan synchronisé avec sa durée audio mesurée. Chaque clip est associé à la phrase de son plan. Les résultats Sakugabooru reposent sur des tags et ne prouvent pas à eux seuls un lien direct avec le texte ; vérifiez donc chaque extrait dans son contexte avant de le garder.

Le sélecteur Sakugabooru reste disponible dans tous les modes, y compris les parcours philosophie et général. Ses tags ne constituent ni une validation de pertinence exacte ni une vérification des droits. Les clips importés manuellement doivent également être contrôlés.

Le repérage YouTube assisté par IA a été retiré de l’interface. La sélection Sakugabooru et l’import manuel restent les options de clips ; aucune validation automatique de pertinence ou de droits n’est revendiquée.

Les clips ne sont pas transférés automatiquement à une phrase différente lorsque la voix est régénérée. Le rendu conserve la correspondance scène par scène et attend un clip pour chaque phrase.

## Vérifications

Les tests ciblés sur la politique musicale, les snapshots, le manifeste de rendu et le workflow FFmpeg passent (20 tests). `npm run build` passe. Le mixage FFmpeg avec piste bouclée, fondus et durée bornée a également été testé directement.

La suite complète compte 293 tests : 280 passent et 13 échouent dans les tests de bibliothèque et de recherche/proxy d’images (`anilist-images.test.js`, `anime-library.test.js`, `image-search.test.js` et `scene-images.test.js`). Les erreurs retournées indiquent des fournisseurs d’images non configurés ; ces tests sont hors des fichiers modifiés pour le retour de la musique.

Aucune génération audio réelle n’a été lancée ; le timbre réel de Puck reste donc à évaluer avec le modèle configuré. Orbit est mentionné dans un [fil de la communauté d’aide Gemini sur Gemini Live](https://support.google.com/gemini/thread/383886492/gemini-live-chat-orbit-voice-different?hl=en). L’[aide officielle sur le changement de voix Gemini](https://support.google.com/gemini/answer/15277943?hl=en) décrit le réglage des Gemini Apps, tandis que l’[API Gemini TTS](https://ai.google.dev/gemini-api/docs/speech-generation) documente un catalogue préconstruit distinct où Orbit n’apparaît pas. La bibliothèque étendue de l’API n’a pas été vérifiée pour le projet.
