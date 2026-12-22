// Texte guide + FAQ (fr-CA) : accessoires. Mêmes clés que ../apparel-accessories.js.
const DECO_FAQ = { q: "Comment les sacs et les accessoires sont-ils décorés?", a: "La plupart des accessoires peuvent être brodés (10 pièces et plus) ou imprimés en DTF (sans minimum). La sérigraphie est offerte sur beaucoup de sacs fourre-tout et de sacs pour 25 pièces et plus avec 1 à 4 couleurs d'encre. Chaque page produit indique les méthodes offertes pour cet article." };
const PREVIEW_FAQ = { q: "Puis-je prévisualiser mon logo avant de commander?", a: "Oui. Notre studio de design vous permet de téléverser votre logo, de le placer et de le redimensionner sur l'article, et de le prévisualiser sur la couleur choisie avant de l'ajouter au panier." };
const ACC_DECO = { h: "Décorer les accessoires", p: [
  "Les accessoires sont faits de nombreux tissus, de la toile de coton et du polyester au nylon, au tissu éponge et au molleton : la meilleure méthode de décoration dépend donc de l'article. La broderie donne un fini durable et haut de gamme sur les tabliers, les sacs de sport, les couvertures et les serviettes. L'impression DTF reproduit les logos en couleurs sans minimum, ce qui convient aux petites commandes et aux designs détaillés. La sérigraphie offre le meilleur rapport qualité-prix pour les plus gros tirages de sacs fourre-tout et de sacs à cordon avec des designs simples d'une à quatre couleurs. Chaque page produit indique les méthodes offertes, et notre équipe révise chaque commande avant la production.",
] };
// En français, le titre complet est passé tel quel (accord en genre et en nombre).
const ORDER = (h) => ({ h, p: [
  "Choisissez un article ci-dessus, choisissez une couleur et ouvrez le studio de design pour ajouter votre logo. Le prix par pièce se met à jour instantanément quand la quantité change, et les frais de préparation éventuels sont indiqués avant de passer à la caisse. Nous décorons à Mississauga, en Ontario, et livrons partout au Canada. Si vous avez besoin de conseils sur les modèles, les couleurs ou la décoration, appelez ou écrivez à notre équipe.",
] });

const ACCESSORIES = {
  accessories: {
    sections: [
      { h: "Sacs, tabliers, couvertures et serviettes personnalisés", p: [
        "Les accessoires à votre image amènent votre logo là où les vêtements ne vont pas : au gym, au bureau, à la plage, dans la cuisine, sur le divan et à l'aéroport. Ce sont des articles pratiques que les gens utilisent tous les jours, ce qui en fait certains des produits promotionnels et articles de marchandise les plus efficaces. Les accessoires complètent aussi un uniforme ou une trousse-cadeau, en ajoutant de la valeur sans la complexité des tailles des vêtements.",
        "Notre département Accessoires comprend des sacs à dos, des sacs de sport, des sacs à cordon et des sacs fourre-tout, ainsi que des tabliers, des couvertures et des serviettes. Chaque article peut être personnalisé avec votre logo et prévisualisé avant de commander.",
      ] },
      { h: "Ce que vous trouverez ici", list: [
        "Sacs : sacs à dos, sacs de sport, sacs à cordon et sacs fourre-tout pour le travail, les voyages, l'école et les événements",
        "Tabliers : tabliers à bavette et tabliers de taille pour les cuisines, les cafés, les commerces et les ateliers",
        "Couvertures : couvertures en molleton, en sherpa et jetés pour les cadeaux et les événements",
        "Serviettes : serviettes de golf, de sport, de plage et à mains pour les équipes et les tournois",
      ], p: [] },
      { h: "Des accessoires sans casse-tête de tailles", p: [
        "Un des grands avantages des accessoires, c'est qu'ils sont de taille unique. Vous n'avez pas à recueillir les tailles de votre équipe ni à deviner ce que portent les destinataires, ce qui simplifie la commande et réduit le gaspillage. C'est pourquoi les sacs, les couvertures et les serviettes sont des favoris pour les cadeaux promotionnels dans les salons, les trousses de conférence, les cadeaux clients, les trousses d'accueil et les collectes de fonds.",
        "Les accessoires s'agencent aussi naturellement aux vêtements. Un sac fourre-tout avec un t-shirt assorti, un sac de sport avec un kangourou ou un tablier avec une casquette crée un ensemble coordonné, attentionné et professionnel.",
      ] },
      ACC_DECO,
      { h: "Cadeaux et marchandise", p: [
        "Les couvertures et les sacs à dos de qualité sont parmi les cadeaux d'entreprise les plus appréciés, surtout pendant les fêtes. Les sacs fourre-tout et les sacs à cordon sont des cadeaux promotionnels économiques lors des événements et dans les trousses d'accueil. Les serviettes sont un incontournable des tournois de golf, des gyms et des équipes sportives. Les tabliers donnent aux restaurants, aux cafés et aux entreprises artisanales une allure à leur image derrière le comptoir et sont une marchandise populaire pour les marques d'aliments et de boissons.",
      ] },
      ORDER("Commandez vos accessoires personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les accessoires sont-ils offerts en tailles?", a: "La plupart des accessoires sont de taille unique, ce qui les rend faciles à commander pour les groupes et les cadeaux promotionnels." },
      { q: "Quels accessoires font les meilleurs cadeaux d'entreprise?", a: "Les couvertures, les sacs à dos et les sacs de sport sont des cadeaux haut de gamme populaires. Les sacs fourre-tout et les sacs à cordon conviennent aux plus grandes distributions." },
      { q: "Puis-je commander des accessoires avec des vêtements assortis?", a: "Oui. Ajoutez vêtements et accessoires à la même commande pour créer des trousses et des ensembles coordonnés." },
    ],
  },

  bags: {
    sections: [
      { h: "Sacs personnalisés avec votre logo", p: [
        "Un sac à votre image va partout où va son propriétaire : au travail, à l'école, au gym, en voyage et pour les courses. Chaque déplacement est une nouvelle occasion pour les gens de voir votre logo, ce qui fait des sacs personnalisés l'un des articles promotionnels les plus avantageux. Les sacs sont aussi utiles : les destinataires les gardent et les utilisent pendant des années au lieu de les ranger.",
        "Cette section comprend des sacs à dos, des sacs de sport, des sacs à cordon et des sacs fourre-tout dans une grande variété de formats, de tissus et de couleurs. Choisissez un sac, ajoutez votre logo et prévisualisez-le à l'échelle avant de commander.",
      ] },
      { h: "Choisir le bon sac", p: [
        "Adaptez le sac à son usage. Les sacs à dos conviennent aux élèves, aux navetteurs, au personnel sur le terrain et aux voyageurs qui transportent un ordinateur portable et de l'équipement. Les sacs de sport sont idéaux pour les équipes sportives, les gyms et les escapades de fin de semaine. Les sacs à cordon sont légers, abordables et parfaits pour les événements, les courses, les camps et les programmes scolaires. Les sacs fourre-tout sont des sacs polyvalents de tous les jours pour l'épicerie, les livres, le matériel de salon et les achats en magasin.",
        "Pensez à votre budget par pièce et à l'impression que vous voulez laisser. Un sac à dos ou un sac de sport haut de gamme convient bien comme cadeau pour le personnel ou les meilleurs clients, alors que les sacs fourre-tout et les sacs à cordon conviennent mieux aux grandes distributions.",
      ] },
      { h: "Tissus et caractéristiques", p: [
        "Les sacs fourre-tout en toile de coton ont un toucher naturel et solide et sont populaires auprès des commerces, des librairies et des marques lifestyle. Les sacs en polyester et en nylon sont légers, résistants à l'eau et faciles à nettoyer, ce qui convient au sport, aux voyages et au plein air. Recherchez des caractéristiques comme une pochette rembourrée pour ordinateur portable, des poches pour bouteille d'eau, des compartiments à glissière et des poignées renforcées, selon l'usage du sac.",
        "Des options en tissus recyclés et biologiques sont aussi offertes pour les entreprises qui veulent un produit plus durable.",
      ] },
      ACC_DECO,
      ORDER("Commandez vos sacs personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quel sac est le meilleur pour un cadeau promotionnel?", a: "Les sacs fourre-tout et les sacs à cordon sont abordables, utiles et populaires pour les événements et les trousses d'accueil." },
      { q: "Quels sacs font de bons cadeaux pour le personnel?", a: "Les sacs à dos et les sacs de sport sont des cadeaux pratiques et haut de gamme que les gens utilisent tous les jours." },
      { q: "Des sacs recyclés sont-ils offerts?", a: "Oui. Certains modèles sont faits de matériaux recyclés ou biologiques. Recherchez ces détails sur chaque page produit." },
    ],
  },

  backpacks: {
    sections: [
      { h: "Sacs à dos personnalisés", p: [
        "Les sacs à dos sont portés tous les jours par les élèves, les navetteurs, les techniciens, les représentants et les voyageurs, et on les voit dans les bureaux, les écoles, les autobus, les aéroports et sur les chantiers. Un sac à dos personnalisé avec votre logo est un cadeau pratique que les gens utilisent vraiment, ce qui garde votre marque visible pendant des années. Les sacs à dos sont populaires pour les trousses d'accueil des employés, les cadeaux clients, les programmes scolaires, les conférenciers et les équipes sportives.",
        "Nos sacs à dos vont des sacs de jour légers aux sacs rembourrés pour ordinateur portable et aux modèles de plein air robustes. Choisissez une couleur, ajoutez votre logo et prévisualisez la décoration avant de commander.",
      ] },
      { h: "Caractéristiques à rechercher", p: [
        "Les sacs à dos pour ordinateur portable ont une pochette rembourrée qui protège l'ordinateur, plus des poches de rangement pour les chargeurs, les carnets et les stylos. Ils conviennent aux équipes de bureau, aux élèves et au personnel sur le terrain qui travaille en déplacement. Les sacs de jour sont plus légers et plus simples, idéaux pour l'école, les événements et l'usage décontracté. Les sacs à dos de plein air et de randonnée ajoutent des tissus durables, des enduits résistants à l'eau, des poches latérales pour bouteille et des sangles de poitrine pour le confort lors des longues journées.",
        "Tenez compte de la capacité, habituellement mesurée en litres, ainsi que du nombre de compartiments, du rembourrage des bretelles et du dos, et des détails réfléchissants pour la visibilité à pied ou à vélo le soir.",
      ] },
      { h: "Décorer les sacs à dos", p: [
        "Les sacs à dos sont habituellement décorés sur la poche avant ou le panneau avant principal. La broderie donne un fini durable et haut de gamme qui convient aux cadeaux pour le personnel et les clients. L'impression DTF reproduit les logos détaillés en couleurs sans minimum. Comme les sacs à dos ont des fermetures éclair, des coutures et des poches, la zone de logo offerte varie selon le modèle, et le studio de design montre l'espace utilisable pour chaque produit.",
        "Un logo net et centré de 3 à 4 po de large est un choix courant qui a l'air professionnel et reste visible.",
      ] },
      { h: "Les sacs à dos en cadeau", p: [
        "Un sac à dos de qualité fait un cadeau de bienvenue mémorable pour les nouveaux employés, surtout rempli d'une bouteille d'eau, d'un carnet et de vêtements à votre image. Pour les écoles et les programmes jeunesse, des sacs à dos assortis renforcent l'esprit d'équipe et permettent de repérer facilement les élèves lors des sorties. Pour les conférences et les événements, les sacs à dos sont un cadeau haut de gamme pour les conférenciers ou les VIP, que les participants utilisent longtemps après l'événement.",
      ] },
      ORDER("Commandez vos sacs à dos personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où le logo est-il placé sur un sac à dos?", a: "Habituellement sur la poche avant ou le panneau avant principal. Le studio de design montre la zone offerte pour chaque modèle." },
      { q: "Avez-vous des sacs à dos pour ordinateur portable?", a: "Oui. Plusieurs modèles ont une pochette rembourrée pour ordinateur portable. Vérifiez sur chaque page produit la taille d'ordinateur acceptée." },
      { q: "Les sacs à dos font-ils de bons cadeaux d'accueil?", a: "Oui. Un sac à dos à votre image rempli d'articles utiles est une trousse d'accueil populaire et pratique pour les nouveaux employés." },
    ],
  },

  duffels: {
    sections: [
      { h: "Sacs de sport personnalisés", p: [
        "Les sacs de sport transportent l'équipement au gym, à l'aréna, au terrain et en escapade de fin de semaine. Leur grand compartiment principal accueille uniformes, chaussures, serviettes et équipement, et leurs larges panneaux latéraux offrent beaucoup de place pour un logo audacieux. Les sacs de sport personnalisés sont des favoris des équipes sportives, des gyms et des studios de mise en forme, des programmes de voyage, des retraites d'entreprise et des cadeaux pour le personnel.",
        "Nos sacs de sport sont offerts dans une gamme de formats et de tissus, des sacs de gym compacts aux grands sacs de voyage et d'équipement. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Formats et caractéristiques", p: [
        "Les petits sacs de gym contiennent des vêtements de rechange, des chaussures et une serviette, alors que les plus grands sacs de sport et de voyage accueillent un équipement complet ou quelques jours de vêtements. Recherchez des caractéristiques comme un compartiment à chaussures séparé, une poche pour l'équipement mouillé, des poches latérales pour bouteille d'eau, des bandoulières rembourrées et une base renforcée. Les tissus en polyester et en nylon résistants à l'eau sont durables et faciles à essuyer après un usage extérieur.",
        "Les sacs de sport à roulettes et les sacs convertibles en sac à dos sont aussi populaires auprès des équipes en déplacement et des grands voyageurs.",
      ] },
      { h: "Décorer les sacs de sport", p: [
        "Le panneau latéral d'un sac de sport est une grande surface plane qui convient à un logo audacieux ou à un nom d'équipe. La broderie donne un look classique et durable qui résiste à un usage intensif, alors que l'impression DTF permet des designs en couleurs sans minimum. Pour les équipes, ajouter le nom ou le numéro du joueur sur le panneau d'extrémité personnalise chaque sac et le rend facile à identifier dans un vestiaire achalandé.",
      ] },
      { h: "Des sacs de sport pour les équipes et les gyms", p: [
        "Des sacs de sport assortis ont fière allure quand une équipe arrive à un tournoi, et ils gardent l'équipement de chaque joueur bien organisé. Les gyms et les studios de mise en forme vendent des sacs de sport à leur image dans leur boutique et les incluent dans leurs forfaits d'abonnement. Les entreprises offrent des sacs de sport en cadeau pour les retraites, les voyages de motivation et les défis de mise en forme. Comme ils durent des années, le coût par utilisation est bas et la visibilité de la marque est élevée.",
        "Associez les sacs de sport à des kangourous, des joggers et des serviettes assortis pour une trousse d'équipe ou de gym complète.",
      ] },
      ORDER("Commandez vos sacs de sport personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où va le logo sur un sac de sport?", a: "Le panneau latéral est l'emplacement le plus courant, avec de la place pour les noms ou les numéros sur le panneau d'extrémité." },
      { q: "Puis-je personnaliser chaque sac avec un nom?", a: "Communiquez avec notre équipe pour la personnalisation des noms ou des numéros, et nous vous aiderons à préparer la commande." },
      { q: "Les sacs de sport conviennent-ils aux équipes sportives?", a: "Oui. Ils accueillent un équipement complet et ont fière allure quand toute l'équipe porte des sacs assortis." },
    ],
  },

  drawstring: {
    sections: [
      { h: "Sacs à cordon personnalisés", p: [
        "Les sacs à cordon, aussi appelés sacs à dos à cordon ou sacs de sport à cordon, sont des sacs légers qui se ferment avec un cordon servant aussi de bretelles. Ils sont peu coûteux, faciles à transporter et utiles pour les vêtements de gym, l'équipement de natation, les fournitures scolaires et les cadeaux promotionnels lors d'événements. C'est ce qui en fait l'un des sacs promotionnels les plus populaires pour les courses, les camps, les écoles, les ligues sportives, les salons et les événements communautaires.",
        "Nos sacs à cordon sont offerts en polyester, en nylon, en coton et en tissus recyclés dans beaucoup de couleurs. Ajoutez votre logo et prévisualisez-le à l'avant avant de commander.",
      ] },
      { h: "Pourquoi les sacs à cordon fonctionnent pour les événements", p: [
        "Quand vous devez distribuer des centaines de sacs, le budget compte. Les sacs à cordon offrent une grande zone d'impression à faible coût par pièce, et ils sont assez légers pour s'expédier et se ranger facilement. Les participants peuvent les utiliser tout de suite pour transporter leur trousse de course, leur matériel de conférence ou leurs fournitures de camp, ce qui veut dire que votre logo est bien en vue pendant tout l'événement et longtemps après.",
        "Les organisateurs de courses remplissent souvent les sacs à cordon d'un chandail, d'un dossard, d'échantillons des commanditaires et de collations. Les écoles et les camps s'en servent pour les vêtements de gym et les sorties.",
      ] },
      { h: "Tissus et caractéristiques", p: [
        "Les sacs à cordon en polyester sont légers, durables et résistants à l'eau, ce qui convient au sport et au plein air. Les sacs à cordon en coton ont un toucher naturel qui convient aux marques lifestyle et aux programmes écoresponsables. Certains modèles ajoutent une poche avant à glissière, des coins renforcés ou des panneaux en filet pour la ventilation. Les options en polyester recyclé sont faites de bouteilles de plastique et plaisent aux organisations soucieuses de durabilité.",
      ] },
      ACC_DECO,
      { h: "Planifier les quantités", p: [
        "Pour les événements, commandez quelques sacs de plus que votre nombre d'inscriptions pour couvrir les inscriptions sur place, les bénévoles et les commanditaires. La sérigraphie devient très économique en plus grandes quantités, alors commander pour plusieurs événements à la fois peut réduire le prix par sac. Choisissez une couleur qui contraste avec votre logo pour qu'il ressorte de loin.",
      ] },
      ORDER("Commandez vos sacs à cordon personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la meilleure décoration pour les sacs à cordon?", a: "La sérigraphie offre le meilleur rapport qualité-prix pour les plus gros tirages avec des designs simples. L'impression DTF convient aux petites commandes et aux logos en couleurs." },
      { q: "Les sacs à cordon conviennent-ils aux courses et aux événements?", a: "Oui. Ils sont abordables, légers et utiles pour transporter les trousses de course et le matériel d'événement." },
      { q: "Des sacs à cordon recyclés sont-ils offerts?", a: "Oui. Certains modèles sont faits de polyester recyclé. Recherchez cette mention sur la page produit." },
    ],
  },

  totes: {
    sections: [
      { h: "Sacs fourre-tout personnalisés", p: [
        "Le sac fourre-tout est le sac de tous les jours. Il accueille l'épicerie, les livres, l'ordinateur portable, les vêtements de gym, l'équipement de plage et le matériel de salon, et il est réutilisé encore et encore. Un sac fourre-tout personnalisé transforme chaque passage au magasin ou au bureau en visibilité pour votre marque. Les sacs fourre-tout sont populaires auprès des commerces, des librairies, des bibliothèques, des conférences, des marchés publics, des organismes sans but lucratif et des créateurs, et ils sont une option durable aux sacs à usage unique.",
        "Nos sacs fourre-tout vont du coton léger et des tissus recyclés à la toile épaisse et au jute, dans beaucoup de formats et de couleurs. Ajoutez votre design et prévisualisez-le avant de commander.",
      ] },
      { h: "Choisir un sac fourre-tout", p: [
        "Les sacs fourre-tout en coton léger sont abordables et idéaux pour les cadeaux promotionnels, les événements et l'emballage en magasin. Les sacs en toile épaisse paraissent haut de gamme et supportent des charges plus lourdes, ce qui convient aux librairies, aux boutiques de cadeaux et à la marchandise. Les sacs à soufflet ont une base plus large pour l'épicerie et les objets volumineux. Les sacs à glissière et ceux avec poches intérieures conviennent au travail et aux voyages. Regardez aussi la longueur des poignées : les poignées courtes se portent à la main, alors que les plus longues se portent à l'épaule.",
        "Des sacs naturels, noirs, marine et de couleur sont offerts, et le coton naturel donne un look classique et écologique.",
      ] },
      { h: "Décorer les sacs fourre-tout", p: [
        "La grande face plane d'un sac fourre-tout est l'une des meilleures surfaces d'impression qui soient. La sérigraphie est la méthode la plus populaire pour les sacs fourre-tout : elle donne des couleurs vives et durables à faible coût pour 25 pièces et plus. L'impression DTF reproduit les designs détaillés en couleurs sans minimum. La broderie ajoute un fini haut de gamme sur les sacs en toile plus épaisse. Beaucoup de marques utilisent toute la face avant pour une illustration ou un slogan, ce qui transforme le sac en article de marchandise que les gens veulent porter.",
      ] },
      { h: "Des sacs fourre-tout pour les commerces, les événements et la marchandise", p: [
        "Les commerces vendent des sacs fourre-tout à leur image à la caisse ou les offrent avec les plus gros achats. Les conférences remplissent des sacs fourre-tout de programmes et de cadeaux des commanditaires. Les artistes, les groupes de musique, les balados et les librairies vendent des sacs imprimés comme marchandise abordable. Les organismes sans but lucratif les utilisent pour les collectes de fonds et les campagnes de sensibilisation. Comme les sacs fourre-tout sont réutilisés pendant des années, ils sont l'une des façons les plus rentables de garder une marque à la vue du public.",
      ] },
      ORDER("Commandez vos sacs fourre-tout personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la meilleure décoration pour les sacs fourre-tout?", a: "La sérigraphie est la plus populaire et la plus avantageuse pour 25 sacs et plus. L'impression DTF convient aux petits tirages et aux designs en couleurs." },
      { q: "Quelle taille d'impression convient à un sac fourre-tout?", a: "Cela dépend du format du sac. Le studio de design montre la zone d'impression offerte pour chaque modèle." },
      { q: "Les sacs en toile valent-ils le coût supplémentaire?", a: "Pour la marchandise et les cadeaux haut de gamme, oui. La toile épaisse supporte plus de poids et dure plus longtemps." },
    ],
  },

  aprons: {
    sections: [
      { h: "Tabliers personnalisés", p: [
        "Les tabliers font partie de l'uniforme dans les restaurants, les cafés, les boulangeries, les microbrasseries, les salons, les centres de jardinage, les quincailleries et les ateliers. Un tablier à votre image garde les vêtements propres, accueille les outils et les carnets de commandes, et rend le personnel instantanément reconnaissable pour les clients. Les tabliers personnalisés sont aussi une marchandise populaire pour les marques d'aliments et de boissons, et des cadeaux pour les cuisiniers amateurs, les amateurs de barbecue et les artisans.",
        "Nos tabliers comprennent des tabliers à bavette pleine longueur, des tabliers de taille et des tabliers de service en coton, en mélanges de polyester, en toile et en denim. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Tabliers à bavette et tabliers de taille", p: [
        "Les tabliers à bavette couvrent la poitrine et le devant du corps, avec une sangle de cou et des attaches à la taille. Ils offrent la meilleure protection et sont le choix standard pour les cuisines, les baristas, les boulangers et le personnel d'atelier. Les tabliers de taille s'attachent aux hanches et laissent le haut du corps libre, ce qui convient aux serveurs, aux barmans et au personnel de commerce qui ont besoin d'un accès rapide aux poches pour les stylos, les carnets de commandes et les terminaux de paiement.",
        "Recherchez des sangles de cou réglables, de longues attaches à la taille, plusieurs poches et des tissus antitaches ou d'entretien facile pour les milieux achalandés.",
      ] },
      { h: "Décorer les tabliers", p: [
        "La broderie est le choix le plus populaire pour les tabliers, car elle résiste aux lavages fréquents et a l'air professionnelle. La poitrine d'un tablier à bavette est l'emplacement classique du logo, et les tabliers de taille sont décorés sur le panneau avant ou une poche. L'impression DTF offre des designs en couleurs sans minimum, et la sérigraphie convient aux plus gros tirages de tabliers en toile ou en coton pour la marchandise.",
        "Choisissez une couleur de fil qui contraste avec le tissu du tablier pour que le logo soit facile à lire d'un bout à l'autre d'un comptoir ou d'une salle à manger.",
      ] },
      { h: "Entretien et durabilité", p: [
        "Les tabliers des cuisines commerciales sont lavés souvent. Le polyester et les mélanges coton-polyester gardent mieux leur couleur et leur forme que le coton pur et résistent aux faux plis. Les couleurs foncées comme le noir, le charbon et le marine cachent bien les taches. Gardez quelques tabliers de rechange pour chaque membre de l'équipe pour qu'un tablier propre soit toujours disponible pendant les services achalandés.",
      ] },
      ORDER("Commandez vos tabliers personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Tablier à bavette ou tablier de taille?", a: "Les tabliers à bavette offrent une protection complète pour les cuisines et les baristas. Les tabliers de taille conviennent aux serveurs et au personnel de commerce qui ont besoin d'un accès facile aux poches." },
      { q: "Quelle est la meilleure décoration pour les tabliers?", a: "La broderie est la plus durable pour les tabliers souvent lavés. L'impression DTF convient aux logos en couleurs." },
      { q: "Quelles couleurs cachent le mieux les taches?", a: "Le noir, le charbon et le marine sont les plus pratiques pour les cuisines et les ateliers." },
    ],
  },

  blankets: {
    sections: [
      { h: "Couvertures personnalisées", p: [
        "Une couverture personnalisée est l'un des cadeaux à votre image les plus appréciés. Les couvertures servent à la maison sur le divan, au chalet, dans l'auto, aux matchs extérieurs et en pique-nique, et on les garde pendant des années. C'est ce qui en fait un choix haut de gamme pour les cadeaux des fêtes, la reconnaissance des clients, les étapes importantes des employés, les cadeaux de fin de transaction immobilière, les collectes de fonds et la marchandise des universités et des écoles.",
        "Nos couvertures comprennent des jetés en molleton, des couvertures doublées de sherpa, des couvertures en tricot et des couvertures d'extérieur et de pique-nique dans une gamme de couleurs et de formats. Ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Choisir une couverture", p: [
        "Les jetés en molleton sont légers, doux et abordables, ce qui convient aux plus grands programmes de cadeaux et aux événements. Les couvertures doublées de sherpa ont un côté en molleton doux et un côté moelleux semblable à la laine pour plus de chaleur et une sensation haut de gamme. Les couvertures en tricot offrent un look douillet de décoration intérieure. Les couvertures d'extérieur et de pique-nique ont souvent un endos résistant à l'eau et une sangle de transport, idéales pour les événements sportifs, les spectacles et le camping.",
        "Pensez aussi au format : un jeté standard d'environ 50 x 60 po convient à la plupart des usages.",
      ] },
      { h: "Décorer les couvertures", p: [
        "La broderie est la décoration classique des couvertures, habituellement dans un coin où elle est visible quand la couverture est pliée ou drapée. Elle donne un fini raffiné et durable qui convient aux cadeaux haut de gamme. Les plus grands designs peuvent être imprimés en DTF sur certains tissus. La broderie ton sur ton, avec un fil proche de la couleur de la couverture, paraît élégante et discrète, alors qu'un fil contrastant fait ressortir le logo.",
      ] },
      { h: "Les couvertures en cadeau", p: [
        "Les couvertures sont un cadeau des fêtes tout naturel pour le personnel et les clients, surtout pendant l'hiver canadien. Les courtiers immobiliers offrent des couvertures à leur image en cadeau de fin de transaction, les écoles les vendent comme marchandise pour les anciens et l'esprit d'équipe, et les équipes sportives vendent des couvertures de stade à leurs partisans. Associez une couverture à une tasse et à du chocolat chaud pour une boîte-cadeau douillette, ou à une tuque et à un kangourou pour un ensemble d'hiver.",
        "Comme les couvertures n'ont pas de tailles, elles sont faciles à commander en quantité sans recueillir d'information auprès des destinataires.",
      ] },
      ORDER("Commandez vos couvertures personnalisées"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où va le logo sur une couverture?", a: "Habituellement dans un coin, pour qu'il soit visible quand la couverture est pliée ou drapée." },
      { q: "Molleton ou sherpa?", a: "Le molleton est léger et abordable. Les couvertures doublées de sherpa sont plus chaudes et paraissent plus haut de gamme." },
      { q: "Les couvertures font-elles de bons cadeaux d'entreprise?", a: "Oui. Elles sont pratiques, gardées pendant des années et particulièrement populaires pendant les fêtes." },
    ],
  },

  towels: {
    sections: [
      { h: "Serviettes personnalisées", p: [
        "Les serviettes à votre image sont utiles, durables et toujours bienvenues. Les serviettes de golf pendent aux sacs à chaque tournoi, les serviettes de sport servent au gym et le long des terrains, les serviettes de plage voyagent jusqu'aux lacs et aux piscines, et les serviettes à mains ajoutent une touche finale aux spas et aux hôtels. Les serviettes personnalisées sont des favorites pour les événements de golf, les équipes sportives, les studios de mise en forme, les centres de villégiature, les clubs de natation et les cadeaux promotionnels d'été.",
        "Nos serviettes comprennent des serviettes de golf, de sport et de gym, de plage et à mains en tissu éponge de coton, en velours et en microfibre. Ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Choisir la bonne serviette", p: [
        "Les serviettes de golf sont compactes, souvent avec un œillet et un crochet pour les attacher à un sac. Les serviettes de sport sont un peu plus grandes et sèchent rapidement, idéales pour les gyms, les studios de yoga et les équipes. Les serviettes de plage sont grandes et absorbantes pour les piscines, les lacs et les plages. Les serviettes en tissu éponge de coton sont épaisses et absorbantes, les serviettes en velours ont une surface lisse qui met magnifiquement en valeur la décoration, et les serviettes en microfibre sont légères, sèchent rapidement et se rangent facilement.",
      ] },
      { h: "Décorer les serviettes", p: [
        "La broderie est le choix le plus durable pour les serviettes, car elle résiste aux lavages fréquents et tient bien sur les boucles épaisses du tissu éponge. Elle est habituellement placée le long de l'ourlet ou dans un coin. Sur le velours et la microfibre lisse, les designs imprimés sont aussi très nets et permettent des logos en couleurs. Un logo net et centré près de l'ourlet a l'air professionnel sur les serviettes de golf et de sport.",
        "Choisissez une couleur de serviette qui contraste avec votre logo, ou utilisez une broderie ton sur ton pour une allure discrète et haut de gamme.",
      ] },
      { h: "Des serviettes pour le golf, les équipes et les centres de villégiature", p: [
        "Les tournois de golf incluent souvent une serviette à leur image dans chaque sac-cadeau des joueurs, et les boutiques de golf en vendent toute l'année. Les équipes sportives et les gyms distribuent des serviettes de sport aux membres et aux athlètes. Les centres de villégiature, les spas et les hôtels utilisent des serviettes à leur image pour rehausser l'expérience client et les vendent à leur boutique. Les clubs de natation et les camps d'été offrent des serviettes de plage en souvenir aux membres et aux campeurs.",
        "Les serviettes sont de taille unique : elles sont donc faciles à commander en quantité et à expédier sans questions de tailles.",
      ] },
      ORDER("Commandez vos serviettes personnalisées"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la meilleure décoration pour les serviettes?", a: "La broderie est la plus durable sur les serviettes en tissu éponge. L'impression fonctionne bien sur le velours et la microfibre pour les designs en couleurs." },
      { q: "Les serviettes de golf conviennent-elles aux tournois?", a: "Oui. Les serviettes de golf sont un incontournable des sacs-cadeaux des joueurs et des boutiques de golf." },
      { q: "Quel tissu de serviette sèche le plus vite?", a: "La microfibre sèche le plus vite et prend peu de place, ce qui convient au sport et aux voyages." },
    ],
  },
};

export default ACCESSORIES;
