// Texte guide + FAQ (fr-CA) : vêtements d'extérieur et bas. Mêmes clés que ../apparel-outer-bottoms.js.
const DECO_FAQ = { q: "Quelle méthode de décoration dois-je choisir?", a: "L'impression DTF convient aux designs en couleurs et aux petites quantités, sans minimum. La sérigraphie offre le meilleur rapport qualité-prix pour 25 pièces et plus avec 1 à 4 couleurs d'encre. La broderie (10 pièces et plus) donne un fini brodé haut de gamme, idéal pour les manteaux, les vestes et les vêtements de travail." };
const PREVIEW_FAQ = { q: "Puis-je voir mon logo sur le vêtement avant de commander?", a: "Oui. Notre studio de design vous permet de téléverser votre logo, de le placer sur le vêtement, de le redimensionner et de le prévisualiser à l'échelle sur la couleur choisie avant de l'ajouter au panier." };
// En français, le titre complet est passé tel quel (accord en genre et en nombre).
const ORDER = (h) => ({ h, p: [
  "Parcourez les modèles ci-dessus, ouvrez un produit et commencez votre design. Le prix par pièce s'affiche instantanément et baisse à mesure que la quantité augmente, et les frais de préparation éventuels sont clairement indiqués avant de passer à la caisse. Nous décorons à Mississauga, en Ontario, et livrons partout au Canada. Si vous avez besoin d'aide pour choisir un modèle, une gamme de tailles ou une méthode de décoration, appelez ou écrivez à notre équipe.",
] });

const OUTER_BOTTOMS = {
  outerwear: {
    sections: [
      { h: "Manteaux, vestes et vêtements d'extérieur personnalisés", p: [
        "Les vêtements d'extérieur sont la couche la plus visible que porte votre équipe. Au Canada, les manteaux, les vestes et le molleton se portent une bonne partie de l'année : un logo sur un vêtement d'extérieur est donc vu sur les chantiers, lors d'événements, le long des terrains et en ville pendant des mois. Les vêtements d'extérieur personnalisés gardent votre équipe au chaud et au sec tout en présentant une allure professionnelle et unifiée aux clients.",
        "Notre département Vêtements d'extérieur couvre tout, des coupe-vent légers et des imperméables aux manteaux isolés, au molleton, aux surchemises, aux vêtements de travail robustes et aux vestes. Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo, placez-le et prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes.",
      ] },
      { h: "Ce que vous trouverez ici", list: [
        "Manteaux : manteaux isolés, coquilles souples et manteaux décontractés pour le froid et les tenues d'entreprise",
        "Molleton : manteaux et chandails en molleton chauds pour la superposition",
        "Imperméables : coquilles imperméables pour le temps pluvieux",
        "Surchemises : surchemises épaisses pour un look robuste et décontracté",
        "Coupe-vent : manteaux légers résistants au vent pour le printemps, l'automne et le sport",
        "Vêtements de travail : manteaux durables conçus pour les gens de métier et les équipes extérieures",
        "Vestes : vestes isolées, en molleton et en coquille souple pour garder le torse au chaud tout en libérant les bras",
      ], p: [] },
      { h: "Décorer les vêtements d'extérieur", p: [
        "La broderie est le choix le plus populaire pour les manteaux et les vestes. Elle donne un fini haut de gamme et durable qui résiste aux intempéries et à l'usure, et elle commence à 10 pièces. Un logo sur le cœur est l'emplacement classique, souvent avec un plus grand logo ou le nom de l'entreprise au dos pour la visibilité. L'impression DTF offre des logos en couleurs sans minimum et fonctionne sur beaucoup de tissus d'extérieur, ce qui en fait un bon choix pour les petites équipes et les designs détaillés. La sérigraphie convient aux plus grosses commandes de 25 pièces et plus lorsque le tissu le permet.",
        "Certains tissus techniques, comme les coquilles imperméables avec enduit, ont des exigences particulières. Chaque page produit indique les méthodes offertes, et notre équipe peut vous conseiller la meilleure option pour un modèle donné.",
      ] },
      { h: "Choisir le bon vêtement d'extérieur", p: [
        "Pensez au climat et au travail. Les équipes extérieures en hiver ont besoin de manteaux isolés ou d'un molleton sous une coquille. Le personnel sur le terrain au printemps et à l'automne est à l'aise en coquille souple, en coupe-vent et en veste. Les imperméables sont essentiels dans les climats humides et lors des événements extérieurs. Les équipes d'entreprise préfèrent souvent les coquilles souples et les manteaux matelassés, élégants par-dessus une tenue de ville décontractée.",
        "La superposition est l'approche la plus flexible pour le climat canadien. Un molleton ou une veste par-dessus un t-shirt à manches longues ou un polo, avec une coquille contre le vent et la pluie, s'ajuste aux conditions au fil de la journée et des saisons.",
      ] },
      { h: "Les vêtements d'extérieur en cadeau", p: [
        "Les manteaux et les vestes à votre image sont parmi les cadeaux d'entreprise les plus appréciés. Ils sont pratiques, se portent pendant des années et sont visibles chaque fois qu'on les porte. Beaucoup d'entreprises offrent des coquilles souples brodées ou des vestes matelassées au personnel pendant les fêtes, aux nouveaux employés dans leur trousse d'accueil, ou à leurs meilleurs clients et partenaires. Comme les vêtements d'extérieur de qualité durent, le coût par utilisation est très bas.",
      ] },
      ORDER("Commandez vos vêtements d'extérieur personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quel est le meilleur emplacement pour le logo d'un manteau?", a: "Le côté gauche de la poitrine est l'emplacement classique. Un plus grand logo ou le nom de l'entreprise sur le haut du dos ajoute de la visibilité." },
      { q: "Les manteaux imperméables peuvent-ils être décorés?", a: "Beaucoup le peuvent, mais certains tissus enduits ont des limites. Chaque page produit indique les méthodes de décoration offertes, et notre équipe peut vous conseiller." },
      { q: "Les manteaux font-ils de bons cadeaux d'entreprise?", a: "Oui. Les coquilles souples, les vestes et le molleton brodés sont pratiques, durables et parmi les cadeaux à votre image les plus appréciés." },
    ],
  },

  jackets: {
    sections: [
      { h: "Manteaux personnalisés avec votre logo", p: [
        "Un manteau personnalisé garde votre équipe au chaud et rend votre marque visible partout où elle va. Les manteaux brodés sont portés par les entrepreneurs et les techniciens lors des appels de service, par les équipes de livraison et de transport, par les entraîneurs et les équipes sportives le long des terrains, et par les équipes d'entreprise lors d'événements et au bureau. Comme on porte un manteau tous les jours pendant les mois froids, c'est l'un des vêtements qui offrent la visibilité de marque la plus durable.",
        "Choisissez un modèle de manteau et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de manteaux", p: [
        "Les manteaux en coquille souple sont légers, extensibles et résistants au vent et à l'eau, ce qui en fait un choix polyvalent pour le printemps, l'automne et les journées d'hiver douces. Les manteaux isolés et doudounes offrent une vraie chaleur pour le froid et le travail extérieur. Les manteaux matelassés sont élégants par-dessus une tenue de ville décontractée. Les blousons aviateur et les manteaux décontractés conviennent aux équipes, aux écoles et à la marchandise. Vérifiez sur chaque page produit le tissu, l'isolation, la résistance à l'eau, les poches et les options de capuchon.",
        "Beaucoup de modèles sont offerts en coupes pour hommes et pour femmes, et certains en tailles pour jeunes, pour que vous puissiez habiller tout le monde de façon assortie.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix classique et durable pour les manteaux",
        "Impression DTF : logos en couleurs sans minimum, sur les tissus compatibles",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs, pour les plus grosses commandes lorsque le tissu le permet",
      ], p: [
        "Un logo sur le cœur est la norme, et un grand logo ou le nom de l'entreprise au dos donne plus de visibilité à distance, ce qui est particulièrement utile pour les équipes de travail et de service.",
      ] },
      { h: "Qui commande des manteaux personnalisés?", p: [
        "Les entreprises de construction, d'aménagement paysager, de déneigement et de métiers commandent des manteaux pour que leurs équipes soient au chaud et identifiables sur les chantiers. Les équipes de gestion immobilière et de sécurité les utilisent comme uniformes. Les écoles et les équipes sportives commandent des manteaux pour les entraîneurs et les joueurs. Les équipes d'entreprise portent des coquilles souples lors d'événements, de salons et de rencontres extérieures. Beaucoup d'entreprises offrent aussi des manteaux en cadeau pour les fêtes ou les étapes importantes, car un manteau de qualité se porte pendant des années.",
      ] },
      { h: "Conseils pour choisir vos manteaux", p: [
        "Adaptez le manteau aux conditions de travail de votre équipe. Si le personnel passe de l'intérieur à l'extérieur, une coquille souple ou un manteau isolé léger évite la surchauffe. Pour de longues heures dehors en hiver, choisissez un manteau isolé avec capuchon, et pensez à l'associer à une couche de molleton. Les couleurs foncées cachent la saleté et l'usure; les couleurs vives améliorent la visibilité. Pour les équipes qui travaillent près de la circulation, voyez notre catégorie Haute visibilité et sécurité pour des manteaux haute visibilité conformes.",
        "Consultez le guide des tailles attentivement, et pensez à commander une taille de plus pour le personnel qui porte des couches épaisses en dessous.",
      ] },
      { h: "Entretenir vos manteaux", p: [
        "Suivez l'étiquette d'entretien de chaque manteau. La plupart peuvent être lavés au cycle délicat à l'eau froide, fermetures éclair fermées, puis suspendus ou séchés à basse température. Évitez l'assouplissant sur les tissus techniques, car il peut réduire la résistance à l'eau. La broderie est durable et garde sa forme au fil des nettoyages, pour que votre logo reste net saison après saison.",
      ] },
      ORDER("Commandez vos manteaux personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qu'un manteau en coquille souple?", a: "Un manteau léger et extensible qui résiste au vent et à la pluie légère. Il est polyvalent pour le printemps, l'automne et les journées d'hiver douces." },
      { q: "Dois-je commander les manteaux une taille plus grande?", a: "Si le personnel porte des couches épaisses en dessous, une taille de plus peut être plus confortable. Consultez chaque guide des tailles." },
      { q: "Avez-vous des manteaux haute visibilité?", a: "Oui, voyez notre catégorie Haute visibilité et sécurité, sous Protection personnelle." },
    ],
  },

  "outerwear-fleece": {
    sections: [
      { h: "Manteaux et chandails en molleton personnalisés", p: [
        "Le molleton est chaud, doux, léger et sèche rapidement, ce qui en fait l'une des couches les plus pratiques pour le climat canadien. Un manteau en molleton se porte seul les journées fraîches ou sous une coquille en hiver. Avec un logo brodé, le molleton devient un uniforme confortable pour les équipes extérieures, les entraîneurs, le personnel scolaire, les équipes de commerces et les bureaux, et un cadeau populaire pour les employés et les clients.",
        "Choisissez un modèle en molleton et une couleur dans notre studio de design, téléversez votre logo, placez-le et prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles en molleton", p: [
        "Vous trouverez des manteaux en molleton à zip intégral, des chandails à quart de zip et à demi-zip, et des vestes en molleton dans une gamme de poids. Le micromolleton est mince et léger, idéal sous un manteau. Le molleton mi-lourd est assez chaud pour se porter seul au printemps et à l'automne. Le molleton épais et de style sherpa offre plus de chaleur et une sensation haut de gamme. Vérifiez sur chaque page produit le poids du tissu, les poches et la coupe.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix le plus populaire pour le molleton",
        "Impression DTF : logos en couleurs sans minimum sur les molletons compatibles",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs, lorsque la surface du molleton le permet",
      ], p: [
        "Le molleton a une surface douce et texturée, alors la broderie donne habituellement le résultat le plus net et le plus durable. Un logo sur le cœur est classique; ajoutez un logo au dos pour la visibilité.",
      ] },
      { h: "Qui commande du molleton personnalisé?", p: [
        "Les équipes d'aménagement paysager et de construction portent le molleton sous les vestes haute visibilité et les coquilles. Les écoles et les garderies en habillent le personnel pour la surveillance extérieure. Les entraîneurs et les équipes sportives le portent le long des terrains. Les commerces et les centres de jardinage l'utilisent comme uniforme par temps frais. Les équipes d'entreprise offrent des manteaux en molleton en cadeau et les portent lors d'événements extérieurs. Comme le molleton est confortable et polyvalent, c'est l'un des vêtements à votre image les plus portés.",
      ] },
      { h: "La superposition avec le molleton", p: [
        "Le molleton donne le meilleur de lui-même dans un système de couches. Commencez par un t-shirt ou un polo, ajoutez un molleton pour la chaleur et une coquille ou un imperméable quand le vent ou la pluie arrive. Cette flexibilité permet à votre équipe de s'ajuster au fil de la journée en passant de l'intérieur à l'extérieur. Si vous montez un uniforme pour le froid, choisissez un molleton et une coquille aux couleurs coordonnées avec des logos assortis.",
        "Pour les tailles, rappelez-vous que le molleton peut se porter par-dessus des couches plus épaisses. Consultez chaque guide des tailles et pensez à une taille de plus pour les équipes extérieures.",
      ] },
      { h: "Entretenir le molleton", p: [
        "Lavez le molleton à l'envers à l'eau froide, fermetures éclair fermées, et séchez à basse température ou à l'air libre. Évitez la chaleur élevée et l'assouplissant, qui peuvent causer du boulochage et réduire la douceur. La broderie résiste bien au lavage et garde votre logo net pendant de nombreuses saisons.",
      ] },
      ORDER("Commandez votre molleton personnalisé"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "La broderie ou l'impression convient-elle mieux au molleton?", a: "La broderie donne habituellement le résultat le plus net et le plus durable sur le molleton texturé. L'impression DTF est offerte pour les logos en couleurs sur les tissus compatibles." },
      { q: "Qu'est-ce que le micromolleton?", a: "Un molleton mince et léger, idéal à porter sous un manteau tout en ajoutant de la chaleur." },
      { q: "Comment éviter le boulochage du molleton?", a: "Lavez-le à l'envers à l'eau froide, évitez l'assouplissant et séchez-le à basse température ou à l'air libre." },
    ],
  },

  "rain-coats": {
    sections: [
      { h: "Imperméables et coquilles imperméables personnalisés", p: [
        "Quand le temps tourne à la pluie, un bon imperméable garde votre équipe au sec, à l'aise et productive. Les imperméables personnalisés sont essentiels pour les équipes extérieures, les livreurs, les paysagistes, le personnel d'événements, les guides, les équipes de sécurité et tous ceux qui travaillent sous la pluie et le vent. Avec votre logo sur la poitrine ou au dos, votre équipe reste identifiable et professionnelle même par le pire temps.",
        "Choisissez un modèle d'imperméable et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Caractéristiques des imperméables", p: [
        "Les imperméables vont des coquilles légères compressibles aux manteaux imperméables plus épais. Recherchez des caractéristiques comme les coutures scellées ou thermocollées, les capuchons réglables, les rabats tempête sur les fermetures éclair, la ventilation et les poignets réglables. Certains modèles ont une membrane respirante qui laisse s'échapper l'humidité, ce qui garde au confort pendant le travail physique. Vérifiez sur chaque page produit l'indice d'imperméabilité, les détails du tissu et la coupe.",
        "Les imperméables se portent habituellement par-dessus d'autres couches, alors consultez le guide des tailles et pensez à commander une taille de plus pour les équipes qui portent du molleton ou un kangourou en dessous.",
      ] },
      { h: "Décorer les tissus imperméables", list: [
        "Broderie : 10 pièces et plus sur les coquilles compatibles, un fini durable et haut de gamme",
        "Impression DTF : logos en couleurs sans minimum sur les tissus compatibles",
      ], p: [
        "Les tissus imperméables ont des enduits et des membranes, alors la méthode de décoration compte. La broderie crée de petits trous d'aiguille, ce qui convient habituellement aux logos sur la poitrine, mais peut nuire à l'imperméabilité des coquilles très techniques. L'impression DTF est appliquée par chaleur et pression et fonctionne sur beaucoup de tissus enduits. Chaque page produit indique les méthodes offertes, et notre équipe peut vous recommander la meilleure option.",
      ] },
      { h: "Qui commande des imperméables?", p: [
        "Les entreprises d'aménagement paysager, de construction et d'entretien immobilier gardent un imperméable pour chaque membre de l'équipe. Les équipes de livraison et de messagerie les portent les jours de pluie. Les terrains de golf, les marinas, les campings et les voyagistes en fournissent à leur personnel. Les organisateurs d'événements en commandent pour les bénévoles des festivals et des courses en plein air. Les écoles et les camps en fournissent pour les activités extérieures. Des vêtements de pluie à votre image montrent aux clients que votre équipe est prête et professionnelle par tous les temps.",
      ] },
      { h: "La visibilité sous la pluie", p: [
        "La pluie réduit la visibilité, alors le choix de couleur compte. Les couleurs vives comme le jaune, l'orange et le vert lime sont plus faciles à voir par temps gris, ce qui est important pour les équipes qui travaillent près des routes ou de la machinerie. Pour le travail qui exige des vêtements haute visibilité certifiés, voyez notre catégorie Haute visibilité et sécurité. Pour les équipes d'entreprise et d'accueil, les couleurs foncées comme le noir et le marine sont élégantes et cachent l'usure.",
      ] },
      { h: "Entretenir les imperméables", p: [
        "Suivez l'étiquette d'entretien. La plupart des imperméables se lavent délicatement à l'eau froide avec un détergent doux et se suspendent pour sécher. Évitez l'assouplissant et la chaleur élevée, qui peuvent abîmer les enduits imperméables. Retraiter la surface de temps en temps avec un vaporisateur imperméabilisant aide l'eau à perler et garde le manteau performant.",
      ] },
      ORDER("Commandez vos imperméables personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "La broderie nuit-elle à l'imperméabilité?", a: "La broderie crée de petits trous d'aiguille. C'est habituellement correct pour les logos sur la poitrine, mais sur les coquilles très techniques, l'impression DTF peut être un meilleur choix. Notre équipe peut vous conseiller." },
      { q: "Faut-il commander les imperméables une taille plus grande?", a: "S'ils se portent par-dessus un molleton ou un kangourou, une taille de plus est souvent plus confortable. Consultez chaque guide des tailles." },
      { q: "Quelles couleurs sont les plus visibles sous la pluie?", a: "Les couleurs vives comme le jaune, l'orange et le vert lime sont les plus faciles à voir. Pour la haute visibilité certifiée, voyez notre catégorie Haute visibilité et sécurité." },
    ],
  },

  "shirt-jackets": {
    sections: [
      { h: "Surchemises personnalisées", p: [
        "Les surchemises combinent l'allure d'une chemise épaisse en flanelle ou en sergé avec la chaleur d'un manteau léger. Elles sont robustes, confortables et stylées, ce qui en fait des favorites pour les gens de métier, les microbrasseries, les cafés, les marques de plein air, les studios créatifs et les équipes d'entreprise décontractées. Avec un logo brodé ou un design de style écusson, une surchemise donne à votre équipe un look de vêtement de travail moderne.",
        "Choisissez un modèle de surchemise et une couleur dans notre studio de design, téléversez votre logo, placez-le et prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Modèles et tissus", p: [
        "Les surchemises sont offertes en flanelles épaisses, en sergés brossés, en toile et en versions matelassées ou doublées de sherpa pour plus de chaleur. La plupart ont un devant à boutons ou à boutons-pression, des poches poitrine et une coupe décontractée qui se superpose aux t-shirts et aux kangourous. Vérifiez sur chaque page produit le poids du tissu, la doublure, les poches et les couleurs offertes.",
        "Comme les surchemises se portent par-dessus d'autres couches, consultez le guide des tailles et tenez compte des couches que votre équipe portera en dessous.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, idéale pour les logos sur la poitrine au-dessus ou à côté des poches",
        "Impression DTF : logos en couleurs sans minimum, idéale pour les designs au dos",
      ], p: [
        "Les poches poitrine et les pattes de boutonnage influencent l'emplacement du logo. Un logo au-dessus de la poche gauche, sur le rabat de la poche ou sur le haut du dos fonctionne bien. Les designs brodés conviennent au look texturé et patrimonial de la flanelle et du sergé.",
      ] },
      { h: "Qui commande des surchemises?", p: [
        "Les charpentiers, les électriciens et les entrepreneurs les portent comme couche d'uniforme robuste. Les microbrasseries, les distilleries, les torréfacteurs et les restaurants les utilisent pour le personnel et les vendent comme marchandise. Les marques de plein air, les pourvoiries et les entreprises de la région des chalets adorent leur style patrimonial. Les agences créatives et les entreprises techno les choisissent comme vêtements d'équipe décontractés et modernes. Les surchemises sont aussi des cadeaux populaires, car elles se portent au quotidien en dehors du travail.",
      ] },
      { h: "Idées de design", p: [
        "Les surchemises conviennent aux designs sobres d'inspiration patrimoniale : un logo brodé simple, un emblème de style écusson ou le nom de votre entreprise dans une police classique. Un fil ton sur ton donne une allure discrète et haut de gamme, alors qu'un fil contrastant fait ressortir le logo. Pour la marchandise, un plus grand design brodé ou imprimé au dos fait une déclaration. Prévisualisez plusieurs combinaisons de couleurs dans le studio de design avant de commander.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les surchemises à l'eau froide et suspendez-les ou séchez-les à basse température pour éviter le rétrécissement, surtout pour la flanelle de coton. Les modèles doublés et matelassés peuvent demander un cycle délicat. La broderie résiste bien au lavage et garde sa texture avec le temps.",
      ] },
      ORDER("Commandez vos surchemises personnalisées"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qu'une surchemise?", a: "Une chemise-veste : une couche épaisse de style chemise, souvent en flanelle ou en sergé, qui se porte comme un manteau léger." },
      { q: "Où placer mon logo sur une surchemise?", a: "Au-dessus de la poche poitrine gauche, sur le rabat de la poche ou sur le haut du dos." },
      { q: "Les surchemises conviennent-elles à la marchandise?", a: "Oui. Leur style patrimonial en fait une marchandise populaire pour les microbrasseries, les cafés et les marques de plein air." },
    ],
  },

  windbreakers: {
    sections: [
      { h: "Coupe-vent personnalisés", p: [
        "Les coupe-vent sont des manteaux légers qui bloquent le vent et la pluie légère sans ajouter de volume. Ils sont parfaits pour le printemps et l'automne, les soirées fraîches d'été, les événements extérieurs et le sport, et ils se compriment facilement pour les voyages. Les coupe-vent personnalisés sont populaires auprès des équipes sportives, des entraîneurs, des tournois de golf, des clubs de course, des groupes scolaires, du personnel d'événements et des équipes d'entreprise qui veulent une couche sportive à leur image.",
        "Choisissez un modèle de coupe-vent et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de coupe-vent", p: [
        "Les modèles comprennent des manteaux à zip intégral, des anoraks à quart de zip et à demi-zip, et des manteaux compressibles qui se rangent dans une poche. Beaucoup ont un capuchon, une doublure en filet pour la respirabilité et des poignets élastiques ou réglables. Les tissus sont habituellement en nylon ou en polyester léger avec un fini coupe-vent, souvent déperlant. Vérifiez sur chaque page produit les caractéristiques et la coupe.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos en couleurs sans minimum sur les tissus légers",
        "Broderie : 10 pièces et plus pour un logo haut de gamme sur la poitrine, sur les modèles compatibles",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs lorsque le tissu le permet",
      ], p: [
        "Les tissus légers des coupe-vent sont minces, alors les petits logos brodés et les impressions souples donnent le meilleur résultat. Un logo sur la poitrine avec un plus grand design au dos est une disposition populaire pour les équipes et les événements.",
      ] },
      { h: "Qui commande des coupe-vent?", p: [
        "Les équipes sportives et les entraîneurs les portent pour l'échauffement et le long des terrains. Les tournois de golf en offrent aux joueurs et aux bénévoles. Les clubs de course et de vélo les utilisent pour s'entraîner par temps frais. Les écoles en commandent pour les équipes, les voyages et le personnel. Les organisateurs d'événements en habillent les bénévoles pour les événements du printemps et de l'automne. Les équipes d'entreprise les portent lors des rassemblements extérieurs, des retraites et des salons. Leur légèreté et leur compressibilité les rendent faciles à apporter partout.",
      ] },
      { h: "Conseils de design", p: [
        "Les coupe-vent ont un look sportif qui convient aux couleurs vives et aux designs épurés. Les couleurs d'équipe avec des logos contrastants fonctionnent bien, et les modèles à blocs de couleurs se démarquent lors des événements. Gardez le texte et les logos proportionnés au tissu léger. Utilisez un fichier en haute résolution ou vectoriel et prévisualisez votre design sur la couleur choisie dans le studio avant de commander.",
        "Pour les groupes mixtes, consultez le guide des tailles et commandez un éventail de tailles. Les coupe-vent se portent habituellement par-dessus des couches légères, alors la taille habituelle convient à la plupart des gens.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les coupe-vent à l'eau froide au cycle délicat, fermetures éclair fermées, et suspendez-les pour sécher. Évitez la chaleur élevée et l'assouplissant, qui peuvent nuire aux finis déperlants et aux impressions.",
      ] },
      ORDER("Commandez vos coupe-vent personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les coupe-vent sont-ils imperméables?", a: "La plupart sont coupe-vent et déperlants pour la pluie légère. Pour la pluie forte, voyez notre catégorie Imperméables." },
      { q: "Qu'est-ce qu'un anorak?", a: "Un coupe-vent à enfiler avec une fermeture éclair partielle, souvent avec un capuchon et une poche avant." },
      { q: "La broderie est-elle possible sur les coupe-vent minces?", a: "Oui, sur les modèles compatibles. Les petits logos conviennent mieux aux tissus légers, et l'impression DTF est une option souple." },
    ],
  },

  "outerwear-workwear": {
    sections: [
      { h: "Manteaux de travail personnalisés", p: [
        "Les vêtements de travail d'extérieur sont conçus pour ceux qui travaillent de leurs mains. Les manteaux robustes en toile, en coutil et en tissu indéchirable résistent à l'abrasion, au vent et au froid, avec des coutures renforcées, des poches utilitaires et des fermetures éclair durables conçues pour un usage quotidien sur les chantiers. Avec le logo de votre entreprise brodé sur la poitrine ou imprimé au dos, les vêtements de travail font de votre équipe une équipe professionnelle et identifiable.",
        "Choisissez un modèle de vêtement de travail et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Caractéristiques des vêtements de travail", p: [
        "Recherchez des tissus épais comme le coutil de coton et la toile, des doublures isolées ou matelassées pour le froid, des coudes et des poignets renforcés, des poches pour outils et téléphone, et des capuchons pour plus de protection. Certains modèles ont un fini hydrofuge. Vérifiez sur chaque page produit le tissu, l'isolation, les poches et la coupe, et demandez-vous si votre équipe portera un kangourou ou un molleton en dessous.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix le plus durable pour les tissus de travail épais",
        "Impression DTF : logos en couleurs sans minimum sur les tissus compatibles",
      ], p: [
        "La broderie résiste le mieux à l'abrasion et aux lavages fréquents que subissent les vêtements de travail. Un logo sur le cœur avec le nom de votre entreprise ou votre numéro de téléphone au dos donne une visibilité maximale sur les chantiers.",
      ] },
      { h: "Qui commande des vêtements de travail?", p: [
        "Les entreprises de construction, les entrepreneurs généraux, les charpentiers, les électriciens, les plombiers, les techniciens en chauffage et climatisation, les paysagistes, les couvreurs, les équipes de déneigement, les entrepôts, les fermes et les équipes municipales comptent tous sur des vêtements de travail durables. Les manteaux à votre image aident les clients à reconnaître votre équipe sur place, soutiennent une image professionnelle quand les équipes visitent des maisons et des entreprises, et renforcent la fierté au sein de l'équipe.",
      ] },
      { h: "Monter un uniforme d'équipe", p: [
        "Un uniforme complet pour le froid peut comprendre un t-shirt ou un chandail à manches longues à votre image, une couche de kangourou ou de molleton et un manteau de travail par-dessus, le tout dans des couleurs coordonnées avec le même logo. Pour les équipes qui travaillent près de la circulation ou de la machinerie lourde, ajoutez des vestes ou des manteaux haute visibilité certifiés de notre catégorie Haute visibilité et sécurité. Notez la taille de chaque travailleur et commandez quelques pièces de rechange pour que des remplacements soient prêts quand l'équipement s'use.",
        "Les couleurs foncées comme le brun, le noir, le charbon et le marine cachent la saleté et l'usure, alors que les couleurs vives améliorent la visibilité.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Brossez la saleté avant le lavage, lavez à l'eau froide avec les fermetures éclair et les boutons-pression fermés, et suspendez ou séchez à basse température. La toile épaisse s'assouplit avec les lavages. La broderie garde son allure au fil des nettoyages, pour que votre logo reste net pendant toute la vie du manteau.",
      ] },
      ORDER("Commandez vos manteaux de travail personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle décoration est la plus durable sur les vêtements de travail?", a: "La broderie résiste le mieux à l'abrasion et aux lavages fréquents sur la toile épaisse et le coutil." },
      { q: "Dois-je ajouter mon numéro de téléphone sur les manteaux de travail?", a: "Beaucoup d'entreprises ajoutent leur nom et leur numéro de téléphone ou leur site Web au dos, ce qui transforme chaque manteau en publicité sur les chantiers." },
      { q: "Avez-vous des vêtements de travail haute visibilité?", a: "Oui, voyez notre catégorie Haute visibilité et sécurité pour des vestes et des manteaux haute visibilité." },
    ],
  },

  vests: {
    sections: [
      { h: "Vestes personnalisées", p: [
        "Les vestes gardent le torse au chaud tout en laissant les bras libres de bouger, ce qui en fait l'une des couches les plus pratiques pour le travail actif et le temps changeant. Une veste personnalisée avec un logo brodé est une favorite des équipes d'entreprise, des courtiers immobiliers, des conseillers financiers, des tournois de golf, du personnel des commerces et des centres de jardinage, des entraîneurs et des équipes extérieures. Les vestes se superposent facilement aux polos, aux chemises habillées, aux kangourous et aux manches longues, et se portent sous une coquille en hiver.",
        "Choisissez un modèle de veste et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Modèles de vestes", p: [
        "Les vestes matelassées et de type doudoune offrent une isolation légère et un look moderne. Les vestes en coquille souple résistent au vent et à la pluie légère et ont un fini lisse et professionnel. Les vestes en molleton sont douces, chaudes et décontractées. Les vestes de travail en toile ou en coutil sont conçues pour les chantiers. Vérifiez sur chaque page produit l'isolation, les poches, le tissu et la coupe.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix classique pour un logo professionnel sur la poitrine",
        "Impression DTF : logos en couleurs sans minimum sur les tissus compatibles",
      ], p: [
        "Le logo sur le cœur est la norme sur les vestes. Sur les vestes matelassées, les piqûres du matelassage influencent l'emplacement du logo : choisissez une taille qui s'insère entre les piqûres pour un résultat net. Un logo au dos ajoute de la visibilité pour les équipes de travail et le personnel d'événements.",
      ] },
      { h: "Qui commande des vestes personnalisées?", p: [
        "Les équipes d'entreprise portent des vestes brodées de type doudoune ou en coquille souple par-dessus une tenue de ville décontractée, surtout en finance, en immobilier et en techno. Les tournois de golf en offrent aux joueurs et aux commanditaires. Les centres de jardinage, les quincailleries et les marchés publics les utilisent comme uniformes. Les entraîneurs les portent le long des terrains. Les équipes extérieures les superposent à un kangourou pour plus de chaleur sans gêner les mouvements. Les vestes sont aussi parmi les cadeaux d'entreprise les plus populaires.",
      ] },
      { h: "Cadeaux et uniformes", p: [
        "Les vestes font d'excellents cadeaux, car elles conviennent à une grande variété de morphologies et de garde-robes. Une veste matelassée ou en coquille souple avec un logo brodé discret se porte en dehors du travail, ce qui garde votre marque visible. Pour les uniformes, associez les vestes à des polos ou à des chemises habillées aux couleurs coordonnées, et notez les tailles pour faciliter les nouvelles commandes.",
        "Pour les tailles, tenez compte des couches en dessous. Une veste portée par-dessus un kangourou peut demander une taille de plus, alors qu'une veste portée par-dessus une chemise habillée taille normalement.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les vestes à l'eau froide au cycle délicat, fermetures éclair fermées, et séchez à basse température. Pour les vestes isolées de type doudoune, quelques balles de tennis propres dans la sécheuse aident à redonner du gonflant. Évitez l'assouplissant sur les coquilles souples pour protéger leur résistance à l'eau.",
      ] },
      ORDER("Commandez vos vestes personnalisées"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où placer mon logo sur une veste matelassée?", a: "Sur le côté gauche de la poitrine, dans une taille qui s'insère entre les piqûres du matelassage pour un résultat net." },
      { q: "Les vestes font-elles de bons cadeaux d'entreprise?", a: "Oui. Elles conviennent à beaucoup de morphologies et de garde-robes et sont souvent portées, ce qui garde votre marque visible." },
      { q: "Quelle est la différence entre une veste de type doudoune et une veste en coquille souple?", a: "Une veste de type doudoune est isolée et matelassée pour la chaleur; une veste en coquille souple est lisse, extensible et résiste au vent et à la pluie légère." },
    ],
  },

  bottoms: {
    sections: [
      { h: "Pantalons, shorts et joggers personnalisés", p: [
        "Les bas à votre image complètent le look. Des pantalons molletonnés et des joggers assortis transforment les kangourous d'équipe en ensembles complets, des shorts personnalisés gardent les équipes sportives et les camps au frais en été, des pantalons de travail et des combinaisons durables équipent les équipes pour le travail, et les vêtements de détente font un cadeau douillet ou une gamme de marchandise. Notre département Bas réunit ces catégories pour que vous puissiez habiller votre équipe de la tête aux pieds.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez vos tailles et vos quantités, et le prix se met à jour instantanément, avec des prix plus bas pour les plus grosses commandes. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Ce que vous trouverez ici", list: [
        "Bas de sport : pantalons et shorts techniques pour le sport et l'entraînement",
        "Pantalons molletonnés et joggers : bas en molleton pour les équipes, les écoles et la marchandise",
        "Vêtements de détente : bas doux et décontractés pour le confort et les cadeaux",
        "Pantalons : pantalons de travail et décontractés pour les uniformes",
        "Shorts : shorts athlétiques et décontractés pour les équipes et les événements d'été",
        "Combinaisons : vêtements de travail une pièce pour les gens de métier et les équipes industrielles",
      ], p: [] },
      { h: "Décorer les bas", p: [
        "Les bas ont de plus petites zones de décoration que les hauts, alors les logos sont habituellement placés sur le haut de la cuisse, la hanche ou près de la poche arrière. L'impression DTF fonctionne bien sur le molleton et les tissus techniques, sans minimum. La broderie ajoute une touche haut de gamme aux joggers, aux pantalons molletonnés et aux pantalons de travail, à partir de 10 pièces. La sérigraphie convient aux plus grosses commandes d'équipes de 25 pièces et plus avec un logo simple.",
        "Un petit logo sur la cuisse gauche est l'emplacement classique pour les pantalons molletonnés et les shorts. Les combinaisons offrent des zones à la poitrine et au dos semblables à celles d'un manteau, ce qui les rend faciles à personnaliser pour la visibilité sur les chantiers.",
      ] },
      { h: "Ensembles assortis", p: [
        "Les ensembles assortis sont de plus en plus populaires auprès des équipes, des écoles, des gyms, des marques et pour les cadeaux d'entreprise. Associez un kangourou ou un coton ouaté à col rond à des joggers de la même couleur et avec le même logo pour un look coordonné que les gens adorent porter. Pour les équipes sportives, des shorts et des t-shirts techniques assortis forment un uniforme complet. Commander les hauts et les bas ensemble assure que les couleurs correspondent et simplifie les tailles.",
      ] },
      { h: "Conseils de tailles", p: [
        "Les tailles des bas varient davantage d'un modèle à l'autre que celles des hauts, alors consultez chaque guide des tailles pour le tour de taille, le tour de hanches et l'entrejambe lorsqu'ils sont fournis. Recueillez les tailles des membres de l'équipe d'avance lorsque c'est possible, et commandez quelques pièces de plus dans les tailles courantes. Des tailles pour jeunes sont offertes pour beaucoup de modèles, ce qui facilite l'habillement des équipes scolaires et juniors.",
      ] },
      { h: "Commandez vos bas personnalisés", p: [
        "Parcourez les catégories ci-dessus ou faites défiler tous les produits, ouvrez un modèle et commencez votre design. Le prix par pièce baisse à mesure que la quantité augmente. Communiquez avec notre équipe pour de l'aide avec les tailles, les ensembles ou la décoration.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où vont les logos sur les pantalons et les shorts?", a: "Habituellement sur le haut de la cuisse ou la hanche, la cuisse gauche étant l'emplacement le plus courant." },
      { q: "Puis-je commander des ensembles kangourou et jogger assortis?", a: "Oui. Choisissez un kangourou et un jogger de la même couleur et utilisez le même logo pour un ensemble coordonné." },
      { q: "Avez-vous des tailles pour jeunes?", a: "Beaucoup de bas sont offerts en tailles pour jeunes. Vérifiez les options de tailles de chaque produit." },
    ],
  },

  "activewear-bottoms": {
    sections: [
      { h: "Bas de sport personnalisés", p: [
        "Les pantalons, les shorts et les leggings techniques sont conçus pour le mouvement, l'entraînement et la compétition. Faits de tissus légers, qui évacuent l'humidité et souvent extensibles, ils gardent les athlètes à l'aise et au sec. Les bas de sport personnalisés sont idéaux pour les équipes sportives, les gyms et les studios de mise en forme, les clubs de course, les écoles de danse, les camps d'été et les programmes de mieux-être en entreprise.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles et caractéristiques", p: [
        "Vous trouverez des shorts athlétiques, des pantalons d'entraînement, des pantalons de survêtement et des leggings en tissus techniques. Les caractéristiques peuvent comprendre l'extensibilité pour la liberté de mouvement, des tissus qui évacuent l'humidité et sèchent rapidement, des panneaux en filet pour la ventilation, des poches à glissière et des coupes fuselées ou amples. Vérifiez sur chaque page produit les détails et le guide des tailles, y compris les tailles pour femmes et pour jeunes lorsqu'elles sont offertes.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos souples en couleurs sans minimum, idéale pour les tissus extensibles",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les commandes d'équipes",
        "Broderie : 10 pièces et plus pour de petits logos sur les tissus techniques plus épais",
      ], p: [
        "Les tissus extensibles bougent avec le corps, alors les décorations souples comme les impressions DTF sont habituellement le meilleur choix. Placez les logos sur le haut de la cuisse ou la hanche, loin des coutures.",
      ] },
      { h: "Qui commande des bas de sport?", p: [
        "Les équipes sportives commandent des shorts et des pantalons de survêtement assortis pour les entraînements et les matchs. Les gyms et les studios vendent des shorts et des leggings à leur image à leurs membres. Les équipes de danse et de cheerleading portent des bas coordonnés pour les pratiques et les spectacles. Les clubs de course et les organisateurs de courses les ajoutent aux trousses d'équipe. Les camps d'été habillent leur personnel de shorts confortables. Les programmes de mieux-être en entreprise offrent des vêtements de sport en récompense des défis de mise en forme.",
      ] },
      { h: "Monter une trousse d'équipe", p: [
        "Une trousse d'équipe complète comprend souvent des t-shirts ou des camisoles techniques, des shorts ou des pantalons de survêtement, et une couche d'échauffement comme un kangourou ou un coupe-vent, le tout aux couleurs de l'équipe avec des logos assortis. Commander la trousse en une fois assure que les couleurs s'agencent et facilite les tailles. Recueillez la taille de chaque joueur d'avance et commandez quelques pièces de rechange pour les nouveaux membres.",
        "Des couleurs d'équipe vives et des logos contrastants rendent votre équipe facile à repérer lors des tournois et des événements.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les bas techniques à l'envers à l'eau froide et suspendez-les ou séchez-les à basse température. Évitez l'assouplissant, qui peut réduire l'évacuation de l'humidité, et la chaleur élevée, qui peut abîmer les fibres extensibles et les impressions.",
      ] },
      ORDER("Commandez vos bas de sport personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle décoration convient le mieux aux tissus extensibles?", a: "L'impression DTF est souple et bouge avec les tissus extensibles, ce qui en fait le meilleur choix pour la plupart des bas de sport." },
      { q: "Où placer les logos sur les shorts?", a: "Sur le haut de la cuisse ou la hanche, loin des coutures et des poches." },
      { q: "Puis-je commander une trousse d'équipe complète?", a: "Oui. Combinez hauts, bas et couches d'échauffement aux couleurs assorties avec le même logo." },
    ],
  },

  "sweatpants-joggers": {
    sections: [
      { h: "Pantalons molletonnés et joggers personnalisés", p: [
        "Les pantalons molletonnés et les joggers sont des essentiels du confort. Associés à un kangourou ou à un coton ouaté à col rond assorti, ils forment un ensemble coordonné qu'adorent les équipes, les écoles, les gyms, les marques et les entreprises. Les joggers personnalisés sont populaires comme vêtements d'échauffement d'équipe, vêtements d'esprit d'équipe, marchandise, cadeaux de détente et uniformes confortables pour les milieux de travail décontractés.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Pantalons molletonnés ou joggers?", p: [
        "Les pantalons molletonnés classiques ont une jambe ample, droite ou ouverte, et sont reconnus pour leur confort. Les joggers ont une jambe fuselée avec des poignets élastiques ou côtelés à la cheville, pour un look moderne et sportif qui s'agence bien aux espadrilles. Les deux sont habituellement faits de molleton coton-polyester doux avec une taille élastique et un cordon, et beaucoup ont des poches. Vérifiez sur chaque page produit le poids du tissu, les poches et la coupe.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos en couleurs sans minimum",
        "Broderie : 10 pièces et plus pour un logo haut de gamme sur la cuisse ou la hanche",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les commandes d'équipes et d'écoles",
      ], p: [
        "La cuisse gauche est l'emplacement classique du logo. Certains groupes ajoutent un deuxième design le long de la jambe ou à l'arrière. Gardez les logos loin des poches et des coutures pour un résultat net.",
      ] },
      { h: "Ensembles assortis", p: [
        "Les ensembles kangourou et jogger assortis sont parmi les commandes de vêtements personnalisés les plus populaires. Choisissez la même couleur pour les deux pièces, ou une combinaison contrastante comme un kangourou gris avec des joggers noirs, et utilisez le même logo pour un look coordonné. Les ensembles font d'excellents vêtements d'échauffement d'équipe, des forfaits de marchandise, des cadeaux pour le personnel et des vêtements d'esprit d'équipe pour les écoles et les clubs.",
        "Commander les deux pièces ensemble assure que les couleurs correspondent exactement et simplifie la collecte des tailles.",
      ] },
      { h: "Qui commande des joggers personnalisés?", p: [
        "Les équipes sportives les portent pour les déplacements et l'échauffement. Les écoles et les universités les vendent comme vêtements d'esprit d'équipe. Les gyms et les studios les offrent comme marchandise. Les marques et les créateurs les incluent dans leurs collections. Les entreprises offrent des ensembles de joggers comme cadeaux douillets des fêtes ou dans les trousses d'accueil pour le télétravail. Les écoles de danse et les équipes de cheerleading les portent pour les pratiques et les compétitions.",
      ] },
      { h: "Tailles et entretien", p: [
        "Consultez le guide des tailles pour le tour de taille et l'entrejambe lorsqu'ils sont fournis, et commandez un éventail de tailles pour votre groupe. Des tailles pour jeunes sont offertes pour beaucoup de modèles. Lavez à l'envers à l'eau froide et séchez à basse température pour éviter le rétrécissement et protéger la décoration.",
      ] },
      ORDER("Commandez vos pantalons molletonnés et joggers personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Quelle est la différence entre un pantalon molletonné et un jogger?", a: "Les joggers ont une jambe fuselée avec des poignets à la cheville pour un look moderne. Les pantalons molletonnés ont habituellement une jambe ample, droite ou ouverte." },
      { q: "Où placer mon logo sur des joggers?", a: "La cuisse gauche est l'emplacement classique. Gardez les logos loin des poches et des coutures." },
      { q: "Puis-je commander des ensembles kangourou et jogger assortis?", a: "Oui. Choisissez les deux pièces dans des couleurs assorties avec le même logo pour un ensemble coordonné." },
    ],
  },

  loungewear: {
    sections: [
      { h: "Vêtements de détente personnalisés", p: [
        "Les vêtements de détente misent tout sur le confort. Des bas et des ensembles doux et décontractés, faits pour relaxer à la maison, voyager ou les journées tranquilles, sont populaires comme cadeaux, marchandise et vêtements d'équipe. Des vêtements de détente personnalisés avec un logo discret font un cadeau attentionné pour les employés, un ajout douillet à la gamme de marchandise d'une marque, ou un souvenir confortable pour les événements, les retraites et les équipes.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles et tissus", p: [
        "Les vêtements de détente comprennent des pantalons de détente doux, des shorts décontractés et des ensembles confortables dans des tissus comme le molleton brossé, le coton ouaté bouclé, le jersey et les mélanges doux. Ces tissus sont doux contre la peau et tombent confortablement. Vérifiez sur chaque page produit le tissu, la coupe et la gamme de tailles.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, un logo discret et haut de gamme qui convient aux vêtements de détente",
        "Impression DTF : designs en couleurs sans minimum",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les plus grosses commandes",
      ], p: [
        "Les petits logos sobres conviennent habituellement le mieux aux vêtements de détente. Un logo brodé ton sur ton sur la cuisse ou une petite impression près de la hanche donne une allure haut de gamme digne d'une boutique.",
      ] },
      { h: "Idées de cadeaux", p: [
        "Les vêtements de détente font un excellent cadeau pour les employés, les clients et les membres. Beaucoup d'entreprises envoient des ensembles de détente dans leurs trousses d'accueil pour le télétravail, leurs boîtes-cadeaux des fêtes et leurs forfaits mieux-être. Les spas, les hôtels et les marques de mieux-être vendent des vêtements de détente à leur image à leurs clients. Les cortèges de mariage et les enterrements de vie de jeune fille commandent des ensembles assortis en souvenir. Les équipes et les clubs apprécient des ensembles douillets pour les déplacements et les événements d'équipe.",
        "Associez les pantalons de détente à un kangourou, à un coton ouaté à col rond ou à un t-shirt assorti pour un ensemble complet, et pensez à ajouter une tuque ou une couverture pour un forfait-cadeau haut de gamme.",
      ] },
      { h: "Conseils de design", p: [
        "Gardez des designs minimalistes pour une allure raffinée que les gens porteront volontiers en dehors de la maison. Les couleurs ton sur ton, les petits logos brodés et les teintes neutres douces comme le gris chiné, l'avoine, le marine et le noir sont des choix populaires. Prévisualisez plusieurs options dans le studio de design avant de commander.",
      ] },
      { h: "Tailles et entretien", p: [
        "Les vêtements de détente ont habituellement une coupe ample. Consultez le guide des tailles et commandez un éventail de tailles pour les cadeaux. Lavez à l'eau froide et séchez à basse température ou à l'air libre pour garder les tissus doux et les décorations belles.",
      ] },
      ORDER("Commandez vos vêtements de détente personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les vêtements de détente font-ils un bon cadeau d'entreprise?", a: "Oui. Ils sont confortables, utiles et populaires dans les trousses de télétravail, les boîtes des fêtes et les forfaits mieux-être." },
      { q: "Quel style de logo convient aux vêtements de détente?", a: "Les petits logos sobres, comme une broderie ton sur ton sur la cuisse, donnent une allure haut de gamme digne d'une boutique." },
      { q: "Puis-je créer des ensembles de détente assortis?", a: "Oui. Associez les pantalons de détente à un kangourou, à un coton ouaté à col rond ou à un t-shirt de la même couleur et avec le même logo." },
    ],
  },

  pants: {
    sections: [
      { h: "Pantalons de travail et d'uniforme personnalisés", p: [
        "Les pantalons sont une partie essentielle de tout uniforme. Les pantalons de travail durables équipent les gens de métier et les équipes pour les tâches exigeantes, alors que les pantalons décontractés et de style chino donnent au personnel de l'hôtellerie, des commerces et des services une allure nette et professionnelle. Des pantalons à votre image complètent un uniforme coordonné avec vos polos, vos chemises et vos manteaux.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de pantalons", p: [
        "Les pantalons de travail sont faits de toile, de sergé ou de tissu indéchirable durables, avec des genoux renforcés, des poches à outils et cargo et des porte-marteaux. Les pantalons d'uniforme et de style chino offrent une allure plus épurée pour les postes en contact avec la clientèle. Certains modèles ajoutent de l'extensibilité pour le confort et le mouvement. Vérifiez sur chaque page produit le tissu, les poches, la coupe et les options de tailles, y compris le tour de taille et l'entrejambe lorsqu'ils sont fournis.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, un logo durable sur la hanche, la cuisse ou près de la poche arrière",
        "Impression DTF : logos en couleurs sans minimum sur les tissus compatibles",
      ], p: [
        "Les logos sur les pantalons sont habituellement petits et placés sur le haut de la cuisse, près de la poche avant ou près de la poche arrière. Beaucoup d'entreprises gardent les pantalons unis et personnalisent les hauts, alors que d'autres ajoutent un petit logo pour un uniforme entièrement coordonné.",
      ] },
      { h: "Qui commande des pantalons d'uniforme?", p: [
        "Les entrepreneurs, les électriciens, les plombiers, les paysagistes et les équipes d'entrepôt commandent des pantalons de travail durables pour leurs équipes. Les restaurants, les hôtels et les commerces habillent leur personnel de pantalons d'uniforme uniformes. Les entreprises de nettoyage et d'entretien choisissent des pantalons confortables et résistants pour les longs quarts de travail. Les écoles et les équipes de sécurité les utilisent dans un uniforme complet.",
      ] },
      { h: "Les tailles pour une équipe", p: [
        "Les tailles de pantalons sont plus précises que celles des hauts, alors recueillez le tour de taille et l'entrejambe de chaque membre de l'équipe lorsque c'est possible. Consultez chaque guide des tailles, car les coupes varient d'une marque et d'un modèle à l'autre. Commandez quelques pièces de rechange dans les tailles courantes pour les nouvelles embauches et les remplacements, et notez la taille de chaque personne pour les commandes futures.",
        "Pour un uniforme coordonné, choisissez des pantalons d'une couleur neutre comme le noir, le marine, le kaki ou le charbon, qui s'agence à vos hauts à votre image.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les pantalons de travail à l'eau froide ou tiède selon l'étiquette d'entretien et séchez-les à basse température pour éviter le rétrécissement. Traitez les taches rapidement. La broderie résiste bien aux lavages et à l'usure.",
      ] },
      ORDER("Commandez vos pantalons personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où placer un logo sur un pantalon?", a: "Habituellement sur le haut de la cuisse, près de la poche avant ou près de la poche arrière. Gardez les logos petits." },
      { q: "Quelles couleurs conviennent le mieux aux pantalons d'uniforme?", a: "Les couleurs neutres comme le noir, le marine, le kaki et le charbon s'agencent à la plupart des hauts à votre image et cachent l'usure." },
      { q: "Comment obtenir les bonnes tailles pour mon équipe?", a: "Recueillez le tour de taille et l'entrejambe de chaque personne et consultez le guide des tailles de chaque produit." },
    ],
  },

  shorts: {
    sections: [
      { h: "Shorts personnalisés", p: [
        "Les shorts personnalisés gardent les équipes au frais et assorties par temps chaud. Ils sont un incontournable pour les équipes et les ligues sportives, les camps d'été, les gyms et les studios de mise en forme, les clubs de course, les événements de plage et en plein air, et les uniformes d'été décontractés. Associés à des t-shirts ou des camisoles assortis, les shorts à votre image forment une trousse d'été complète.",
        "Choisissez un modèle et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorés à Mississauga, en Ontario, et livrés partout au Canada.",
      ] },
      { h: "Modèles de shorts", p: [
        "Les shorts athlétiques en tissus techniques légers évacuent l'humidité et sèchent rapidement, ce qui les rend idéaux pour le sport et l'entraînement. Les shorts en molleton et en coton ouaté bouclé sont doux et décontractés, populaires pour la marchandise et la détente. Certains modèles ont des poches, des cordons et des doublures. Vérifiez sur chaque page produit le tissu, la longueur d'entrejambe et la gamme de tailles, y compris les tailles pour jeunes lorsqu'elles sont offertes.",
      ] },
      { h: "Options de décoration", list: [
        "Impression DTF : logos en couleurs sans minimum, idéale sur les tissus techniques",
        "Sérigraphie : 25 pièces et plus avec 1 à 4 couleurs pour les commandes d'équipes",
        "Broderie : 10 pièces et plus pour de petits logos sur le molleton et les tissus plus épais",
      ], p: [
        "La jambe gauche, près de l'ourlet ou de la hanche, est l'emplacement classique du logo. Les équipes ajoutent souvent des numéros ou un deuxième logo à l'arrière ou sur l'autre jambe.",
      ] },
      { h: "Qui commande des shorts personnalisés?", p: [
        "Les équipes de basketball, de soccer, de volleyball et de baseball commandent des shorts assortis pour les entraînements et les matchs. Les camps d'été habillent le personnel et les campeurs. Les gyms et les studios les vendent comme marchandise. Les clubs de course les ajoutent aux trousses de course. Les écoles en commandent pour l'éducation physique et les programmes sportifs. Les entreprises qui travaillent dehors l'été, comme l'aménagement paysager et l'entretien de piscines, peuvent les intégrer à un uniforme d'été lorsque c'est approprié.",
      ] },
      { h: "Trousses d'équipe", p: [
        "Pour les équipes, associez les shorts à des t-shirts techniques, des maillots ou des camisoles aux couleurs assorties, et ajoutez des kangourous ou des coupe-vent pour les journées plus fraîches. Commander toute la trousse en une fois facilite les tailles et assure que les couleurs correspondent. Recueillez les tailles des joueurs d'avance et commandez quelques pièces de plus pour les nouveaux membres.",
        "Des couleurs d'équipe vives et contrastantes rendent les joueurs faciles à identifier et sont superbes sur les photos d'équipe.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Lavez les shorts à l'envers à l'eau froide et suspendez-les ou séchez-les à basse température. Évitez l'assouplissant sur les shorts techniques pour préserver l'évacuation de l'humidité.",
      ] },
      ORDER("Commandez vos shorts personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où placer les logos sur les shorts?", a: "Sur la jambe gauche, près de l'ourlet ou de la hanche : c'est l'emplacement classique." },
      { q: "Avez-vous des shorts pour jeunes?", a: "Beaucoup de modèles sont offerts en tailles pour jeunes. Vérifiez les options de tailles de chaque produit." },
      { q: "Quels shorts conviennent le mieux aux équipes sportives?", a: "Les shorts techniques légers qui évacuent l'humidité et sèchent rapidement sont les meilleurs pour le sport et l'entraînement." },
    ],
  },

  coveralls: {
    sections: [
      { h: "Combinaisons personnalisées", p: [
        "Les combinaisons protègent les vêtements et le corps de la saleté, de la graisse, de la peinture et de l'usure dans les milieux de travail exigeants. Vêtement une pièce à manches et jambes longues, elles font partie de l'équipement standard dans les garages, la fabrication, le pétrole et le gaz, l'agriculture, la peinture, le nettoyage et l'entretien. Les combinaisons à votre image gardent votre équipe protégée et identifiable tout en présentant une image professionnelle aux clients.",
        "Choisissez un modèle de combinaison et une couleur dans notre studio de design, téléversez votre logo et placez-le, puis prévisualisez-le à l'échelle. Choisissez les tailles et les quantités, et le prix se met à jour instantanément. Décorées à Mississauga, en Ontario, et livrées partout au Canada.",
      ] },
      { h: "Caractéristiques des combinaisons", p: [
        "Les combinaisons sont offertes en coton durable, en mélanges polyester-coton et en tissus plus épais comme la toile ou le coutil, avec des versions isolées pour le froid. Les caractéristiques courantes comprennent une fermeture avant à glissière ou à boutons-pression, plusieurs poches à outils et utilitaires, des genoux et des coudes renforcés, des poignets réglables et un dos à soufflet pour la liberté de mouvement. Certains modèles ont des propriétés spécialisées pour certains secteurs. Vérifiez sur chaque page produit le tissu, les caractéristiques et la gamme de tailles.",
      ] },
      { h: "Options de décoration", list: [
        "Broderie : 10 pièces et plus, le choix le plus durable pour les vêtements de travail",
        "Impression DTF : logos en couleurs sans minimum sur les tissus compatibles",
      ], p: [
        "Les combinaisons offrent un espace de personnalisation semblable à celui d'un manteau : un logo sur le cœur et un grand nom ou logo d'entreprise au dos. Beaucoup d'entreprises ajoutent aussi le nom de l'employé du côté droit de la poitrine pour l'identifier facilement.",
      ] },
      { h: "Qui commande des combinaisons personnalisées?", p: [
        "Les garages et les concessionnaires habillent leurs techniciens de combinaisons à leur image. Les usines, les entrepôts et les installations industrielles les utilisent pour le personnel de production. Les entrepreneurs en peinture, en plâtrage et en rénovation protègent leurs vêtements sur les chantiers. Les fermes et les entreprises agricoles utilisent des combinaisons isolées en hiver. Les entreprises de chauffage, de climatisation et de plomberie s'en servent pour les travaux salissants. Les combinaisons à votre image bâtissent une image professionnelle quand les équipes visitent les clients.",
      ] },
      { h: "Choisir la bonne combinaison", p: [
        "Tenez compte du milieu de travail. Les combinaisons tout usage conviennent à la plupart des travaux en atelier et sur les chantiers. Les combinaisons isolées sont essentielles pour le travail extérieur en hiver. Certains secteurs exigent des propriétés de protection précises, comme la résistance aux flammes; vérifiez les exigences de sécurité de votre milieu de travail et les détails du produit avec soin avant de commander. Pour les équipes qui travaillent près de la circulation, associez les combinaisons à des vestes haute visibilité de notre catégorie Haute visibilité et sécurité.",
        "Les combinaisons se portent par-dessus les vêtements, alors consultez le guide des tailles pour la poitrine et l'entrejambe et pensez à commander une taille de plus pour les travailleurs qui portent des couches épaisses.",
      ] },
      { h: "Conseils d'entretien", p: [
        "Suivez l'étiquette d'entretien, surtout pour les combinaisons aux propriétés spécialisées. Prétraitez la graisse et les taches importantes, lavez à l'eau tiède et séchez à basse température. La broderie résiste bien au lavage industriel.",
      ] },
      ORDER("Commandez vos combinaisons personnalisées"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Les combinaisons peuvent-elles porter le nom des employés?", a: "Beaucoup d'entreprises ajoutent le logo de l'entreprise sur le côté gauche de la poitrine et le nom de l'employé du côté droit. Communiquez avec nous pour la personnalisation des noms." },
      { q: "Avez-vous des combinaisons isolées?", a: "Des modèles isolés sont offerts lorsqu'ils sont indiqués. Vérifiez l'isolation et les caractéristiques sur chaque page produit." },
      { q: "Des combinaisons résistantes aux flammes sont-elles offertes?", a: "Vérifiez les propriétés de protection dans les détails de chaque produit, et confirmez les exigences de sécurité de votre milieu de travail avant de commander." },
    ],
  },
};

export default OUTER_BOTTOMS;
