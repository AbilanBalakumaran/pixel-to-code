# Recherche de clips anime

ForumForge peut rechercher des cuts vidéo d’une série par son tag Sakugabooru, puis privilégier localement les plans calmes pour chaque phrase. Le classement écarte les tags de combat intense, diversifie les catégories et permet de faire tourner les propositions. Cette conception s’inspire du catalogue de rushes d’[amvauto](https://github.com/AbilanBalakumaran/amvauto) ; ForumForge n’en reprend pas le code.

Sakugabooru ne fournit pas de vérification de licence de réutilisation et ses tags n’identifient généralement pas les personnages. Le classement par narration est donc indicatif : le spectateur doit prévisualiser chaque candidat. Il n’y a plus de case répétée : le clic sur « Utiliser ce clip » ajoute le candidat choisi. Les présélections automatiques restent non confirmées. Ce clic n’est pas une preuve de droit ; l’utilisateur doit obtenir l’autorisation ou vérifier que son usage est permis.

Les fichiers sont servis au navigateur via `/api/anime-clip-media`, un proxy limité aux URLs MP4/WebM de Sakugabooru. Il relaie les requêtes `Range` nécessaires à la lecture et au rendu sur canevas, refuse les hôtes arbitraires, les types inattendus, les réponses dont la taille n’est pas vérifiable et les fichiers dépassant 100 Mo. Aucun clip n’est copié dans le dépôt ou stocké par ForumForge.

La recherche peut ne rien trouver pour une série. Les résultats sont filtrés aux vidéos non-explicites, au format paysage, d’au moins 400 px de haut et jusqu’à 100 Mo ; ces contraintes n’assurent pas une définition HD. Les scènes sans candidat restent sans clip, ou gardent leur autre visuel si l’utilisateur en avait sélectionné un.

## Diversité et ambiance

Un échantillon des pages Sakugabooru 1 à 3 pour `one_piece`, consulté le 4 décembre 2026, montre le biais du tri par popularité : parmi 295 posts MP4/WebM non-explicites, `fighting` apparaît 183 fois, contre `wind` 176 fois, `character_acting` 150 fois et `background_animation` 132 fois. Les tags se chevauchent, donc un clip avec `character_acting` ou `background_animation` peut aussi rester un combat. Le classement doit d’abord écarter les tags de combat pour l’ambiance calme, puis diversifier les catégories avant d’afficher trois candidats. [1]

La syntaxe d’exclusion `-tag` fonctionne pour une courte liste : un essai avec `-fighting -impact_frames -explosions` a retourné 20 posts sur la première page. Un essai avec 17 exclusions a échoué en HTTP 500 ; garder la requête amont courte et refaire le filtrage strict côté ForumForge. [2] [3]

Sur la première page de 100 posts avec ces trois exclusions, le filtre local basé sur les tags calmes retenus ici repère 26 candidats One Piece, distribués entre les catégories personnages, détails animés, quotidien et décors. Une recherche réelle sur les trois pages alimente un pool plus large ; son premier classement a montré que la catégorie seule ne suffit pas, car deux clips partageaient plusieurs tags concrets. La sélection compare maintenant aussi le recouvrement des tags et n’affiche pas un quasi-doublon pour remplir le troisième emplacement. Elle peut donc montrer moins de trois candidats si la variété réelle manque. [4] [5] [6]

## Référence

[1]: https://www.sakugabooru.com/post.json?tags=one_piece%20order%3Ascore&limit=100&page=1 "Sakugabooru API posts tagués One Piece"
[2]: https://www.sakugabooru.com/post.json?tags=one_piece+-fighting+-impact_frames+-explosions+order%3Ascore&limit=20&page=1 "Essai Sakugabooru avec trois exclusions"
[3]: https://www.sakugabooru.com/post.json?tags=one_piece+-fighting+-martial_arts+-weapons+-swords+-beams+-shooting+-impact_frames+-explosions+-punches+-kicking+-violence+-battle+-war+-chase+-running+-lightning+-fire+order%3Ascore&limit=30&page=1 "Essai Sakugabooru avec exclusions étendues"
[4]: https://www.sakugabooru.com/post.json?tags=one_piece+-fighting+-impact_frames+-explosions+order%3Ascore&limit=100&page=1 "Échantillon Sakugabooru filtré pour l’ambiance calme"
[5]: https://www.sakugabooru.com/post.json?tags=one_piece+-fighting+-impact_frames+-explosions+order%3Ascore&limit=100&page=2 "Deuxième page de l’échantillon Sakugabooru"
[6]: https://www.sakugabooru.com/post.json?tags=one_piece+-fighting+-impact_frames+-explosions+order%3Ascore&limit=100&page=3 "Troisième page de l’échantillon Sakugabooru"
