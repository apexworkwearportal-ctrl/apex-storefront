// Texte guide + FAQ (fr-CA) : couvre-chefs. Mêmes clés que ../apparel-headwear.js.
const EMB_FAQ = { q: "Comment les casquettes sont-elles décorées?", a: "Les casquettes sont brodées. La broderie commence à 10 pièces et donne un logo brodé en relief qui dure aussi longtemps que la casquette. Le panneau avant est l'emplacement le plus courant, avec des logos facultatifs sur le côté ou à l'arrière sur beaucoup de modèles." };
const PREVIEW_FAQ = { q: "Puis-je voir mon logo sur la casquette avant de commander?", a: "Oui. Téléversez votre logo dans notre studio de design, placez-le et redimensionnez-le à l'avant de la casquette, et prévisualisez-le sur la couleur choisie avant de l'ajouter au panier." };
const HAT_DECO = { h: "La broderie sur les couvre-chefs", p: [
  "La broderie est la décoration standard des casquettes, car elle convient aux panneaux courbés, garde sa forme et résiste au soleil, à la sueur et à des années d'usure. Le centre de l'avant est l'emplacement classique, habituellement d'environ 2 à 2.5 po de haut, avec de la place pour un petit logo ou un site Web sur le côté ou près de la courroie arrière. Les logos simples et audacieux aux formes nettes se brodent le mieux à la taille d'une casquette, alors un texte très fin ou de petits détails peuvent être simplifiés. Notre équipe vérifie chaque logo avant la production et communiquera avec vous si quelque chose doit être ajusté.",
] };
// En français, le titre complet est passé tel quel (accord en genre et en nombre).
const ORDER = (h) => ({ h, p: [
  "Choisissez un modèle ci-dessus, choisissez une couleur et ouvrez le studio de design pour ajouter votre logo. Le prix par pièce se met à jour instantanément quand vous changez les quantités, et les frais de préparation éventuels sont indiqués avant de passer à la caisse. Nous brodons à Mississauga, en Ontario, et livrons partout au Canada. Besoin d'aide pour choisir une coupe ou une couleur? Appelez ou écrivez à notre équipe et nous vous recommanderons des options pour votre groupe.",
] });

const HEADWEAR = {
  headwear: {
    sections: [
      { h: "Casquettes, chapeaux et tuques personnalisés", p: [
        "Les couvre-chefs sont l'un des endroits les plus efficaces pour afficher un logo. Une casquette se trouve à hauteur des yeux, se porte dehors où les gens la voient, et se porte encore et encore pendant des années. Les casquettes et les tuques personnalisées sont aussi parmi les articles les plus faciles à commander pour un groupe, car la plupart des modèles sont réglables ou offerts en peu de tailles. C'est pourquoi les couvre-chefs sont des favoris pour les équipes, les uniformes du personnel, les événements, les cadeaux promotionnels et la marchandise.",
        "Notre département Couvre-chefs couvre les casquettes de baseball dans tous les profils, les modèles camionneur et snapback, les casquettes ajustées, les casquettes à cinq et à six panneaux, les tuques en tricot, les bobs et les visières. Chaque modèle peut être brodé à votre logo, et vous pouvez le prévisualiser à l'échelle avant de commander.",
      ] },
      { h: "Ce que vous trouverez ici", list: [
        "Casquettes : casquettes structurées et non structurées, ajustées et réglables, à cinq et à six panneaux",
        "Tuques : tuques en tricot avec ou sans revers et pompons pour le froid",
        "Bobs : bords tout autour pour la protection solaire et un style décontracté",
        "Visières : ombre à dessus ouvert pour le golf, le tennis et les journées chaudes",
      ], p: [] },
      { h: "Choisir un modèle pour votre groupe", p: [
        "Commencez par la façon dont la casquette sera portée. Les casquettes structurées à six panneaux ont une allure soignée pour les équipes d'entreprise et le personnel de commerce, car le panneau avant reste droit et montre clairement le logo. Les casquettes non structurées et les « dad hats » ont un look détendu et usé qui convient aux marques décontractées et à la marchandise. Les casquettes camionneur à dos en filet sont fraîches en été et populaires auprès des équipes extérieures. Les tuques sont essentielles pour l'hiver canadien, et les bobs et les visières sont idéaux pour les événements d'été, les journées de golf et les camps.",
        "Les fermetures réglables, comme les snapbacks, les courroies autoagrippantes et les boucles, conviennent à la plupart des adultes et simplifient la commande. Les casquettes ajustées paraissent haut de gamme, mais demandent des tailles individuelles : elles conviennent donc aux plus petites équipes où vous pouvez recueillir la taille de chacun.",
      ] },
      HAT_DECO,
      { h: "Des casquettes pour les événements, le personnel et la marchandise", p: [
        "Les casquettes et les tuques à votre image sont parmi les cadeaux promotionnels les plus populaires dans les salons, les tournois et les événements communautaires, car presque tout le monde en porte. Pour le personnel, une casquette assortie complète l'uniforme et protège du soleil pendant le travail extérieur. Les marques, les microbrasseries, les clubs et les créateurs vendent des casquettes et des tuques comme marchandise, car elles offrent une bonne marge et s'expédient facilement. La planification saisonnière aide : commandez les casquettes et les visières au printemps, et les tuques au début de l'automne, avant l'arrivée du froid.",
      ] },
      ORDER("Commandez vos couvre-chefs personnalisés"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les casquettes sont-elles offertes en tailles?", a: "La plupart des casquettes sont de taille unique avec une fermeture réglable. Les casquettes ajustées sont offertes en tailles, et beaucoup de tuques sont de taille unique pour la plupart des adultes. Des tailles pour jeunes sont offertes dans certains modèles." },
      { q: "Quelle est la commande minimum pour les casquettes brodées?", a: "La broderie commence à 10 pièces, et le prix par pièce baisse à mesure que la quantité augmente." },
      { q: "Quel modèle de casquette convient le mieux à un logo d'entreprise?", a: "Une casquette structurée à six panneaux montre le plus clairement un logo à l'avant. Les casquettes non structurées conviennent à un look plus doux et décontracté." },
    ],
  },

  hats: {
    sections: [
      { h: "Casquettes de baseball personnalisées", p: [
        "La casquette de baseball est le couvre-chef à votre image le plus porté au monde. Elle est pratique, convient à presque tous les âges et tous les styles, et met votre logo bien en vue à hauteur des yeux. Les casquettes personnalisées servent d'uniformes, d'équipement d'équipe, de cadeaux promotionnels et de marchandise, et elles sont parmi les articles les plus simples à commander pour un groupe, car la plupart des modèles se règlent.",
        "Cette section réunit tous nos modèles de casquettes : calottes structurées et non structurées, fermetures ajustées et réglables, constructions à cinq et à six panneaux, dos en filet de type camionneur, snapbacks et « dad hats ». Chacune peut être brodée à votre logo et prévisualisée avant de commander.",
      ] },
      { h: "Comprendre la construction d'une casquette", p: [
        "Les casquettes se décrivent par leur calotte, leurs panneaux, leur visière et leur fermeture. Une calotte structurée a un renfort rigide derrière les panneaux avant pour rester droite et garder sa forme, alors qu'une calotte non structurée est souple et épouse davantage la tête. Les casquettes à six panneaux ont une couture au centre de l'avant, et les casquettes à cinq panneaux ont un seul large panneau avant qui offre une surface sans couture pour un logo. Les profils vont de bas, qui épouse la tête, à moyen et haut, qui donnent un avant plus haut. Les visières peuvent être courbées ou plates.",
        "La fermeture compte pour la commande. Les snapbacks, les courroies autoagrippantes, les boucles et les bandes extensibles conviennent à une grande variété de tours de tête, alors que les casquettes ajustées sont offertes en tailles individuelles pour un look sur mesure.",
      ] },
      { h: "Adapter la casquette à l'usage", p: [
        "Les équipes d'entreprise et le personnel de commerce choisissent habituellement des casquettes structurées à profil moyen en marine, en noir ou en charbon avec un logo net à l'avant. Les équipes extérieures et les paysagistes aiment les casquettes camionneur à dos en filet pour la circulation de l'air. Les microbrasseries, les cafés et les marques lifestyle préfèrent les « dad hats » non structurées avec une broderie ton sur ton. Les équipes sportives et les clubs choisissent souvent des casquettes ajustées ou des snapbacks à visière plate aux couleurs de l'équipe. Pour les événements et les cadeaux, une casquette réglable dans une couleur populaire est le choix le plus sûr, car elle convient à presque tout le monde.",
      ] },
      HAT_DECO,
      ORDER("Commandez vos casquettes personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la différence entre les casquettes à cinq et à six panneaux?", a: "Les casquettes à six panneaux ont une couture au centre de l'avant et une forme classique. Les casquettes à cinq panneaux ont un seul large panneau avant sans couture, ce qui offre une surface lisse pour un logo." },
      { q: "Structurée ou non structurée?", a: "Les casquettes structurées restent droites et montrent clairement un logo. Les casquettes non structurées sont plus souples et plus décontractées." },
      { q: "Puis-je ajouter un logo sur le côté ou à l'arrière?", a: "Beaucoup de modèles permettent une broderie sur le côté ou à l'arrière en plus du logo avant. Le studio de design indique les emplacements offerts pour chaque casquette." },
    ],
  },

  "structured-hats": {
    sections: [
      { h: "Casquettes structurées personnalisées", p: [
        "Les casquettes structurées ont un renfort rigide en bougran ou en mousse derrière les panneaux avant, pour que la calotte reste droite et garde une forme nette. Cette structure offre à votre logo une surface plane et stable, facile à lire de loin, ce qui explique pourquoi les casquettes structurées sont le choix par excellence pour les uniformes d'entreprise, les équipes sportives et les programmes promotionnels. Elles gardent leur forme au quotidien et ont fière allure en photo.",
        "Nos casquettes structurées sont offertes dans une gamme de profils, de moyen à haut, avec visière courbée ou plate et fermeture snapback, autoagrippante ou ajustée. Choisissez une couleur, téléversez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Pourquoi choisir une casquette structurée", p: [
        "Si votre logo est la priorité, la casquette structurée est la meilleure toile. L'avant rigide empêche les panneaux de plisser, pour qu'un logo brodé centré reste net et droit. Les casquettes structurées ont aussi une allure plus formelle et soignée que les casquettes souples, ce qui convient aux équipes en contact avec la clientèle, aux événements d'entreprise et à la marchandise où la présentation compte. Beaucoup de casquettes structurées ont un dessous de visière contrastant ou une visière sandwich qui ajoute une touche de couleur et de personnalité.",
        "Comme elles gardent leur forme, les casquettes structurées s'empilent, se rangent et s'expédient bien, et elles ont une allure uniforme dans toute une équipe quand tout le monde porte le même modèle.",
      ] },
      { h: "Profils et coupe", p: [
        "Les casquettes structurées à profil moyen conviennent à la plupart des gens et sont le choix le plus populaire pour les équipes et les uniformes. Les casquettes à profil haut ont un avant plus haut qui donne plus de place aux grands logos et convient à un look audacieux et sportif. Les casquettes structurées à visière plate sont populaires auprès des marques streetwear et des jeunes publics, alors que les visières précourbées ont une allure classique. Les fermetures réglables conviennent à la plupart des tours de tête adultes; les casquettes structurées ajustées offrent un look sur mesure, mais demandent des tailles individuelles.",
        "Si vous hésitez, commandez un petit échantillon dans deux profils et faites-les essayer à votre équipe avant de passer la commande complète.",
      ] },
      HAT_DECO,
      { h: "Usages populaires", p: [
        "Les casquettes structurées sont un incontournable pour les entreprises de métiers et de construction, les clubs de golf et de sport, les concessionnaires automobiles, les chaînes de commerces et le personnel d'événements. Elles sont aussi parmi les articles de marchandise les plus vendus pour les groupes de musique, les balados et les créateurs. Associez une casquette structurée à un polo ou un t-shirt assorti pour un uniforme complet, ou offrez-la avec une tuque pour un ensemble de couvre-chefs pour toute l'année.",
      ] },
      ORDER("Commandez vos casquettes structurées personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qui rend une casquette structurée?", a: "Un renfort rigide derrière les panneaux avant garde la calotte droite et maintient sa forme." },
      { q: "Les casquettes structurées conviennent-elles aux logos?", a: "Oui. L'avant rigide offre à la broderie une surface plane et stable, pour que les logos restent nets et faciles à lire." },
      { q: "Quel profil choisir?", a: "Le profil moyen convient à la plupart des gens. Le profil haut donne plus de place aux grands logos et un look plus audacieux." },
    ],
  },

  "unstructured-hats": {
    sections: [
      { h: "Casquettes non structurées et « dad hats » personnalisées", p: [
        "Les casquettes non structurées n'ont pas de renfort rigide derrière les panneaux avant : la calotte est souple et se porte basse et détendue sur la tête. Souvent appelées « dad hats », elles ont un look confortable et usé qui convient aux marques décontractées, aux cafés, aux microbrasseries, aux entreprises de plein air et à la marchandise lifestyle. Elles sont légères, faciles à transporter et assez confortables pour être portées toute la journée.",
        "La plupart des casquettes non structurées sont faites de sergé de coton délavé ou de tissu chino, avec une visière précourbée et une courroie réglable à boucle ou à glissière en métal. Choisissez une couleur, ajoutez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Pourquoi choisir une casquette non structurée", p: [
        "Les casquettes non structurées paraissent familières et accessibles. Elles conviennent à une grande variété de formes de tête, se plient dans un sac sans s'abîmer et embellissent à mesure qu'on les porte. Pour la marchandise, les « dad hats » plaisent à un large public et s'agencent bien aux t-shirts et aux kangourous. Pour le personnel, elles sont une option détendue à la casquette structurée qui protège quand même du soleil et affiche votre marque.",
        "Les modèles délavés et teints aux pigments ont une allure délavée et rétro qui convient aux marques patrimoniales et aux entreprises de plein air. Les couleurs classiques comme le kaki, le pierre, le marine, l'olive et le noir sont toujours populaires, et la broderie ton sur ton, où le fil est proche de la couleur de la casquette, donne une allure discrète et moderne.",
      ] },
      { h: "Concevoir pour une calotte souple", p: [
        "Comme les panneaux avant sont souples, les logos sur les casquettes non structurées sont plus beaux un peu plus petits et plus simples que sur les casquettes structurées. Les logos compacts, les mots-symboles courts et les icônes simples se brodent proprement et suivent la courbe naturelle de la calotte. Les logos très larges ou détaillés peuvent plisser légèrement sur un panneau souple; notre équipe révise donc chaque design et suggérera des ajustements au besoin. Un petit logo sur le côté ou à l'arrière est une belle touche finale.",
      ] },
      HAT_DECO,
      { h: "Usages populaires", p: [
        "Les casquettes non structurées sont des favorites pour le personnel des microbrasseries et des cafés, les guides de plein air, les trousses-cadeaux de golf et de camping, les cadeaux de mariage et d'événements, et la marchandise de créateurs. Elles font aussi des cadeaux clients attentionnés quand elles sont associées à une tasse ou à un sac fourre-tout aux couleurs assorties. Comme elles sont si faciles à porter, elles deviennent souvent des casquettes de tous les jours, ce qui garde votre logo visible pendant des années.",
      ] },
      ORDER("Commandez vos casquettes non structurées personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qu'une « dad hat »?", a: "Une « dad hat » est une casquette non structurée à profil bas, avec une visière précourbée et une courroie réglable, habituellement en coton délavé." },
      { q: "Les logos sont-ils beaux sur les casquettes non structurées?", a: "Oui, surtout les logos compacts et les mots-symboles courts. Les designs très larges peuvent être réduits pour convenir à la calotte souple." },
      { q: "Les casquettes non structurées conviennent-elles à tout le monde?", a: "La plupart ont une courroie réglable et conviennent à la majorité des tours de tête adultes." },
    ],
  },

  "fitted-hats": {
    sections: [
      { h: "Casquettes ajustées personnalisées", p: [
        "Les casquettes ajustées ont un dos fermé, sans courroie ni bouton-pression, et sont offertes en tailles précises. Certaines utilisent une bande extensible qui couvre un éventail de tailles, comme P/M et G/TG, alors que d'autres sont taillées avec précision. Le résultat est une allure nette et haut de gamme sous tous les angles, sans ajusteur visible à l'arrière. Les casquettes ajustées sont populaires auprès des équipes sportives, des marques athlétiques et des entreprises qui veulent un produit soigné de qualité boutique.",
        "Choisissez un modèle et une couleur, ajoutez votre logo et prévisualisez la broderie. Comme les casquettes ajustées sont offertes en tailles, vous choisirez une quantité pour chaque taille au moment de commander.",
      ] },
      { h: "Options extensibles et taillées", p: [
        "Les casquettes extensibles utilisent une bande élastique à l'intérieur de la calotte et un tissu souple, pour que chaque taille couvre un éventail de tours de tête. Elles sont confortables, gardent leur forme et sont plus faciles à commander pour un groupe que les casquettes taillées avec précision. Les casquettes de style flex à deux éventails de tailles sont un choix courant pour les équipes et les uniformes. Les casquettes ajustées taillées avec précision offrent la coupe la plus sur mesure, mais demandent la taille exacte de chaque personne.",
        "Pour une commande de groupe, recueillez les tours de tête d'avance lorsque c'est possible. Sinon, un modèle extensible axé sur l'éventail de tailles le plus courant couvre habituellement la plupart des adultes.",
      ] },
      { h: "Pourquoi choisir des casquettes ajustées", p: [
        "Sans ajusteur, l'arrière d'une casquette ajustée devient un espace de personnalisation supplémentaire pour un petit logo, un numéro ou un site Web. Le dos fermé donne aussi une allure épurée et finie qui paraît haut de gamme et convient bien à la marchandise vendue à un prix plus élevé. Les équipes sportives aiment les casquettes ajustées parce qu'elles restent en place pendant l'activité, et les marques athlétiques et de performance les utilisent pour compléter leur gamme de produits.",
        "Les casquettes ajustées techniques en polyester qui évacue l'humidité sont idéales pour la course, le golf et le travail extérieur par temps chaud.",
      ] },
      HAT_DECO,
      ORDER("Commandez vos casquettes ajustées personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Comment choisir les tailles de casquettes ajustées?", a: "Consultez le guide des tailles sur la page produit. Les modèles extensibles couvrent un éventail par taille, alors la plupart des groupes n'ont besoin que de deux tailles." },
      { q: "Puis-je ajouter un logo à l'arrière d'une casquette ajustée?", a: "Oui. Sans courroie, l'arrière est une surface nette pour un petit logo, un numéro ou un site Web sur beaucoup de modèles." },
      { q: "Les casquettes ajustées conviennent-elles aux équipes?", a: "Oui. Elles restent en place pendant l'activité et donnent une allure nette et uniforme." },
    ],
  },

  "adjustable-hats": {
    sections: [
      { h: "Casquettes réglables personnalisées", p: [
        "Les casquettes réglables sont les couvre-chefs les plus faciles à commander pour un groupe. Un snapback, une courroie autoagrippante, une boucle ou une glissière permet à chacun de régler l'ajustement, pour qu'une seule taille convienne à la plupart des adultes. C'est pourquoi les casquettes réglables sont le premier choix pour les cadeaux promotionnels, les événements, les grandes équipes et la marchandise en ligne, où recueillir des tailles individuelles est peu pratique.",
        "Cette section comprend des snapbacks, des casquettes camionneur à dos en filet, des « dad hats » à courroie et des casquettes structurées réglables dans beaucoup de couleurs et de profils. Choisissez un modèle, ajoutez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Types de fermetures", p: [
        "Les snapbacks utilisent une courroie à boutons-pression en plastique et sont populaires pour les modèles à visière plate et streetwear. Les courroies autoagrippantes se règlent rapidement et sont courantes sur les casquettes de sport et promotionnelles. Les courroies à boucle ou à glissière en métal paraissent haut de gamme et conviennent aux « dad hats » non structurées. Chaque fermeture couvre un large éventail de tours de tête adultes, et des casquettes réglables pour jeunes sont offertes dans certains modèles pour les programmes scolaires et les camps.",
        "La fermeture influence aussi l'allure de l'arrière. Une glissière ou une boucle en métal ajoute un détail fini, alors qu'un snapback a un look sportif et décontracté.",
      ] },
      { h: "Casquettes camionneur et dos en filet", p: [
        "Les casquettes camionneur combinent un avant en mousse ou structuré avec des panneaux arrière en filet respirant. Elles sont fraîches en été, confortables pour les longues journées dehors et ont un style détendu et reconnaissable. Le panneau avant plein offre une grande surface lisse pour un logo brodé. Les modèles bicolores avec un avant et un filet contrastants sont un look classique pour les entreprises de plein air, les fermes, les paysagistes, les excursions de pêche et les microbrasseries.",
      ] },
      HAT_DECO,
      { h: "Idéales pour les événements et les cadeaux promotionnels", p: [
        "Quand vous ne connaissez pas le tour de tête des destinataires, une casquette réglable élimine les devinettes. Les visiteurs de salons, les joueurs de tournois, les bénévoles, les clients et les nouveaux employés peuvent tous porter la même casquette confortablement. Pour les boutiques de marchandise, les casquettes réglables réduisent les retours et la complexité de l'inventaire, puisqu'il n'y a qu'une seule taille à stocker.",
      ] },
      ORDER("Commandez vos casquettes réglables personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les casquettes réglables conviennent-elles à tout le monde?", a: "La plupart des casquettes réglables conviennent à la majorité des tours de tête adultes. Des modèles pour jeunes sont offerts pour les plus petites têtes." },
      { q: "Quelle est la différence entre un snapback et une casquette à courroie?", a: "Un snapback se ferme avec une courroie à boutons-pression en plastique. Une casquette à courroie utilise une courroie en tissu avec une boucle ou une glissière en métal." },
      { q: "Les casquettes camionneur conviennent-elles à l'été?", a: "Oui. Les panneaux arrière en filet laissent passer l'air et gardent au frais." },
    ],
  },

  "five-panel-hats": {
    sections: [
      { h: "Casquettes à cinq panneaux personnalisées", p: [
        "Une casquette à cinq panneaux a un seul large panneau avant au lieu de deux, sans couture au milieu de l'avant. Elle offre ainsi une surface lisse et continue pour un logo ou un mot-symbole, ce qui explique sa popularité auprès des marques de skate, de surf, de plein air et streetwear. Beaucoup de modèles à cinq panneaux ont un profil bas ou moyen, une visière plate ou légèrement courbée et une fermeture à courroie ou snapback.",
        "Choisissez un modèle et une couleur, ajoutez votre design et prévisualisez la broderie sur le large panneau avant avant de commander.",
      ] },
      { h: "L'importance du panneau avant", p: [
        "Sur une casquette à six panneaux, la couture centrale traverse le milieu de la zone du logo, alors les designs doivent être brodés par-dessus. Un avant à cinq panneaux n'a pas de couture, alors les mots-symboles larges, les logos horizontaux et les écussons se placent proprement au centre. Si votre marque utilise un nom long ou un logo horizontal, une casquette à cinq panneaux est souvent la meilleure façon de l'afficher. Le large avant convient aussi aux écussons tissés ou en cuir pour un look distinctif.",
      ] },
      { h: "Modèles et tissus", p: [
        "Les casquettes à cinq panneaux sont offertes dans divers tissus, dont le sergé de coton, le nylon, le velours côtelé, la toile et les matériaux techniques. Les modèles en nylon et à séchage rapide, parfois appelés casquettes de camp, sont populaires pour la course, la randonnée, la pagaie et le travail extérieur, car ils sont légers et sèchent vite. Les modèles en coton et en velours côtelé ont un caractère décontracté et rétro qui convient aux marques lifestyle, aux cafés et aux créateurs.",
        "Les couleurs vont des classiques noir, marine et kaki aux teintes saisonnières audacieuses, et les visières contrastantes ajoutent de la personnalité.",
      ] },
      HAT_DECO,
      { h: "Usages populaires", p: [
        "Les casquettes à cinq panneaux sont des favorites des boutiques de plein air, des clubs de course, des boutiques de skate et de surf, des festivals de musique et de la marchandise de créateurs. Leur look moderne plaît aux jeunes publics et aide une gamme de marchandise à se démarquer des casquettes standard.",
      ] },
      ORDER("Commandez vos casquettes à cinq panneaux personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qu'une casquette à cinq panneaux?", a: "Une casquette avec un seul large panneau avant et sans couture centrale, qui offre une surface lisse pour un logo." },
      { q: "Les casquettes à cinq panneaux conviennent-elles aux logos larges?", a: "Oui. Sans couture au milieu, les logos horizontaux et les mots-symboles se placent proprement sur l'avant." },
      { q: "Y a-t-il des modèles à cinq panneaux légers?", a: "Oui. Les casquettes de camp en nylon et à séchage rapide sont légères et populaires pour la course et les activités extérieures." },
    ],
  },

  "six-panel-hats": {
    sections: [
      { h: "Casquettes à six panneaux personnalisées", p: [
        "La casquette à six panneaux est la forme classique de la casquette de baseball. Six panneaux triangulaires se rejoignent sous un bouton au sommet, et deux panneaux forment l'avant. Cette construction donne une calotte arrondie et équilibrée qui convient à une grande variété de formes de tête et paraît familière à tout le monde. Les casquettes à six panneaux sont le choix le plus courant pour les uniformes d'entreprise, les équipes sportives, les programmes promotionnels et la marchandise.",
        "Elles sont offertes structurées ou non structurées, en profils bas, moyen et haut, avec visière courbée ou plate et tous les types de fermetures. Choisissez un modèle, ajoutez votre logo et prévisualisez-le à l'échelle.",
      ] },
      { h: "Concevoir par-dessus la couture centrale", p: [
        "Comme l'avant est formé de deux panneaux, une couture passe au centre. Les brodeurs d'expérience brodent par-dessus tous les jours, et les logos sont nets et centrés quand la casquette est bien préparée. Les casquettes structurées à six panneaux ont un renfort rigide derrière l'avant, ce qui garde la couture à plat et le logo net. Les casquettes non structurées à six panneaux sont plus belles avec des logos compacts qui suivent la calotte souple.",
        "Pour les logos très larges ou horizontaux, pensez plutôt à une casquette à cinq panneaux avec un avant sans couture.",
      ] },
      { h: "Choisir le profil et la fermeture", p: [
        "Les casquettes structurées à six panneaux à profil moyen sont le choix le plus populaire pour les équipes et les uniformes, car elles conviennent à la plupart des gens. Les modèles non structurés à profil bas ont un look détendu de « dad hat ». Les casquettes à profil haut donnent plus de place aux logos audacieux. Les fermetures réglables simplifient les commandes de groupe, alors que les modèles ajustés donnent une finition haut de gamme aux équipes qui peuvent recueillir les tailles.",
        "Les couleurs classiques comme le noir, le marine, le charbon, le blanc et le kaki s'agencent à la plupart des uniformes, et les options bicolores avec une visière contrastante ou un dos en filet ajoutent du caractère.",
      ] },
      HAT_DECO,
      { h: "Usages populaires", p: [
        "Les casquettes à six panneaux sont utilisées par les entreprises de métiers et de construction, les clubs et les ligues sportives, les terrains de golf, les concessionnaires automobiles, les chaînes de commerces, les écoles, les organismes de bienfaisance et les organisateurs d'événements. C'est un article abordable et pratique que les gens portent pendant des années.",
      ] },
      ORDER("Commandez vos casquettes à six panneaux personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les logos peuvent-ils être brodés par-dessus la couture centrale?", a: "Oui. C'est la norme sur les casquettes à six panneaux, et les avants structurés gardent la couture à plat pour un logo net." },
      { q: "Quel profil est le plus populaire?", a: "Les casquettes structurées à six panneaux à profil moyen sont les plus populaires pour les équipes, les uniformes et les promotions." },
      { q: "Les casquettes à six panneaux sont-elles offertes en tailles pour jeunes?", a: "Certains modèles sont offerts en tailles pour jeunes. Vérifiez les tailles offertes sur chaque page produit." },
    ],
  },

  beanies: {
    sections: [
      { h: "Tuques personnalisées", p: [
        "Au Canada, une tuque chaude est essentielle la moitié de l'année. Les tuques personnalisées gardent votre équipe, vos clients et vos partisans au chaud tout en plaçant votre logo à hauteur des yeux tout l'hiver. Elles sont abordables, de taille unique pour la plupart des gens et aimées de presque tous, ce qui en fait l'un des articles les plus avantageux pour les cadeaux au personnel, les équipes extérieures, les écoles, les clubs de ski, les événements et la marchandise.",
        "Nos tuques comprennent des tuques en tricot avec et sans revers, des tuques à pompon, des modèles amples, des options doublées de molleton et réfléchissantes dans une grande variété de couleurs. Choisissez un modèle, ajoutez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Avec revers, sans revers et à pompon", p: [
        "Les tuques à revers ont une bande repliée au bas qui ajoute de la chaleur sur les oreilles et offre une surface plane et nette pour un logo brodé. Les tuques sans revers sont d'une seule épaisseur et épousent la tête pour un look moderne et épuré. Les tuques à pompon ajoutent une touche ludique et sont populaires pour les vêtements d'esprit d'équipe scolaire, les festivals d'hiver et les cadeaux familiaux. Les tuques amples ont plus de longueur au sommet pour un style décontracté.",
        "Pour les journées les plus froides, les tuques doublées de molleton ajoutent une couche de chaleur et de confort. Les tuques réfléchissantes et haute visibilité aident les travailleurs extérieurs à rester visibles par faible luminosité.",
      ] },
      { h: "Décorer les tuques", p: [
        "Les tuques sont brodées, habituellement à l'avant du revers ou à l'avant du tricot pour les modèles sans revers. Comme le tricot s'étire, les logos sur les tuques sont plus beaux quand ils sont audacieux et simples, d'environ 2 po de haut. Nos brodeurs utilisent un renfort qui stabilise le tricot et garde le logo net. Les écussons tissés et d'aspect cuir sont une autre option populaire pour un look haut de gamme et plein air.",
        "Les designs ton sur ton, avec un fil proche de la couleur de la tuque, paraissent discrets et modernes, alors qu'un fil contrastant fait ressortir le logo de loin.",
      ] },
      { h: "Quand commander", p: [
        "La demande de tuques atteint son sommet à l'automne, et les couleurs populaires peuvent être épuisées dès le début de l'hiver. Commandez vos tuques à la fin de l'été ou au début de l'automne pour obtenir le stock et avoir le temps de les distribuer avant la première vague de froid. Les tuques font aussi d'excellents cadeaux des fêtes pour le personnel et les clients, surtout avec un kangourou, un foulard ou une tasse.",
      ] },
      ORDER("Commandez vos tuques personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les tuques sont-elles offertes en tailles?", a: "La plupart des tuques sont de taille unique pour la plupart des adultes. Certains modèles sont offerts en tailles pour jeunes." },
      { q: "Où va le logo sur une tuque?", a: "À l'avant du revers pour les modèles à revers, ou à l'avant du tricot pour les modèles sans revers." },
      { q: "Quand commander les tuques pour l'hiver?", a: "À la fin de l'été ou au début de l'automne, avant que les couleurs populaires soient épuisées." },
    ],
  },

  "bucket-hats": {
    sections: [
      { h: "Bobs personnalisés", p: [
        "Les bobs ont une calotte souple et un bord incliné vers le bas tout autour, qui protège le visage, les oreilles et le cou du soleil. Autrefois un incontournable de la pêche et du plein air, ils sont maintenant un article mode populaire auprès des festivaliers, des amateurs de streetwear et des jeunes publics. Les bobs personnalisés conviennent bien aux camps d'été, aux festivals de musique, aux événements de golf, aux activités de plage et nautiques, aux guides de plein air et à la marchandise lifestyle.",
        "Choisissez parmi le sergé de coton, la toile, le nylon et les tissus techniques à séchage rapide dans une gamme de couleurs. Ajoutez votre logo, prévisualisez-le à l'avant et commandez en toute confiance.",
      ] },
      { h: "Une protection solaire tout autour", p: [
        "Contrairement à une casquette, un bob ombrage toute la tête, ce qui en fait un choix pratique pour les longues journées dehors. Les moniteurs de camp, les jardiniers, les paysagistes, les sauveteurs, les guides et le personnel d'événements apprécient cette couverture supplémentaire. Certains bobs techniques ont des bandeaux qui évacuent la sueur, des cordons de menton et des aérations pour le confort par temps chaud. Les couleurs pâles réfléchissent le soleil et restent plus fraîches, alors que les couleurs foncées cachent l'usure.",
      ] },
      { h: "Décorer les bobs", p: [
        "Les bobs sont brodés à l'avant de la calotte, habituellement avec un logo petit à moyen adapté au tissu souple et à la forme courbée. Les logos compacts et les mots-symboles courts sont les plus beaux. Certains modèles permettent aussi un petit logo sur le côté ou à l'arrière de la calotte. Comme la calotte n'est pas structurée, notre équipe utilise un renfort stabilisant pour garder la broderie nette et à plat.",
        "La broderie ton sur ton donne une allure mode discrète, alors qu'un fil contrastant fait ressortir le logo sur les couleurs vives.",
      ] },
      { h: "Tailles", p: [
        "Les bobs sont souvent offerts en tailles comme P/M et G/TG, et certains modèles sont de taille unique avec un cordon réglable. Consultez le guide des tailles sur chaque page produit. Pour les événements et les camps, commandez une répartition axée sur la plus grande taille, et ajoutez des tailles pour jeunes lorsqu'elles sont offertes pour les programmes pour enfants.",
        "Les bobs se plient aussi à plat, ce qui les rend faciles à ranger dans les sacs, les boîtes-cadeaux et les trousses d'événements.",
      ] },
      ORDER("Commandez vos bobs personnalisés"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les bobs sont-ils offerts en tailles?", a: "Beaucoup sont offerts en deux tailles, et certains sont de taille unique avec un cordon réglable. Consultez le guide des tailles de chaque produit." },
      { q: "Les bobs protègent-ils bien du soleil?", a: "Oui. Le bord tout autour ombrage le visage, les oreilles et le cou." },
      { q: "Quelle taille de logo convient à un bob?", a: "Les logos compacts et les mots-symboles courts sont les plus beaux sur la calotte souple et courbée." },
    ],
  },

  visors: {
    sections: [
      { h: "Visières personnalisées", p: [
        "Les visières donnent de l'ombre là où ça compte, sur les yeux, tout en laissant le dessus de la tête ouvert pour la circulation de l'air. Elles sont des favorites pour le golf, le tennis, le pickleball, la course, le volleyball de plage et les événements extérieurs par temps chaud, et elles se portent facilement avec une queue de cheval. Les visières personnalisées sont populaires pour les tournois, les journées de golf de bienfaisance, les camps d'été, le personnel des centres de villégiature et les clubs sportifs.",
        "Nos visières sont offertes en sergé de coton et en tissus techniques avec fermeture réglable autoagrippante ou à boucle. Choisissez une couleur, ajoutez votre logo et prévisualisez la broderie sur le panneau avant.",
      ] },
      { h: "Pourquoi choisir une visière", p: [
        "Par temps chaud, une casquette complète peut emprisonner la chaleur. Une visière protège les yeux du soleil tout en laissant la chaleur s'échapper par le dessus de la tête, ce qui la rend plus confortable pour les sports actifs et les longues journées dehors. Les visières conviennent aussi aux personnes qui portent les cheveux attachés, et elles sont légères et faciles à apporter en voyage et en tournoi.",
        "Les visières techniques avec bandeau qui évacue la sueur empêchent la sueur de couler dans les yeux pendant le jeu, et les tissus à séchage rapide sont idéaux pour les sports nautiques et les conditions humides.",
      ] },
      { h: "Décorer les visières", p: [
        "Les visières sont brodées sur le panneau avant, plus court qu'une calotte de casquette. Les logos compacts et horizontaux et les mots-symboles courts conviennent le mieux, habituellement d'environ 1.5 à 2 po de haut. Notre équipe vérifiera votre logo et suggérera des ajustements si le design est très haut ou détaillé. Une couleur de fil contrastante aide le logo à ressortir sur le panneau étroit.",
      ] },
      { h: "Des visières pour le golf et les tournois", p: [
        "Les terrains de golf, les organisateurs de tournois et les événements de bienfaisance ajoutent souvent des visières aux sacs-cadeaux des joueurs avec les casquettes, les serviettes et les balles. Offrir à la fois une casquette et une visière permet aux joueurs de choisir le style qu'ils préfèrent. Les visières se vendent aussi bien dans les boutiques de golf et les boutiques de centres de villégiature pendant la saison estivale.",
        "Pour le personnel qui travaille dehors aux piscines, aux marinas, sur les terrasses et lors d'événements d'été, une visière assortie complète l'uniforme et protège du soleil pendant les longs quarts de travail.",
      ] },
      ORDER("Commandez vos visières personnalisées"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Les visières conviennent-elles à tout le monde?", a: "La plupart des visières ont une fermeture réglable et conviennent à la majorité des adultes." },
      { q: "Quelle taille de logo convient à une visière?", a: "Les logos compacts et horizontaux d'environ 1.5 à 2 po de haut conviennent le mieux au panneau avant." },
      { q: "Les visières conviennent-elles aux événements de golf?", a: "Oui. Elles sont populaires dans les sacs-cadeaux des joueurs et les boutiques de golf, souvent offertes avec les casquettes." },
    ],
  },
};

export default HEADWEAR;
