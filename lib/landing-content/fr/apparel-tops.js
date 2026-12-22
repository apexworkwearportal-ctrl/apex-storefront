// Texte guide + FAQ (fr-CA) : vêtements, département Hauts. Mêmes clés que ../apparel-tops.js.
const DECO_FAQ = { q: "Quelle méthode de décoration dois-je choisir?", a: "L'impression DTF convient aux designs en couleurs et aux petites quantités, sans minimum. La sérigraphie offre le meilleur rapport qualité-prix pour les commandes de 25 pièces et plus avec 1 à 4 couleurs d'encre. La broderie (10 pièces et plus) donne un fini brodé haut de gamme, idéal pour les logos sur les polos, les manteaux et les casquettes." };
const PREVIEW_FAQ = { q: "Puis-je voir mon logo sur le vêtement avant de commander?", a: "Oui. Notre studio de design vous permet de téléverser votre logo, de le placer à l'avant, au dos ou les deux, de le redimensionner et de le prévisualiser à l'échelle sur la couleur choisie avant de l'ajouter au panier." };

const TOPS = {
  tops: {
    sections: [
      { h: "Des hauts personnalisés avec votre logo", p: [
        "Les hauts sont la base de toute garde-robe à votre image. Les t-shirts pour les événements et les cadeaux promotionnels, les kangourous pour les équipes et les écoles, les polos pour les uniformes du personnel, les chandails à quart de zip pour les cadeaux d'entreprise et les chemises habillées pour les équipes à l'accueil portent tous votre logo partout où ils vont. Notre département Hauts réunit ces catégories pour que vous puissiez habiller toute une organisation au même endroit, avec des couleurs et une image de marque cohérentes sur chaque vêtement.",
        "Chaque haut peut être personnalisé dans notre studio de design en ligne. Choisissez un modèle et une couleur, téléversez votre logo, placez-le à l'avant, au dos ou les deux, et voyez un aperçu à l'échelle avant de commander. Choisissez ensuite vos tailles et vos quantités : le prix par pièce se met à jour instantanément et baisse à mesure que la quantité augmente. Nous décorons à Mississauga, en Ontario, et livrons partout au Canada.",
      ] },
      { h: "Ce que vous trouverez dans Hauts", list: [
        "T-shirts : manches courtes, manches longues et camisoles pour les événements, les équipes, les uniformes et la marchandise",
        "Cotons ouatés et molleton : cotons ouatés à col rond, kangourous et molleton à zip pour le temps frais et les tenues d'équipe",
        "Polos et tricots : polos, chandails en tricot à quart de zip et chandails pour des uniformes professionnels",
        "Hauts de sport : t-shirts techniques et hauts à évacuation de l'humidité pour le sport et la mise en forme",
        "Chemises tissées : chemises habillées et chemises de pêche pour une allure soignée ou plein air",
      ], p: [] },
      { h: "Trois façons de décorer", p: [
        "Nous offrons trois méthodes de décoration pour que vous puissiez choisir le bon look et le bon budget pour chaque commande. L'impression DTF (transfert direct sur film) reproduit les logos et les photos en couleurs avec beaucoup de détails et n'a pas de minimum : vous pouvez donc commander une seule pièce. La sérigraphie est le choix classique pour les grosses commandes de 25 pièces et plus avec une à quatre couleurs d'encre; elle donne des impressions vives et durables à un prix par pièce plus bas. La broderie coud votre logo dans le tissu pour un fini haut de gamme et durable, à partir de 10 pièces.",
        "À titre indicatif, choisissez le DTF pour les petits tirages et les designs colorés, la sérigraphie pour les grosses commandes d'événements et d'équipes avec des logos simples, et la broderie pour les polos, les chandails à quart de zip et les uniformes où une allure professionnelle compte le plus.",
      ] },
      { h: "Choisir le bon haut", p: [
        "Pensez à qui le portera et où. Les t-shirts d'événements et promotionnels doivent être confortables et abordables : un t-shirt classique en coton ou en mélange de coton est un excellent choix. Les uniformes du personnel gagnent à être des polos ou des chemises tissées qui gardent leur forme lavage après lavage. Les équipes actives et en plein air ont besoin de tissus techniques qui évacuent l'humidité. Pour les saisons plus fraîches, les kangourous et les cotons ouatés à col rond sont toujours populaires, et ils font d'excellents articles de marchandise et cadeaux.",
        "Vérifiez le tissu, la coupe et la gamme de tailles sur chaque page produit. Beaucoup de modèles sont offerts en coupes unisexes, pour femmes et pour jeunes, pour que vous puissiez habiller tout le monde de façon assortie.",
      ] },
      { h: "Prix de volume pour les équipes et les entreprises", p: [
        "Nos prix récompensent les plus grosses commandes. Le prix par pièce baisse automatiquement à mesure que votre quantité totale augmente, et vous pouvez combiner les tailles dans une même couleur. Que vous ayez besoin d'un seul échantillon, de 25 chandails pour une équipe ou de centaines de t-shirts pour un événement, le prix affiché dans le studio de design est le prix que vous payez, et les frais de préparation éventuels sont clairement indiqués avant de passer à la caisse.",
      ] },
      { h: "Commencez votre design", p: [
        "Parcourez les catégories ci-dessus ou faites défiler tous les hauts, ouvrez un produit et commencez votre design. Si vous avez besoin d'aide pour choisir un modèle, une méthode de décoration ou une quantité, notre équipe se fera un plaisir de vous aider par téléphone ou par courriel.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Y a-t-il une commande minimum pour les hauts personnalisés?", a: "L'impression DTF n'a pas de minimum : vous pouvez commander une seule pièce. La sérigraphie commence à 25 pièces et la broderie à 10 pièces." },
      { q: "Puis-je combiner plusieurs tailles dans une commande?", a: "Oui. Choisissez la quantité de chaque taille dans le studio de design. Toutes les tailles d'une même couleur comptent dans votre prix de volume." },
      { q: "Où vos vêtements sont-ils décorés?", a: "Nous décorons à Mississauga, en Ontario, et livrons les vêtements personnalisés partout au Canada." },
    ],
  },

  "t-shirts": {
    sections: [
      { h: "T-shirts personnalisés imprimés avec votre logo", p: [
        "Le t-shirt est le vêtement personnalisé le plus populaire, et pour cause. Il est confortable, abordable, offert dans des dizaines de couleurs et de tailles, et il donne à votre logo une grande surface bien visible. Les entreprises utilisent les t-shirts personnalisés comme uniformes et cadeaux promotionnels, les écoles et les équipes pour leurs vêtements d'esprit d'équipe, les organisateurs d'événements pour les bénévoles et les participants, et les marques les vendent comme marchandise.",
        "Dans notre studio de design, vous pouvez choisir un modèle de t-shirt et une couleur, téléverser votre logo, le placer à l'avant, au dos ou les deux et le prévisualiser à l'échelle. Choisissez vos tailles et vos quantités, et le prix par t-shirt se met à jour instantanément. Nous décorons les t-shirts à Mississauga, en Ontario, et livrons partout au Canada.",
      ] },
      { h: "Modèles de t-shirts", list: [
        "Manches courtes : le t-shirt classique pour les événements, les équipes, les uniformes et la marchandise",
        "Manches longues : une couverture supplémentaire pour le temps frais, le travail extérieur et la protection solaire",
        "Camisoles : des hauts sans manches pour les événements d'été, les gyms et les équipes sportives",
      ], p: [
        "Dans chaque modèle, vous trouverez différents tissus et coupes, du coton épais au coton peigné doux et aux mélanges coton-polyester, en coupes unisexes, pour femmes et pour jeunes.",
      ] },
      { h: "Options d'impression pour les t-shirts", p: [
        "L'impression DTF est idéale pour les logos en couleurs, les photos et les dégradés, et elle n'a pas de minimum, ce qui la rend parfaite pour les échantillons, les petites équipes et les designs uniques. La sérigraphie est l'option la plus économique pour les tirages de 25 t-shirts et plus avec une à quatre couleurs d'encre; le coût de préparation est réparti sur la commande et les impressions sont vives et durables. La broderie est aussi offerte sur plusieurs t-shirts pour un logo discret et haut de gamme sur la poitrine.",
        "Pour la plupart des t-shirts d'événements et d'équipes avec un logo simple, la sérigraphie offre le meilleur prix par pièce. Pour les designs colorés ou les petites quantités, choisissez le DTF.",
      ] },
      { h: "Choisir le tissu et la coupe", p: [
        "Les t-shirts 100 % coton sont doux et respirants, et l'impression y est superbe. Les mélanges coton-polyester résistent au rétrécissement et aux faux plis, et sont souvent plus doux et plus légers. Les t-shirts en coton épais sont durables et haut de gamme, alors que les t-shirts plus légers en coton peigné ont une coupe moderne et mode. Si vous commandez pour un groupe varié, une coupe classique unisexe est le choix le plus sûr, avec des coupes pour femmes et pour jeunes offertes pour plusieurs modèles.",
        "Consultez le guide des tailles sur chaque page produit et commandez un éventail de tailles. En règle générale, la plupart des groupes d'adultes ont besoin de plus de tailles M, L et XL que des autres tailles.",
      ] },
      { h: "Usages populaires", p: [
        "Les courses de bienfaisance, les événements d'entreprise, les réunions de famille, les ligues sportives, les clubs scolaires, les groupes paroissiaux, les équipes de construction, les restaurants et le personnel de commerces comptent tous sur les t-shirts personnalisés. Les marques et les créateurs utilisent les t-shirts comme marchandise, et les entreprises les donnent dans les salons professionnels et les événements communautaires pour transformer leurs clients en publicités ambulantes. Comme les t-shirts sont peu coûteux et très portés, ils offrent une excellente valeur comme produits promotionnels.",
      ] },
      { h: "Commandez vos t-shirts personnalisés", p: [
        "Parcourez les manches courtes, les manches longues et les camisoles ci-dessus ou faites défiler tous les t-shirts, ouvrez un modèle et commencez votre design. Le prix par t-shirt baisse à mesure que la quantité augmente. Besoin d'aide? Communiquez avec notre équipe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la façon la moins chère d'imprimer des t-shirts en grande quantité?", a: "La sérigraphie est habituellement la plus économique pour 25 t-shirts et plus avec un logo simple de 1 à 4 couleurs. Le prix par t-shirt baisse à mesure que la quantité augmente." },
      { q: "Puis-je commander un seul t-shirt personnalisé?", a: "Oui. L'impression DTF n'a pas de minimum : vous pouvez commander un seul t-shirt ou un échantillon avant une plus grosse commande." },
      { q: "L'impression résistera-t-elle au lavage?", a: "Les impressions DTF, la sérigraphie et la broderie sont toutes durables. Lavez à l'envers à l'eau froide et évitez la chaleur élevée de la sécheuse pour garder vos impressions belles." },
    ],
  },

  "short-sleeves": {
    sections: [
      { h: "T-shirts à manches courtes personnalisés", p: [
        "Le t-shirt à manches courtes est le choix par excellence en vêtements personnalisés. Il convient à presque toutes les occasions, des événements d'entreprise et des salons professionnels aux équipes sportives, aux clubs scolaires, aux courses de bienfaisance, aux réunions de famille et aux uniformes du personnel. Un t-shirt bien ajusté avec un logo net est assez confortable pour être porté tous les jours, ce qui veut dire que votre marque est vue encore et encore.",
        "Choisissez un modèle et une couleur, téléversez votre logo et placez-le à l'avant, au dos ou les deux dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Tissus et coupes", p: [
        "Les t-shirts à manches courtes sont offerts dans une gamme de tissus. Le coton épais classique est durable et abordable, idéal pour le travail et les événements. Le coton peigné doux est plus lisse et plus léger, avec un look plus moderne. Les mélanges coton-polyester gardent leur forme, résistent au rétrécissement et sont souvent très doux. Les mélanges triples tombent bien et sont populaires pour la marchandise mode.",
        "Les coupes vont des coupes unisexes classiques aux coupes modernes plus ajustées, plus des tailles pour femmes et pour jeunes dans plusieurs modèles. Si vous habillez un groupe mixte, un t-shirt unisexe garde tout le monde dans le même design.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos en couleurs, photos et dégradés, sans commande minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs d'encre, le meilleur rapport qualité-prix pour les grosses commandes",
        "Broderie : 10 pièces et plus, un logo brodé pour une allure haut de gamme et professionnelle",
      ], p: [
        "Les logos sur la poitrine, les designs pleine largeur à l'avant et les grandes impressions au dos sont tous populaires. Un petit logo à l'avant avec un plus grand design au dos est une disposition classique pour les événements et le personnel.",
      ] },
      { h: "Conseils pour un t-shirt réussi", p: [
        "Gardez un design simple et audacieux, surtout en sérigraphie, où moins de couleurs veut dire un prix plus bas. Assurez-vous que votre fichier de logo est en haute résolution ou vectoriel pour une impression nette. Choisissez la couleur du t-shirt avec soin : des t-shirts foncés avec une impression blanche ou vive, et des t-shirts pâles avec une impression foncée, donnent le meilleur contraste. Notre studio de design montre votre logo sur la vraie couleur du t-shirt, pour que vous puissiez comparer les options avant d'acheter.",
        "Commandez un éventail de tailles selon votre groupe. Pour les adultes, les tailles M, L et XL sont habituellement les plus populaires, mais il vaut la peine de sonder votre équipe d'abord.",
      ] },
      { h: "Usages populaires", p: [
        "Les t-shirts à manches courtes sont parfaits pour les bénévoles et le personnel lors d'événements, les uniformes d'équipe, les vêtements d'esprit d'équipe des écoles et des clubs, la marchandise de marque, les cadeaux dans les salons et les promotions, et les tenues de travail décontractées dans les restaurants, les commerces et les métiers. Comme ils sont peu coûteux et très portés, ils sont l'un des produits promotionnels les plus rentables qui soient.",
      ] },
      { h: "Commencez votre design", p: [
        "Parcourez les t-shirts à manches courtes ci-dessus, ouvrez un modèle et commencez votre design. Le prix par t-shirt baisse à mesure que la quantité augmente, et notre équipe est là pour répondre à vos questions.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quel t-shirt à manches courtes est le meilleur pour les événements?", a: "Un t-shirt unisexe classique en coton ou en mélange de coton est confortable, abordable et offert dans beaucoup de couleurs et de tailles, ce qui le rend idéal pour les événements." },
      { q: "Avez-vous des tailles pour femmes et pour jeunes?", a: "Beaucoup de modèles sont offerts en coupes pour femmes et pour jeunes. Vérifiez les options de tailles sur chaque page produit." },
      { q: "Puis-je imprimer à l'avant et au dos?", a: "Oui. Placez votre logo à l'avant, au dos ou les deux dans le studio de design, et le prix se met à jour automatiquement." },
    ],
  },

  "long-sleeves": {
    sections: [
      { h: "T-shirts à manches longues personnalisés", p: [
        "Les t-shirts à manches longues offrent le confort d'un t-shirt avec une couverture supplémentaire. Ils sont idéaux pour les événements du printemps et de l'automne, les matins frais sur les chantiers, les équipes extérieures qui ont besoin de protection solaire et tous ceux qui veulent une pièce polyvalente à superposer. Un t-shirt à manches longues vous donne aussi plus d'espace de décoration, y compris l'option d'un design sur la manche.",
        "Dans notre studio de design, vous pouvez choisir un modèle à manches longues et une couleur, téléverser votre logo, le placer à l'avant, au dos ou les deux et le prévisualiser à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Pourquoi choisir les manches longues?", p: [
        "Les manches longues prolongent la saison de vos vêtements personnalisés. Elles se portent seules par temps doux et comme couche de base sous les manteaux et les vestes pendant les mois plus froids. Les paysagistes, les équipes de construction, les peintres et les travailleurs extérieurs apprécient la protection contre le soleil et les égratignures. Les écoles, les équipes sportives et les clubs de course choisissent les manches longues pour les événements d'automne et les vêtements d'esprit d'équipe. Les marques les utilisent comme marchandise parce que les clients les portent plus de mois par année.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos en couleurs et designs détaillés, sans minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs d'encre, le meilleur prix par pièce pour les plus grosses commandes",
        "Broderie : 10 pièces et plus, un logo brodé pour une allure soignée",
      ], p: [
        "Un logo sur la poitrine avec une plus grande impression au dos est une disposition populaire. Pour un look sportif, pensez à placer du texte ou un logo le long de la manche lorsque le produit le permet.",
      ] },
      { h: "Tissus et coupe", p: [
        "Les t-shirts à manches longues sont offerts en 100 % coton pour la respirabilité et une sensation classique, en mélanges coton-polyester pour la douceur et la tenue, et en tissus techniques qui évacuent l'humidité pour les vêtements de sport. Vérifiez le poids du tissu sur chaque page produit : les tissus plus lourds sont plus durables et plus chauds, alors que les tissus plus légers conviennent mieux à la superposition et à la protection solaire par temps chaud.",
        "Beaucoup de modèles sont offerts en coupes unisexes et pour femmes. Consultez le guide des tailles et commandez un éventail de tailles pour votre groupe.",
      ] },
      { h: "Conseils de design", p: [
        "Utilisez des couleurs bien contrastées pour que votre logo ressorte sur la couleur de chandail choisie, et gardez vos designs en sérigraphie avec le moins de couleurs possible pour baisser le prix. Un fichier en haute résolution ou vectoriel donne le résultat le plus net. Notre studio de design montre votre logo sur la vraie couleur du vêtement, pour que vous puissiez comparer les chandails pâles et foncés avant de commander.",
      ] },
      { h: "Commandez vos t-shirts à manches longues", p: [
        "Parcourez les modèles à manches longues ci-dessus, ouvrez un produit et commencez votre design. Le prix par chandail baisse à mesure que la quantité augmente. Communiquez avec notre équipe si vous avez besoin d'aide pour choisir un modèle ou une méthode de décoration.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les chandails à manches longues conviennent-ils au travail extérieur?", a: "Oui. Ils protègent du soleil et des égratignures et se superposent bien sous les vestes et les manteaux. Les tissus techniques évacuent aussi l'humidité pendant le travail physique." },
      { q: "Puis-je ajouter une impression sur la manche?", a: "Les emplacements avant et dos sont offerts dans le studio de design. Communiquez avec nous si vous voulez un design sur la manche d'un modèle qui le permet." },
      { q: "Y a-t-il une commande minimum?", a: "L'impression DTF n'a pas de minimum. La sérigraphie commence à 25 pièces et la broderie à 10 pièces." },
    ],
  },

  "tank-tops": {
    sections: [
      { h: "Camisoles personnalisées", p: [
        "Les camisoles sont faites pour la chaleur et les journées actives. Elles sont populaires pour les événements d'été, le volleyball de plage et les équipes sportives, les gyms et les studios de mise en forme, les enterrements de vie de garçon et de jeune fille, les festivals de musique et les courses de bienfaisance. Une camisole personnalisée garde votre groupe au frais et assorti, tout en mettant votre logo bien en vue.",
        "Choisissez un modèle de camisole et une couleur, téléversez votre logo et placez-le à l'avant, au dos ou les deux dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Modèles et tissus", p: [
        "Les camisoles sont offertes en coton classique pour un look décontracté, en mélanges légers qui tombent bien et sont doux, et en tissus techniques qui évacuent l'humidité pour l'entraînement et le sport. Les coupes comprennent des modèles unisexes, à dos nageur pour femmes et amples. Les tissus plus légers sont plus frais par temps chaud, alors que les camisoles techniques gardent les athlètes au sec et à l'aise.",
        "Vérifiez le tissu et le guide des tailles sur chaque page produit. Les coupes pour femmes sont souvent plus petites et plus ajustées que les modèles unisexes, alors regardez attentivement quand vous commandez pour un groupe mixte.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : designs éclatants en couleurs, sans commande minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs, idéale pour les équipes et les événements",
        "Broderie : 10 pièces et plus pour un petit logo haut de gamme lorsque le tissu le permet",
      ], p: [
        "Comme les camisoles ont un devant plus étroit, gardez une taille d'impression proportionnée : une impression moyenne sur la poitrine ou un design centré à l'avant fonctionne bien, avec un plus grand design au dos.",
      ] },
      { h: "Usages populaires", p: [
        "Les gyms et les studios de mise en forme vendent des camisoles à leur image à leurs membres et en habillent leurs entraîneurs. Les équipes sportives les utilisent pour les ligues d'été, le volleyball de plage et l'athlétisme. Les organisateurs d'événements en remettent aux bénévoles et aux participants des festivals d'été et des courses amicales. Des groupes en commandent pour des voyages, des enterrements de vie de garçon et de jeune fille et des réunions de famille. Les marques les vendent comme marchandise saisonnière. Elles sont aussi populaires comme tenue fraîche et confortable pour le personnel des camps d'été et des événements extérieurs.",
      ] },
      { h: "Conseils de design", p: [
        "Les designs vifs et audacieux sont superbes sur les camisoles, surtout pour les événements d'été. Choisissez des couleurs qui contrastent avec le tissu et pensez aux impressions blanches ou fluo sur les camisoles plus foncées. Pour les tissus techniques, le DTF et la sérigraphie conviennent le mieux à la plupart des designs. Utilisez un fichier en haute résolution ou vectoriel pour un résultat net, et prévisualisez votre design sur la vraie couleur de la camisole dans le studio.",
      ] },
      { h: "Commandez vos camisoles personnalisées", p: [
        "Parcourez les camisoles ci-dessus, ouvrez un modèle et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Si vous avez besoin de conseils sur les coupes ou les tissus, communiquez avec notre équipe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Avez-vous des camisoles pour femmes?", a: "Oui, beaucoup de modèles comprennent des coupes pour femmes comme les camisoles à dos nageur. Vérifiez les options et le guide des tailles de chaque produit." },
      { q: "Les camisoles conviennent-elles aux équipes sportives?", a: "Oui. Les camisoles techniques évacuent l'humidité et gardent les athlètes au frais, ce qui les rend populaires pour les ligues d'été et la mise en forme." },
      { q: "Quelle taille doit avoir mon impression sur une camisole?", a: "Gardez-la proportionnée au devant plus étroit. Un design moyen sur la poitrine ou centré fonctionne bien, avec plus d'espace au dos." },
    ],
  },

  "sweatshirts-fleece": {
    sections: [
      { h: "Cotons ouatés, kangourous et molleton personnalisés", p: [
        "Quand le temps se rafraîchit, les cotons ouatés et les kangourous deviennent les vêtements les plus portés de toute garde-robe. Un kangourou personnalisé avec votre logo est un vêtement que les gens ont vraiment envie de porter, ce qui en fait l'un des vêtements à votre image les plus efficaces. Les écoles, les équipes sportives, les entreprises, les clubs, les organismes de bienfaisance et les marques comptent tous sur les cotons ouatés pour leurs vêtements d'esprit d'équipe, leurs uniformes, leur marchandise et leurs cadeaux.",
        "Choisissez un modèle et une couleur, téléversez votre logo et placez-le à l'avant, au dos ou les deux dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités : le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de cette catégorie", list: [
        "Cotons ouatés à col rond : des cotons ouatés classiques à enfiler avec une encolure ronde épurée",
        "Kangourous à capuchon : des kangourous à enfiler avec capuchon et poche ventrale",
        "Molleton à zip : molleton à zip intégral et à quart de zip pour superposer facilement",
      ], p: [] },
      { h: "Options de décoration", p: [
        "L'impression DTF reproduit les logos en couleurs et les designs détaillés sans minimum, pour que vous puissiez commander des échantillons ou de petits lots. La sérigraphie est idéale pour les commandes d'équipes et d'écoles de 25 pièces et plus avec une à quatre couleurs, et donne des impressions vives et durables à un prix par pièce plus bas. La broderie donne aux kangourous et au molleton à zip un fini professionnel haut de gamme à partir de 10 pièces, ce qui la rend populaire pour les tenues d'entreprise et les cadeaux.",
        "Un logo sur le cœur convient bien aux modèles à zip et aux pièces d'entreprise, alors qu'une grande impression centrée à l'avant est le look classique pour les vêtements d'esprit d'équipe et la marchandise. Beaucoup de groupes ajoutent une impression au dos avec un nom d'équipe, un événement ou un site Web.",
      ] },
      { h: "Tissu et chaleur", p: [
        "La plupart des cotons ouatés sont faits de molleton coton-polyester, doux, chaud et qui garde sa forme. Les tissus plus lourds sont plus chauds et plus haut de gamme, alors que le molleton mi-lourd est polyvalent pour la superposition. Consultez les détails du tissu sur chaque page produit, y compris le poids et le mélange, pour choisir la bonne chaleur pour votre groupe et la saison.",
        "Beaucoup de modèles sont offerts en tailles unisexes et pour jeunes, pour que les familles, les écoles et les équipes puissent toutes être assorties.",
      ] },
      { h: "Usages populaires", p: [
        "Les écoles et les universités vendent des kangourous comme vêtements d'esprit d'équipe. Les équipes sportives et les clubs en commandent comme vêtements d'échauffement. Les entreprises offrent du molleton à zip et des cotons ouatés à col rond à leurs employés et à leurs clients, et les équipes de construction et de métiers les portent par les matins frais. Les marques et les créateurs les vendent comme marchandise haut de gamme. Comme les kangourous se portent pendant des années, le coût par utilisation est très bas.",
      ] },
      { h: "Commencez votre design", p: [
        "Parcourez les cotons ouatés à col rond, les kangourous et le molleton à zip ci-dessus, ouvrez un modèle et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Besoin d'aide pour choisir? Communiquez avec notre équipe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Puis-je faire broder un kangourou?", a: "Oui. La broderie est offerte à partir de 10 pièces et donne aux kangourous et au molleton à zip un fini haut de gamme. Le logo sur la poitrine est l'emplacement le plus populaire." },
      { q: "Avez-vous des kangourous pour jeunes?", a: "Beaucoup de modèles sont offerts en tailles pour jeunes. Vérifiez les options de tailles sur chaque page produit." },
      { q: "Quelle est l'option la plus avantageuse pour des kangourous d'équipe?", a: "La sérigraphie pour 25 pièces et plus avec un logo simple de 1 à 4 couleurs donne habituellement le prix le plus bas par kangourou." },
    ],
  },

  crewneck: {
    sections: [
      { h: "Cotons ouatés à col rond personnalisés", p: [
        "Le coton ouaté à col rond est un classique intemporel. Avec son encolure ronde épurée et sa coupe décontractée, il est superbe avec un grand logo centré, un graphique de style rétro ou un écusson brodé discret. Les cotons ouatés à col rond sont populaires auprès des écoles, des universités, des équipes sportives, des marques et des entreprises qui veulent des vêtements confortables avec une allure un peu plus soignée qu'un kangourou.",
        "Choisissez un modèle à col rond et une couleur, téléversez votre logo, placez-le à l'avant, au dos ou les deux et prévisualisez-le à l'échelle dans notre studio de design. Choisissez les tailles et les quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Pourquoi le col rond?", p: [
        "Les cotons ouatés à col rond sont polyvalents. Ils se portent seuls par temps frais et se superposent facilement sous un manteau. Sans capuchon, ils ont une allure soignée au bureau, en classe et en magasin, et se portent facilement par-dessus une chemise à col. Leur grand panneau avant sans interruption est parfait pour les designs percutants et la marchandise, alors qu'un petit logo brodé donne une allure raffinée et corporative.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : designs détaillés en couleurs, sans minimum",
        "Sérigraphie : 25 pièces et plus et 1 à 4 couleurs, idéale pour les commandes d'écoles et d'équipes",
        "Broderie : 10 pièces et plus, un logo brodé haut de gamme pour les tenues d'entreprise et les cadeaux",
      ], p: [
        "Les impressions centrées à l'avant, le texte en arc de style collégial et les logos sur le cœur sont tous populaires. Ajoutez une impression au dos pour les noms d'équipe, les années ou un site Web.",
      ] },
      { h: "Tissu et coupe", p: [
        "La plupart des cotons ouatés à col rond utilisent un molleton coton-polyester doux, chaud, durable et qui résiste au rétrécissement. Les poids plus lourds ont plus de tenue et paraissent plus haut de gamme, alors que les modèles mi-lourds sont confortables pour la superposition. Consultez les détails du tissu et des tailles sur chaque page produit. La taille unisexe rend les cotons ouatés à col rond faciles à commander pour les groupes mixtes, et beaucoup de modèles sont aussi offerts en tailles pour jeunes.",
      ] },
      { h: "Des idées pour vos cotons ouatés à col rond", p: [
        "Les écoles commandent des cotons ouatés à col rond avec le nom de l'école et l'année pour les finissants. Les universités et les clubs créent des designs de style collégial. Les entreprises offrent des cotons ouatés brodés à leur personnel et à leurs clients pendant les fêtes. Les gyms, les cafés et les microbrasseries les vendent comme marchandise. Les équipes sportives les portent pour les déplacements et l'échauffement. Un coton ouaté avec un logo bien conçu est un vêtement qu'on garde et qu'on porte pendant des années, ce qui en fait un excellent investissement par utilisation.",
        "Pour un meilleur résultat, utilisez un fichier en haute résolution ou vectoriel, gardez vos designs en sérigraphie avec moins de couleurs et prévisualisez le design sur la couleur choisie avant de commander.",
      ] },
      { h: "Commandez vos cotons ouatés à col rond", p: [
        "Parcourez les modèles à col rond ci-dessus, ouvrez-en un et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Notre équipe se fera un plaisir de répondre à vos questions.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la différence entre un coton ouaté à col rond et un kangourou?", a: "Un coton ouaté à col rond se porte à enfiler, avec une encolure ronde et sans capuchon. Il a une allure un peu plus soignée et se superpose facilement sous un manteau." },
      { q: "Puis-je commander des cotons ouatés à col rond pour une cohorte de finissants?", a: "Oui. Choisissez un modèle, ajoutez votre design et commandez les tailles dont vous avez besoin. Les plus grosses commandes ont un prix par pièce plus bas." },
      { q: "La broderie est-elle offerte sur les cotons ouatés à col rond?", a: "Oui, à partir de 10 pièces. Un logo brodé sur le cœur ou centré donne un fini haut de gamme." },
    ],
  },

  hooded: {
    sections: [
      { h: "Kangourous personnalisés avec votre logo", p: [
        "Les kangourous sont parmi les vêtements les plus aimés, et un kangourou personnalisé est un article de marchandise qu'on porte vraiment. Chauds, confortables et décontractés, les kangourous sont parfaits pour les écoles, les équipes sportives, les clubs, les entreprises, les marques, les organismes de bienfaisance et les événements. Ils font d'excellents uniformes pour les mois plus frais, de la marchandise populaire et des cadeaux appréciés pour le personnel et les clients.",
        "Choisissez un modèle de kangourou et une couleur, téléversez votre logo et placez-le à l'avant, au dos ou les deux dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément, avec des prix plus bas à mesure que la commande grossit. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Caractéristiques à considérer", p: [
        "Les kangourous à enfiler ont une poche ventrale et un grand panneau avant sans interruption, parfait pour les grands designs centrés. Le poids du tissu influence la chaleur et le toucher : les kangourous mi-lourds sont polyvalents la majeure partie de l'année, alors que les modèles épais sont haut de gamme et chauds. Recherchez des détails comme les capuchons doublés, les poignets côtelés et les cordons sur chaque page produit.",
        "La taille unisexe convient à la plupart des groupes, et beaucoup de modèles sont offerts en tailles pour jeunes pour que les familles et les équipes scolaires soient assorties.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos et designs en couleurs, sans minimum, idéale pour les petits lots",
        "Sérigraphie : 25 kangourous et plus avec 1 à 4 couleurs pour le meilleur prix par pièce",
        "Broderie : 10 kangourous et plus avec un logo brodé pour une allure haut de gamme",
      ], p: [
        "Les dispositions populaires comprennent une grande impression à l'avant, un logo sur le cœur avec une impression au dos et un logo brodé centré. Évitez de placer un design sur la couture de la poche ventrale, ce qui peut nuire à l'apparence de l'impression.",
      ] },
      { h: "Qui commande des kangourous personnalisés?", p: [
        "Les écoles et les universités commandent des kangourous comme vêtements d'esprit d'équipe et pour les finissants. Les équipes sportives et les écoles de danse s'en servent comme vêtements d'échauffement et d'équipe. Les entreprises habillent leur personnel pour le travail par temps froid et offrent des kangourous en cadeau. Les équipes de construction et de métiers les portent sous leur veste de sécurité. Les créateurs de contenu, les groupes de musique et les marques les vendent comme marchandise. Les organismes de bienfaisance les vendent pour amasser des fonds. Peu importe l'objectif, un kangourou bien conçu garde votre logo visible chaque fois qu'il est porté.",
      ] },
      { h: "Conseils de design", p: [
        "Les designs simples et audacieux conviennent le mieux aux kangourous. Utilisez des couleurs bien contrastées, comme une impression blanche sur un kangourou foncé, et gardez vos designs en sérigraphie avec le moins de couleurs possible pour baisser le prix. Fournissez un fichier en haute résolution ou vectoriel. Prévisualisez le design sur la couleur choisie dans le studio et pensez à une impression assortie au dos pour les équipes et les événements.",
      ] },
      { h: "Commandez vos kangourous personnalisés", p: [
        "Parcourez les kangourous ci-dessus, ouvrez un modèle et commencez votre design. Le prix par kangourou baisse à mesure que la quantité augmente. Si vous avez besoin d'aide, communiquez avec notre équipe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Puis-je imprimer sur la poche du kangourou?", a: "Nous recommandons de placer les designs au-dessus de la poche ventrale. Imprimer sur la couture de la poche peut nuire à l'apparence du design." },
      { q: "Puis-je commander un seul kangourou personnalisé?", a: "Oui. L'impression DTF n'a pas de minimum : vous pouvez commander un seul kangourou ou un échantillon avant une plus grosse commande." },
      { q: "Comment laver un kangourou personnalisé?", a: "Lavez-le à l'envers à l'eau froide et séchez-le à basse température ou à plat pour garder les impressions et la broderie belles." },
    ],
  },

  "fleece-zips": {
    sections: [
      { h: "Molleton et kangourous à zip personnalisés", p: [
        "Le molleton à zip est le choix pratique pour la superposition. Un modèle à zip intégral ou à quart de zip s'enfile et s'enlève facilement au gré des changements de température de la journée, ce qui en fait un favori pour les uniformes du personnel, les équipes extérieures, les entraîneurs, les cadeaux d'entreprise et les équipes scolaires. Avec un logo brodé net sur la poitrine, un molleton à zip a l'air assez professionnel pour le bureau et assez confortable pour le terrain.",
        "Choisissez un modèle à zip et une couleur, téléversez votre logo et placez-le dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Zip intégral ou quart de zip?", p: [
        "Le molleton et les kangourous à zip intégral s'ouvrent jusqu'en bas à l'avant : ils se portent comme un manteau léger et se superposent facilement aux uniformes et aux polos. Les modèles à quart de zip s'enfilent par la tête avec une courte fermeture éclair au col, pour une allure épurée et sportive populaire pour les tenues d'entreprise et les entraîneurs. Les deux modèles sont offerts dans une gamme de poids de tissu, des pièces légères à superposer au molleton épais et chaud.",
      ] },
      { h: "La meilleure décoration pour le molleton à zip", list: [
        "Broderie : 10 pièces et plus, le choix le plus populaire pour un logo professionnel sur le cœur",
        "Impression DTF : logos en couleurs sans minimum, idéale pour les petits lots et les designs détaillés",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour des impressions audacieuses au dos et des designs d'équipe",
      ], p: [
        "Comme la fermeture éclair passe au centre, les designs sur les modèles à zip intégral vont habituellement sur le côté gauche ou droit de la poitrine, ou au dos. Les modèles à quart de zip ont de l'espace pour un design centré sur la poitrine sous la fermeture éclair.",
      ] },
      { h: "Qui commande du molleton à zip?", p: [
        "Les équipes d'entreprise commandent des chandails brodés à quart de zip pour le personnel et en cadeaux aux clients. Les entraîneurs et les équipes sportives portent des kangourous à zip le long du terrain. Les équipes de construction, d'aménagement paysager et de livraison superposent le molleton à zip intégral à leur chemise de travail. Les écoles et les clubs s'en servent pour les uniformes du personnel et des équipes. Les courtiers immobiliers et les conseillers financiers les portent lors des visites libres et des événements. Un molleton à zip se porte pendant des années, alors votre logo profite d'une grande visibilité.",
      ] },
      { h: "Conseils de design", p: [
        "Un logo sur le cœur d'environ trois à quatre pouces de large est l'emplacement classique pour les modèles à zip. Ajoutez le nom de votre entreprise ou votre site Web au dos pour plus de visibilité. En broderie, les logos simples aux formes claires donnent les meilleurs résultats; les détails très fins peuvent être simplifiés. Prévisualisez votre design sur la couleur choisie dans le studio avant de commander.",
      ] },
      { h: "Commandez votre molleton à zip personnalisé", p: [
        "Parcourez les modèles à zip ci-dessus, ouvrez un produit et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Communiquez avec notre équipe pour de l'aide à choisir le bon modèle pour votre groupe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où placer mon logo sur un modèle à zip intégral?", a: "Sur le côté gauche ou droit de la poitrine, ou au dos. La fermeture éclair passe au centre, alors les designs centrés à l'avant ne sont pas possibles sur les modèles à zip intégral." },
      { q: "La broderie est-elle le meilleur choix pour le molleton à zip?", a: "La broderie est le choix le plus populaire pour une allure professionnelle. Le DTF et la sérigraphie sont excellents pour les designs colorés et les impressions au dos." },
      { q: "Qu'est-ce qu'un quart de zip?", a: "Un chandail à enfiler avec une courte fermeture éclair au col. Il a une allure épurée et sportive et est populaire pour les tenues d'entreprise et les entraîneurs." },
    ],
  },

  "polos-knits": {
    sections: [
      { h: "Polos, chandails en tricot à quart de zip et chandails personnalisés", p: [
        "Quand votre équipe doit avoir l'air professionnelle, les polos et les tricots sont la solution. Un polo avec un logo brodé est l'uniforme standard du personnel à l'accueil, des équipes de vente, des gens de métier, des tournois de golf, de l'hôtellerie, du commerce de détail et des bureaux. Les chandails en tricot à quart de zip et les chandails ajoutent chaleur et élégance par temps frais et font d'excellents cadeaux pour les clients et le personnel.",
        "Dans notre studio de design, vous pouvez choisir un modèle et une couleur, téléverser votre logo, le placer et le prévisualiser à l'échelle. Choisissez vos tailles et vos quantités : le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Dans cette catégorie", list: [
        "Polos : polos à manches courtes et longues en coton, en mélanges et en tissus techniques",
        "Chandails en tricot à quart de zip : des pièces élégantes à enfiler avec fermeture éclair au col",
        "Chandails : chandails en tricot pour une allure raffinée et corporative",
      ], p: [] },
      { h: "La broderie, le choix classique", p: [
        "La broderie donne aux polos et aux tricots un fini haut de gamme et durable qui reste professionnel pendant des années. Elle commence à 10 pièces, et le prix dépend de la taille de votre logo, mesurée en points. Un logo sur le cœur d'environ trois à quatre pouces de large est l'emplacement classique. L'impression DTF est aussi offerte sans minimum pour les logos en couleurs, et la sérigraphie convient aux plus grosses commandes de 25 pièces et plus avec une à quatre couleurs.",
        "Beaucoup d'entreprises ajoutent une deuxième décoration, comme un logo sur la manche ou une impression au dos avec leur site Web, pour plus de visibilité.",
      ] },
      { h: "Choisir un polo", p: [
        "Les polos en piqué de coton ont un look texturé classique et sont respirants. Les polos techniques sont faits de polyester qui évacue l'humidité et résiste aux faux plis et à la décoloration, ce qui les rend idéaux pour le travail actif, le golf et les climats chauds. Les mélanges combinent le confort du coton à la durabilité du polyester. Vérifiez sur chaque page produit le tissu, les couleurs et la gamme de tailles, y compris les tailles pour femmes et les tailles longues lorsqu'elles sont offertes.",
        "Pour une allure d'équipe uniforme, choisissez un seul modèle en une ou deux couleurs et commandez un éventail de tailles. Des chandails en tricot à quart de zip assortis dans la même gamme de couleurs complètent l'uniforme pour les mois plus frais.",
      ] },
      { h: "Qui commande des polos?", p: [
        "Les restaurants, les hôtels et les commerces utilisent les polos comme uniformes. Les entrepreneurs, les électriciens, les plombiers et les techniciens en chauffage et climatisation les portent lors des appels de service. Les équipes d'entreprise les portent dans les salons et les événements. Les tournois de golf, les écoles et les clubs en commandent pour le personnel, les bénévoles et les joueurs. Un polo brodé net dit aux clients que votre équipe est professionnelle et digne de confiance.",
      ] },
      { h: "Lancez votre commande", p: [
        "Parcourez les polos, les chandails en tricot à quart de zip et les chandails ci-dessus, ouvrez un produit et commencez votre design. Si vous avez besoin d'aide pour choisir un modèle ou estimer le coût de la broderie, communiquez avec notre équipe.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Comment le prix de la broderie est-il calculé?", a: "La broderie est facturée à la pièce selon la taille de votre logo en points, plus des frais de préparation uniques par emplacement de design. Le studio de design estime le nombre de points selon la taille de votre logo." },
      { q: "Quel est le meilleur emplacement pour un logo sur un polo?", a: "Le côté gauche de la poitrine, à environ trois à quatre pouces de large, est l'emplacement classique. Un logo sur la manche ou au dos ajoute de la visibilité." },
      { q: "Que sont les polos techniques?", a: "Des polos en polyester qui évacuent l'humidité et résistent aux faux plis et à la décoloration, idéaux pour le travail actif, le golf et le temps chaud." },
    ],
  },

  polos: {
    sections: [
      { h: "Polos brodés et imprimés personnalisés", p: [
        "Le polo est l'uniforme le plus populaire pour les entreprises qui veulent une équipe professionnelle sans être trop formelle. Le col ajoute de l'élégance, le tissu est confortable pendant les longs quarts de travail, et un logo brodé sur la poitrine identifie instantanément votre personnel. Les polos sont portés par le personnel des restaurants et des hôtels, les équipes de commerces, les représentants, les gens de métier et les techniciens de service, le personnel des tournois de golf, le personnel scolaire et les équipes d'entreprise.",
        "Choisissez un modèle de polo et une couleur, téléversez votre logo et placez-le dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Tissus de polos", p: [
        "Les polos en piqué de coton ont un tricot texturé classique, sont doux et respirants, et sont un excellent choix d'uniforme polyvalent. Les polos techniques en polyester qui évacue l'humidité restent frais et secs, résistent aux faux plis et à la décoloration, et gardent leur couleur lavage après lavage, ce qui les rend idéaux pour le travail actif, les événements extérieurs et le golf. Les mélanges coton-polyester offrent un équilibre entre confort et durabilité.",
        "Beaucoup de polos sont offerts en coupes pour hommes, pour femmes et pour jeunes, et certains en tailles longues. Vérifiez sur chaque page produit les détails du tissu, les couleurs et le guide des tailles.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le fini professionnel classique pour les polos",
        "Impression DTF : logos en couleurs sans minimum, idéale pour les petites équipes et les designs détaillés",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les plus grosses commandes",
      ], p: [
        "Le côté gauche de la poitrine est l'emplacement standard du logo. Ajoutez un logo sur la manche, une impression au dos ou votre site Web pour plus de visibilité.",
      ] },
      { h: "Conseils de broderie", p: [
        "La broderie est facturée selon le nombre de points, qui dépend de la taille et de la couverture de votre logo. Un logo sur le cœur d'environ trois à quatre pouces de large donne un résultat net et professionnel à un coût raisonnable. Les logos aux formes claires et au texte gras donnent les meilleurs résultats; les lignes très fines et les très petits textes peuvent devoir être simplifiés. Notre studio de design estime le nombre de points selon la taille de votre logo pour que vous voyiez le prix avant de commander.",
        "Choisissez des couleurs de fil qui contrastent avec la couleur du polo, par exemple du fil blanc ou doré sur marine ou noir.",
      ] },
      { h: "Monter un programme d'uniformes", p: [
        "Beaucoup d'entreprises s'en tiennent à un ou deux modèles et couleurs de polos pour que le personnel ait toujours une allure uniforme. Notez le modèle, les couleurs et l'emplacement du logo choisis pour habiller rapidement les nouveaux employés. Commandez quelques pièces de plus dans les tailles les plus courantes pour les nouvelles embauches et les remplacements.",
      ] },
      { h: "Commandez vos polos personnalisés", p: [
        "Parcourez les polos ci-dessus, ouvrez un modèle et commencez votre design. Le prix par polo baisse à mesure que la quantité augmente. Notre équipe se fera un plaisir de vous aider avec les modèles, les tailles et la broderie.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Y a-t-il un minimum pour les polos brodés?", a: "La broderie commence à 10 pièces. L'impression DTF n'a pas de minimum si vous en avez besoin de moins." },
      { q: "Avez-vous des polos pour femmes?", a: "Beaucoup de modèles de polos sont offerts en coupes pour femmes. Vérifiez les options de tailles sur chaque page produit." },
      { q: "Quel polo est le meilleur pour le travail extérieur?", a: "Un polo technique en polyester qui évacue l'humidité reste plus frais, sèche rapidement et résiste à la décoloration au soleil." },
    ],
  },

  "knit-quarter-zips": {
    sections: [
      { h: "Chandails en tricot à quart de zip personnalisés", p: [
        "Le chandail en tricot à quart de zip est devenu un incontournable de la garde-robe d'entreprise. Il se superpose bien à une chemise à col ou à un polo, a une allure soignée lors des rencontres et des événements, et garde au confort dans les bureaux climatisés et par temps frais. Avec un logo brodé sur la poitrine, un quart de zip est une pièce d'uniforme raffinée et l'un des cadeaux d'entreprise les plus appréciés.",
        "Choisissez un modèle à quart de zip et une couleur, téléversez votre logo, placez-le et prévisualisez-le à l'échelle dans notre studio de design. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Pourquoi le quart de zip fonctionne", p: [
        "Le quart de zip combine la chaleur d'un chandail à la commodité d'un col zippé qui s'ajuste à la température. Il est élégant avec une tenue de ville décontractée, tout en restant assez confortable pour les déplacements, les salons et les événements extérieurs. Les tissus en tricot ont une texture plus raffinée que le molleton, ce qui rend le quart de zip bien adapté aux équipes en contact avec la clientèle.",
        "Consultez chaque page produit pour la composition du tissu, le poids et la coupe. Beaucoup de modèles sont offerts en versions pour hommes et pour femmes.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix classique pour un logo haut de gamme sur la poitrine",
        "Impression DTF : logos en couleurs sans minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs, lorsque le tissu s'y prête",
      ], p: [
        "Le côté gauche de la poitrine est l'emplacement standard. Gardez le logo loin de la fermeture éclair et des coutures pour qu'il reste bien à plat.",
      ] },
      { h: "Usages populaires", p: [
        "Les entreprises offrent des chandails brodés à quart de zip en cadeau des fêtes et à l'accueil des nouveaux employés. Les équipes de vente les portent lors des conférences et des rencontres clients. Les conseillers financiers, les équipes immobilières et les cabinets d'avocats les utilisent pour les photos d'équipe et les événements. Les tournois de golf et les événements de bienfaisance en offrent aux commanditaires et aux joueurs. Les écoles et les clubs s'en servent comme uniformes pour le personnel et les entraîneurs. Un quart de zip de qualité se porte pendant des années, ce qui garde votre marque visible longtemps après l'événement.",
      ] },
      { h: "Conseils de broderie", p: [
        "Choisissez une couleur de fil qui contraste avec le tissu, comme du blanc sur marine ou du gris sur noir, ou un fil ton sur ton pour une allure discrète et haut de gamme. Les logos d'environ trois à quatre pouces de large se brodent proprement sur la poitrine. Les logos simples aux formes audacieuses donnent le meilleur résultat. Le studio de design estime le nombre de points selon la taille de votre logo, pour que vous voyiez le prix avant de commander.",
      ] },
      { h: "Commandez vos quarts de zip", p: [
        "Parcourez les chandails en tricot à quart de zip ci-dessus, ouvrez un modèle et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Communiquez avec notre équipe pour de l'aide à planifier une commande de cadeaux d'entreprise.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les chandails en tricot à quart de zip font-ils de bons cadeaux d'entreprise?", a: "Oui. Ils sont polyvalents, élégants et souvent portés, ce qui en fait l'un des cadeaux à votre image les plus appréciés." },
      { q: "Quelle couleur de fil choisir?", a: "Choisissez une couleur qui contraste avec le tissu pour la visibilité, ou un fil ton sur ton pour une allure discrète et haut de gamme." },
      { q: "Combien dois-je en commander pour la broderie?", a: "La broderie commence à 10 pièces. L'impression DTF n'a pas de minimum." },
    ],
  },

  sweaters: {
    sections: [
      { h: "Chandails brodés personnalisés", p: [
        "Un chandail en tricot avec un logo brodé est l'une des pièces les plus raffinées en vêtements à votre image. Il convient aux équipes en contact avec la clientèle, au personnel de l'hôtellerie, aux écoles, aux clubs privés, aux terrains de golf et aux bureaux, et il fait un cadeau mémorable pour les employés et les clients. Le chandail évoque la qualité et le souci du détail comme peu d'autres vêtements.",
        "Choisissez un modèle de chandail et une couleur, téléversez votre logo et placez-le dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de chandails", p: [
        "Selon la disponibilité, vous trouverez des chandails à enfiler à col rond et à col en V, des cardigans et des chandails à quart de zip en coton, en acrylique et en tricots mélangés. Les tricots plus légers se superposent facilement à une chemise à col, alors que les tricots plus épais offrent plus de chaleur pendant les mois froids. Vérifiez sur chaque page produit le tissu, la coupe et la gamme de tailles, y compris les modèles pour femmes.",
      ] },
      { h: "Décoration : la broderie d'abord", list: [
        "Broderie : 10 pièces et plus, la méthode recommandée pour les chandails en tricot",
        "Impression DTF : offerte sans minimum pour certains modèles et designs",
        "Sérigraphie : 25 pièces et plus lorsque la texture du tricot permet une impression nette",
      ], p: [
        "Les tissus en tricot ont de la texture, alors la broderie donne habituellement le résultat le plus net et le plus haut de gamme. Un petit logo sur le cœur est l'emplacement classique.",
      ] },
      { h: "Qui commande des chandails personnalisés?", p: [
        "Les hôtels, les restaurants et les clubs privés utilisent des chandails brodés comme uniformes d'accueil pendant les saisons fraîches. Les écoles s'en servent pour les uniformes du personnel et des élèves. Les terrains de golf et les clubs de golf les vendent dans leur boutique. Les équipes d'entreprise les offrent en cadeau pour les fêtes et les étapes importantes. Les banques, les cabinets d'avocats et les gestionnaires de patrimoine les utilisent pour une allure uniforme et professionnelle au bureau. Comme les chandails se portent pendant des années, ils offrent une visibilité durable à votre marque.",
      ] },
      { h: "Conseils de design", p: [
        "Gardez un logo simple et de taille appropriée, environ trois à quatre pouces de large sur la poitrine. Choisissez une couleur de fil qui complète le tricot, ou un fil ton sur ton pour une allure discrète et haut de gamme. Les détails très fins et les petits textes peuvent être simplifiés en broderie. Le studio de design estime le nombre de points selon la taille de votre logo et affiche le prix avant de commander.",
        "Si vous montez un uniforme, associez les chandails à des polos ou à des chemises tissées assortis dans la même gamme de couleurs pour une allure coordonnée.",
      ] },
      { h: "Commandez vos chandails personnalisés", p: [
        "Parcourez les chandails ci-dessus, ouvrez un modèle et commencez votre design. Communiquez avec notre équipe si vous avez besoin d'aide avec les tailles, les couleurs ou la broderie.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Pourquoi la broderie est-elle recommandée pour les chandails?", a: "Les tissus en tricot ont de la texture, ce qui rend l'impression moins nette. La broderie repose sur le tricot et donne un résultat net et haut de gamme." },
      { q: "Quelle taille doit avoir le logo d'un chandail?", a: "Environ trois à quatre pouces de large sur le côté gauche de la poitrine est la taille et l'emplacement classiques." },
      { q: "Les chandails peuvent-ils faire partie d'un uniforme?", a: "Oui. Associez-les à des polos ou à des chemises tissées dans la même gamme de couleurs pour une allure d'équipe coordonnée." },
    ],
  },

  "activewear-tops": {
    sections: [
      { h: "Hauts de sport et techniques personnalisés", p: [
        "Les hauts techniques sont faits pour bouger. Fabriqués dans des tissus légers qui évacuent l'humidité, ils éloignent la sueur de la peau, sèchent rapidement et gardent au confort les athlètes, les entraîneurs et les travailleurs actifs. Les vêtements de sport personnalisés sont idéaux pour les équipes sportives, les clubs de course, les gyms, les studios de mise en forme, les équipes extérieures, les camps d'été et les courses de bienfaisance.",
        "Choisissez un modèle technique et une couleur, téléversez votre logo, placez-le à l'avant, au dos ou les deux et prévisualisez-le à l'échelle dans notre studio de design. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Caractéristiques techniques", p: [
        "Les hauts de sport sont habituellement faits de polyester ou de mélanges de polyester qui évacuent l'humidité, respirent bien et résistent au rétrécissement et aux faux plis. Certains modèles ajoutent de l'extensibilité pour la liberté de mouvement, une protection UV pour l'extérieur ou un traitement anti-odeurs. Les coupes vont de décontractée à athlétique. Consultez la page produit pour les détails du tissu, les caractéristiques et le guide des tailles, y compris les coupes pour femmes et pour jeunes.",
      ] },
      { h: "Décorer les tissus techniques", list: [
        "Impression DTF : impressions souples en couleurs, sans minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les commandes d'équipes",
        "Broderie : 10 pièces et plus pour un petit logo haut de gamme sur les tissus techniques plus épais",
      ], p: [
        "Les tissus techniques légers bougent et s'étirent, alors les impressions souples comme le DTF conviennent très bien. Une broderie grande et dense peut sembler rigide sur les tissus très légers : gardez les logos brodés petits.",
      ] },
      { h: "Qui commande des vêtements de sport?", p: [
        "Les équipes et les ligues sportives commandent des t-shirts techniques comme maillots et chandails d'entraînement. Les clubs de course et les organisateurs de courses en remettent aux participants. Les gyms et les studios de mise en forme les vendent à leurs membres et en habillent leurs entraîneurs. Les équipes d'aménagement paysager, de toiture et de travail extérieur les portent pendant les chaleurs d'été. Les camps d'été et les écoles s'en servent pour le personnel et les activités. Les programmes de mieux-être en entreprise en offrent aux participants des défis de mise en forme.",
      ] },
      { h: "Conseils de design", p: [
        "Les designs vifs et bien contrastés sont superbes sur les tissus techniques. Pour les chandails d'équipe, mettez le logo de l'équipe ou du club à l'avant et ajoutez les noms ou les numéros au dos au besoin. Utilisez un fichier en haute résolution ou vectoriel. Prévisualisez votre design sur la vraie couleur du tissu dans le studio, et gardez une taille d'impression proportionnée au vêtement.",
        "Pour les travailleurs extérieurs, choisissez des couleurs pâles qui réfléchissent la chaleur et pensez aux modèles techniques à manches longues pour la protection solaire.",
      ] },
      { h: "Commandez vos vêtements de sport", p: [
        "Parcourez les hauts techniques ci-dessus, ouvrez un modèle et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Communiquez avec notre équipe pour de l'aide à choisir les tissus et les coupes.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qu'un tissu qui évacue l'humidité?", a: "Un tissu, habituellement en polyester, qui éloigne la sueur de la peau vers la surface où elle s'évapore rapidement, pour vous garder plus au frais et au sec." },
      { q: "Quelle décoration convient le mieux aux chandails techniques?", a: "L'impression DTF est souple et convient bien aux tissus techniques extensibles. La sérigraphie convient aux plus grosses commandes d'équipes." },
      { q: "Puis-je ajouter les noms ou les numéros des joueurs?", a: "Communiquez avec nous pour la personnalisation des noms et des numéros pour les commandes d'équipes." },
    ],
  },

  "woven-shirts": {
    sections: [
      { h: "Chemises tissées personnalisées", p: [
        "Les chemises tissées donnent une allure soignée et professionnelle à votre équipe. Contrairement aux t-shirts et aux polos en tricot, les chemises tissées ont une structure nette et un col classique, ce qui les rend idéales pour les postes en contact avec la clientèle, le personnel d'accueil, les équipes de vente, les événements d'entreprise et les professionnels du plein air. Un logo brodé sur une chemise tissée dit aux clients que votre entreprise est sérieuse.",
        "Choisissez un modèle tissé et une couleur, téléversez votre logo, placez-le et prévisualisez-le à l'échelle dans notre studio de design. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Modèles de cette catégorie", list: [
        "Chemises habillées : chemises boutonnées pour les bureaux, l'hôtellerie, les équipes de vente et les événements",
        "Chemises de pêche : chemises extérieures aérées à séchage rapide pour le nautisme, la pêche et le travail extérieur",
      ], p: [] },
      { h: "La broderie avant tout", p: [
        "La broderie est la décoration la plus populaire pour les chemises tissées, car elle repose proprement sur le tissu et garde son allure lavage et repassage après repassage. La broderie commence à 10 pièces. Un petit logo sur le cœur est l'emplacement classique, souvent avec un deuxième logo sur la manche ou l'empiècement du dos. L'impression DTF est aussi offerte sans minimum pour les logos colorés.",
      ] },
      { h: "Choisir le tissu et la coupe", p: [
        "Les chemises habillées sont offertes en coton, en popeline, en oxford et en mélanges d'entretien facile qui résistent aux faux plis. Les tissus d'entretien facile sont un choix pratique pour les uniformes, car ils restent nets avec très peu de repassage. Les chemises de pêche et de plein air utilisent des tissus légers à séchage rapide avec des aérations et souvent une protection UV. Vérifiez sur chaque page produit le tissu, la coupe et la gamme de tailles, y compris les modèles pour femmes.",
        "Pour les uniformes, choisissez un seul modèle en une ou deux couleurs, et commandez un éventail de tailles avec quelques pièces de plus pour les nouveaux employés.",
      ] },
      { h: "Qui commande des chemises tissées?", p: [
        "Les restaurants, les hôtels et les salles de réception habillent leurs gérants et leurs serveurs de chemises habillées brodées. Les banques, les agences d'assurance, les agences immobilières et les concessionnaires les utilisent pour le personnel en contact avec la clientèle. Les excursions de pêche, les marinas, les voyagistes et les guides de plein air portent des chemises de pêche aérées. Les équipes d'entreprise les portent dans les salons et les conférences pour une allure coordonnée. Une chemise tissée avec un logo net a une allure professionnelle en photo comme en personne.",
      ] },
      { h: "Commandez vos chemises tissées", p: [
        "Parcourez les chemises habillées et les chemises de pêche ci-dessus, ouvrez un modèle et commencez votre design. Communiquez avec notre équipe si vous avez besoin d'aide avec les tailles ou la broderie.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quel est le meilleur emplacement de logo sur une chemise habillée?", a: "Un petit logo sur le cœur est l'emplacement classique. Un logo sur la manche ou l'empiècement du dos ajoute de la visibilité." },
      { q: "Y a-t-il des chemises tissées d'entretien facile?", a: "Beaucoup de chemises habillées utilisent des tissus infroissables d'entretien facile qui restent nets avec très peu de repassage." },
      { q: "Qu'est-ce qu'une chemise de pêche?", a: "Une chemise légère, aérée et à séchage rapide conçue pour l'extérieur, souvent avec une protection UV." },
    ],
  },

  "dress-shirts": {
    sections: [
      { h: "Chemises habillées brodées personnalisées", p: [
        "Une chemise habillée boutonnée avec un logo brodé est l'uniforme le plus professionnel que votre équipe puisse porter. Elle convient aux bureaux, aux banques, aux hôtels, aux restaurants, aux concessionnaires, aux agences immobilières et aux événements d'entreprise, et elle est photogénique pour les photos d'équipe et le marketing. Les clients voient immédiatement une entreprise soignée et organisée.",
        "Choisissez un modèle de chemise habillée et une couleur, téléversez votre logo et placez-le dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Tissus et modèles", p: [
        "Les chemises habillées sont offertes dans une gamme de tissus tissés. L'oxford a un look légèrement texturé, entre décontracté et professionnel. La popeline est lisse et nette. Les mélanges d'entretien facile et infroissables restent nets pendant les longs quarts de travail avec très peu de repassage, ce qui en fait des favoris pour les uniformes. Les chemises à manches longues conviennent aux bureaux et aux contextes formels, alors que les modèles à manches courtes conviennent aux milieux plus chauds et à l'hôtellerie.",
        "Vérifiez sur chaque page produit le tissu, les couleurs, la coupe et la gamme de tailles. Beaucoup de modèles sont offerts en coupes pour hommes et pour femmes.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le fini recommandé pour les chemises habillées",
        "Impression DTF : logos en couleurs sans minimum pour les petites équipes",
      ], p: [
        "La broderie convient aux tissus tissés, car elle garde sa forme au lavage et au repassage. Un logo sur le cœur d'environ trois pouces de large est classique; un logo sur le poignet ou la manche ajoute une touche discrète.",
      ] },
      { h: "Monter un uniforme professionnel", p: [
        "Choisissez un seul modèle et un petit ensemble de couleurs, comme le blanc, le bleu pâle et le noir, pour que le personnel puisse alterner ses chemises tout en restant uniforme. Utilisez la même taille de logo, la même couleur de fil et le même emplacement sur chaque chemise. Notez vos choix pour habiller rapidement les nouveaux employés, et commandez quelques pièces de plus dans les tailles courantes pour les remplacements.",
        "Associez les chemises habillées à des chandails brodés en tricot à quart de zip ou à des chandails pour les mois plus froids et une allure coordonnée toute l'année.",
      ] },
      { h: "Conseils de broderie", p: [
        "Choisissez une couleur de fil qui convient à la chemise : du fil marine ou noir sur les chemises pâles, du blanc ou de l'argent sur les chemises foncées, ou du ton sur ton pour une allure sobre. Les logos simples aux formes claires donnent les meilleurs résultats; un très petit texte peut devoir être agrandi ou simplifié. Le studio de design estime le nombre de points selon la taille de votre logo, pour que vous voyiez le prix avant de commander.",
      ] },
      { h: "Commandez vos chemises habillées", p: [
        "Parcourez les chemises habillées ci-dessus, ouvrez un modèle et commencez votre design. Communiquez avec notre équipe pour de l'aide à planifier un programme d'uniformes.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "La broderie résiste-t-elle au repassage?", a: "Oui. La broderie résiste bien au lavage et au repassage. Repassez à l'envers de la broderie ou utilisez une pattemouille." },
      { q: "Quelles couleurs conviennent le mieux aux uniformes?", a: "Le blanc, le bleu pâle et le noir sont des choix polyvalents qui ont l'air professionnels et permettent au personnel d'alterner ses chemises tout en restant uniforme." },
      { q: "Y a-t-il une commande minimum?", a: "La broderie commence à 10 pièces. L'impression DTF n'a pas de minimum." },
    ],
  },

  "fishing-shirts": {
    sections: [
      { h: "Chemises de pêche et de plein air personnalisées", p: [
        "Les chemises de pêche sont conçues pour les longues journées dehors. Faites de tissus légers à séchage rapide, avec un dos aéré et des manches retroussables, elles gardent les pêcheurs, les guides et les équipes extérieures au frais et à l'abri du soleil. Avec un logo brodé ou imprimé, elles font d'excellents uniformes pour les excursions de pêche, les marinas, les voyagistes, les pourvoiries, les terrains de golf, les paysagistes et les événements extérieurs.",
        "Choisissez un modèle de chemise de pêche et une couleur, téléversez votre logo et placez-le dans notre studio de design, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Caractéristiques à rechercher", p: [
        "Les caractéristiques typiques comprennent un dos aéré pour la circulation de l'air, des tissus à séchage rapide qui évacuent l'humidité, des pattes pour retrousser les manches, des poches poitrine et une protection UV intégrée. Les modèles à manches longues offrent plus de protection solaire, alors que les versions à manches courtes sont plus fraîches par temps chaud. Vérifiez sur chaque page produit les détails du tissu et les caractéristiques.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, un logo durable sur le cœur ou la manche",
        "Impression DTF : logos en couleurs sans minimum, idéale pour les designs au dos",
      ], p: [
        "Les poches poitrine et les aérations influencent l'emplacement des logos. Un logo sur la manche ou sur le cœur au-dessus de la poche est courant, et un plus grand design sur le haut du dos est populaire pour les tournois de pêche et les pourvoiries.",
      ] },
      { h: "Qui commande des chemises de pêche?", p: [
        "Les excursions de pêche et les guides les utilisent comme uniformes d'équipage. Les tournois de pêche en remettent aux pêcheurs et aux commanditaires. Les marinas, les concessionnaires de bateaux et les détaillants de plein air les vendent comme marchandise. Les terrains de golf, les paysagistes et les voyagistes de plein air apprécient la protection solaire et la respirabilité. Les événements d'entreprise en plein air, les fins de semaine au chalet et les voyages de pêche d'entreprise sont aussi de belles occasions pour des chemises de pêche personnalisées.",
      ] },
      { h: "Conseils de design", p: [
        "Les couleurs pâles réfléchissent la chaleur et sont le choix le plus populaire pour les chemises d'extérieur. Choisissez une couleur de logo qui contraste bien avec le tissu, comme du marine sur blanc ou du blanc sur bleu pâle. Pour les tournois, combinez un logo d'événement au dos avec les logos des commanditaires sur les manches ou la poitrine. Utilisez un fichier en haute résolution ou vectoriel et prévisualisez votre disposition dans le studio de design.",
        "Pour les équipes, commandez un éventail de tailles et quelques pièces de rechange pour que des chemises de remplacement soient prêtes au besoin.",
      ] },
      { h: "Commandez vos chemises de pêche", p: [
        "Parcourez les chemises de pêche ci-dessus, ouvrez un modèle et commencez votre design. Communiquez avec notre équipe pour de l'aide avec l'emplacement du logo autour des poches et des aérations.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les chemises de pêche ont-elles une protection UV?", a: "Beaucoup de chemises de pêche ont une protection UV intégrée. Vérifiez les caractéristiques sur chaque page produit." },
      { q: "Où placer mon logo sur une chemise de pêche?", a: "Au-dessus de la poche poitrine, sur la manche ou sur le haut du dos. Évitez de placer des designs sur les aérations et les poches." },
      { q: "Les chemises de pêche conviennent-elles aux tournois?", a: "Oui. Elles sont populaires auprès des pêcheurs et des commanditaires, avec un logo d'événement au dos et les logos des commanditaires sur les manches." },
    ],
  },
};

export default TOPS;
