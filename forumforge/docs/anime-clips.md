# Recherche de clips anime

ForumForge peut rechercher des cuts vidéo d’une série par son tag de série Sakugabooru, puis classer localement les candidats pour chaque phrase selon les tags d’action disponibles (combat, poursuite, feu, dialogue, etc.). Cette conception s’inspire du catalogue de rushes d’[amvauto](https://github.com/AbilanBalakumaran/amvauto) ; ForumForge n’en reprend pas le code.

Sakugabooru ne fournit pas de vérification de licence de réutilisation et ses tags n’identifient généralement pas les personnages. Le classement par narration est donc indicatif : le spectateur doit prévisualiser chaque candidat. ForumForge affiche la source Sakugabooru et exige une confirmation manuelle par clip avant de l’ajouter au montage. Cette case n’est pas une preuve de droit ; l’utilisateur doit obtenir l’autorisation ou vérifier que son usage est permis.

Les fichiers sont servis au navigateur via `/api/anime-clip-media`, un proxy limité aux URLs MP4/WebM de Sakugabooru. Il relaie les requêtes `Range` nécessaires à la lecture et au rendu sur canevas, refuse les hôtes arbitraires, les types inattendus, les réponses dont la taille n’est pas vérifiable et les fichiers dépassant 100 Mo. Aucun clip n’est copié dans le dépôt ou stocké par ForumForge.

La recherche peut ne rien trouver pour une série. Les résultats sont filtrés aux vidéos non-explicites, au format paysage, d’au moins 400 px de haut et jusqu’à 100 Mo ; ces contraintes n’assurent pas une définition HD. Les scènes sans candidat restent sans clip, ou gardent leur autre visuel si l’utilisateur en avait sélectionné un.
