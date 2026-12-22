// Texte guide + FAQ (fr-CA) : protection personnelle et produits responsables. Mêmes clés que ../apparel-protection.js.
const DECO_FAQ = { q: "Quelle méthode de décoration choisir?", a: "L'impression DTF convient aux logos en couleurs et aux petites quantités, sans minimum. La sérigraphie offre le meilleur rapport qualité-prix pour 25 pièces et plus avec 1 à 4 couleurs d'encre. La broderie (10 pièces et plus) donne un fini brodé et professionnel qui convient aux vestes de chef, aux uniformes médicaux et aux uniformes. Chaque page produit indique les méthodes offertes." };
const PREVIEW_FAQ = { q: "Puis-je voir mon logo sur le vêtement avant de commander?", a: "Oui. Notre studio de design vous permet de téléverser votre logo, de le placer et de le redimensionner, et de le prévisualiser à l'échelle sur la couleur choisie avant de l'ajouter au panier." };
// En français, le titre complet est passé tel quel (accord en genre et en nombre).
const ORDER = (h) => ({ h, p: [
  "Parcourez les modèles ci-dessus, ouvrez un produit et commencez votre design. Le prix par pièce s'affiche instantanément et baisse à mesure que la quantité augmente, et les frais de préparation éventuels sont clairement indiqués avant de passer à la caisse. Nous décorons à Mississauga, en Ontario, et livrons partout au Canada. Si vous avez besoin d'aide pour choisir un modèle, une gamme de tailles ou une méthode de décoration, appelez ou écrivez à notre équipe.",
] });

const PROTECTION = {
  "personal-protection": {
    sections: [
      { h: "Vêtements de travail protecteurs et uniformes personnalisés", p: [
        "Certains métiers demandent plus qu'un t-shirt et un logo. Les cuisines, les cliniques, les équipes extérieures, les équipes routières et les entrepôts ont tous des besoins précis en matière de confort, d'hygiène, de protection solaire et de visibilité. Notre département Protection personnelle réunit des uniformes conçus pour ces milieux, pour que vous puissiez équiper votre équipe de vêtements qui font le travail tout en affichant votre marque.",
        "Vous y trouverez des vestes de chef et des vêtements de cuisine, des uniformes médicaux, des vêtements de protection UV et des vêtements de sécurité haute visibilité. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Ce que vous trouverez ici", list: [
        "Vêtements de chef : vestes de chef, chemises de cuisinier et uniformes de cuisine pour la restauration et le service traiteur",
        "Uniformes médicaux : hauts et pantalons d'uniforme pour le milieu médical, dentaire et vétérinaire",
        "Protection UV : chemises et kangourous anti-UV pour le travail et les loisirs à l'extérieur",
        "Haute visibilité : chandails, vestes de sécurité et manteaux haute visibilité pour les équipes routières, de chantier et d'entrepôt",
      ], p: [] },
      { h: "Adapter le vêtement au milieu de travail", p: [
        "Commencez par les risques et les conditions auxquels votre équipe fait face. Le personnel de cuisine a besoin de tissus respirants et faciles d'entretien qui supportent la chaleur et les lavages fréquents. Les équipes de soins de santé et vétérinaires ont besoin d'uniformes confortables qui suivent leurs mouvements pendant les longs quarts de travail. Les paysagistes, les guides, le personnel de camp et les travailleurs extérieurs profitent de tissus anti-UV qui réduisent l'exposition au soleil. Quiconque travaille près de la circulation ou d'équipement en mouvement a besoin de couleurs haute visibilité et de bandes réfléchissantes.",
        "Personnaliser ces vêtements à votre image aide les clients, les patients et le public à reconnaître rapidement votre personnel, ce qui améliore le service et la sécurité.",
      ] },
      { h: "À propos des normes de sécurité", p: [
        "Lorsqu'un vêtement est certifié selon une norme de sécurité, comme une classe de haute visibilité, la page produit l'indique. Vérifiez toujours que le vêtement répond aux exigences de votre milieu de travail, de votre province et de vos clients avant de commander. Notre équipe décore les vêtements de façon à préserver leur fonction, par exemple en gardant les logos à l'écart des bandes réfléchissantes sur les articles haute visibilité. Si vous avez des exigences de conformité précises, communiquez avec nous avant de commander et nous vous aiderons à choisir les bons produits.",
      ] },
      { h: "Décorer les vêtements de protection", p: [
        "La broderie est le choix classique pour les vestes de chef et les uniformes médicaux, car elle a l'air professionnelle et résiste au lavage industriel. L'impression DTF et la sérigraphie conviennent bien aux chemises anti-UV et à beaucoup de vêtements haute visibilité, où une grande impression au dos facilite l'identification à distance. Un logo sur la poitrine gauche avec un nom ou un rôle est courant dans les cliniques et les cuisines.",
      ] },
      ORDER("Commandez vos vêtements de travail protecteurs personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Vos vêtements haute visibilité sont-ils certifiés?", a: "Lorsqu'un vêtement est certifié selon une norme de sécurité, la page produit l'indique. Confirmez toujours qu'il répond aux exigences de votre milieu de travail avant de commander." },
      { q: "Puis-je ajouter le nom des employés aux uniformes?", a: "Communiquez avec notre équipe pour la personnalisation des noms sur les vestes de chef et les uniformes médicaux, et nous vous aiderons à préparer la commande." },
      { q: "La décoration nuit-elle aux caractéristiques de sécurité?", a: "Nous plaçons les logos de façon à ne pas couvrir les bandes réfléchissantes ni les autres caractéristiques de sécurité." },
    ],
  },

  chefwear: {
    sections: [
      { h: "Vestes de chef et uniformes de cuisine personnalisés", p: [
        "Une veste de chef impeccable avec un logo brodé montre aux clients que votre cuisine est fière de son travail. Les vêtements de chef sont conçus pour la chaleur, la vapeur et les éclaboussures d'une cuisine professionnelle, avec des tissus respirants, des devants croisés protecteurs et des finis faciles d'entretien. Les vêtements de chef personnalisés sont utilisés par les restaurants, les hôtels, les traiteurs, les écoles culinaires, les camions-restaurants, les boulangeries et les entreprises de prêt-à-manger.",
        "Notre gamme comprend des vestes de chef traditionnelles, des chemises de cuisinier légères et des modèles prêts pour la cuisine en blanc, en noir et en d'autres couleurs. Choisissez un modèle, ajoutez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Pourquoi les vestes de chef sont conçues ainsi", p: [
        "La veste de chef croisée classique protège la poitrine de la chaleur et des éclaboussures, et peut se reboutonner de l'autre côté pour cacher les taches pendant le service. Les manches longues protègent les bras des brûlures, alors que les modèles ventilés et à dos en filet améliorent la circulation de l'air dans les cuisines chaudes. Les chemises de cuisinier sont une option plus légère et décontractée, populaire dans les cuisines ouvertes, les cafés et les camions-restaurants.",
        "Recherchez des mélanges poly-coton qui résistent aux faux plis et aux taches, ou des tissus techniques qui évacuent l'humidité et restent frais pendant les longs quarts.",
      ] },
      { h: "Décorer les vêtements de chef", p: [
        "La broderie est la norme pour les vestes de chef, car elle a l'air professionnelle et résiste aux lavages fréquents à l'eau chaude. La poitrine gauche est l'emplacement classique du logo du restaurant, souvent avec le nom ou le titre du chef en dessous. Certaines cuisines ajoutent un petit logo sur la manche. Dans les cuisines ouvertes où les clients voient l'équipe, un logo brodé net et uniforme sur chaque veste fait forte impression.",
        "Choisissez des couleurs de fil qui contrastent bien avec la veste : un fil foncé sur les vestes blanches, et un fil blanc ou métallique sur les vestes noires.",
      ] },
      { h: "Composer un uniforme de cuisine", p: [
        "Complétez le look avec des tabliers, des casquettes ou des bandanas assortis, et des pantalons noirs ou à motif pied-de-poule classique. Prévoir trois vestes ou plus par cuisinier garantit qu'une veste propre est toujours prête, même pendant les semaines chargées. Notez la taille de chaque membre de l'équipe pour équiper rapidement les nouvelles recrues et faciliter les nouvelles commandes.",
      ] },
      ORDER("Commandez vos vêtements de chef personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Puis-je ajouter le nom du chef sur la veste?", a: "Oui. Communiquez avec notre équipe pour la broderie des noms et nous vous aiderons à préparer la commande." },
      { q: "Vestes de chef blanches ou noires?", a: "Le blanc est classique et évoque la propreté. Le noir cache les taches et convient aux cuisines modernes et ouvertes." },
      { q: "La broderie résiste-t-elle au lavage à l'eau chaude?", a: "Oui. La broderie est la décoration la plus durable pour les vêtements de cuisine souvent lavés." },
    ],
  },

  scrubs: {
    sections: [
      { h: "Uniformes médicaux personnalisés", p: [
        "Les uniformes médicaux sont la tenue de tous les jours des hôpitaux, des cliniques, des cabinets dentaires, des cliniques vétérinaires, des laboratoires, des spas et des résidences pour aînés. Un ensemble assorti avec le logo de votre clinique rend le personnel facile à reconnaître, présente une image propre et professionnelle aux patients et renforce l'esprit d'équipe. Les uniformes médicaux personnalisés sont aussi populaires auprès des écoles de soins de santé, des pharmacies et des cliniques de mieux-être.",
        "Notre gamme comprend des hauts et des pantalons d'uniforme dans une variété de coupes et de couleurs. Choisissez un modèle, ajoutez votre logo et prévisualisez la broderie avant de commander.",
      ] },
      { h: "Du confort pour les longs quarts", p: [
        "Le personnel de la santé passe de longues heures debout, à se pencher, à soulever et à se déplacer d'une pièce à l'autre. Recherchez des uniformes en tissus extensibles qui suivent les mouvements, avec des finis qui évacuent l'humidité pour garder au frais, et beaucoup de poches pour les stylos, les téléphones et les instruments. Les coupes modernes aux jambes fuselées et aux hauts ajustés ont une allure soignée, alors que les coupes classiques offrent une sensation plus ample.",
        "Les tissus faciles d'entretien résistent aux faux plis et à la décoloration, pour que les uniformes restent impeccables après des lavages répétés.",
      ] },
      { h: "Code de couleurs et identification", p: [
        "Beaucoup de cliniques utilisent la couleur des uniformes pour distinguer les rôles, comme les infirmières, les assistants, les techniciens et le personnel administratif. Cela aide les patients et les collègues à comprendre rapidement qui est qui. Un logo brodé sur la poitrine gauche, avec un nom ou un rôle facultatif en dessous, ajoute une touche personnelle et professionnelle.",
        "Choisissez des couleurs qui conviennent à votre marque et au milieu : les bleus et les verts apaisants sont traditionnels, alors que le marine, le noir, le bordeaux et le charbon paraissent modernes.",
      ] },
      { h: "Décorer les uniformes médicaux", p: [
        "La broderie est la décoration privilégiée pour les uniformes médicaux, car elle est durable, lavable et professionnelle. La poitrine gauche est l'emplacement standard. Gardez les logos compacts et simples, d'environ 3 po de large, pour qu'ils soient nets sur le panneau de poitrine. Notre équipe révise chaque logo et vous avisera si certains détails doivent être simplifiés pour la broderie.",
      ] },
      ORDER("Commandez vos uniformes médicaux personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Où placer le logo sur un uniforme médical?", a: "La poitrine gauche est l'emplacement standard, avec un nom ou un rôle facultatif en dessous." },
      { q: "Puis-je commander les hauts et les pantalons ensemble?", a: "Oui. Ajoutez des hauts et des pantalons de couleurs assorties à la même commande." },
      { q: "Les uniformes médicaux sont-ils offerts en différentes coupes?", a: "Oui. Consultez chaque page produit pour les coupes classiques et modernes et le guide des tailles." },
    ],
  },

  "uv-protection": {
    sections: [
      { h: "Vêtements de protection UV personnalisés", p: [
        "De longues heures au soleil, ça laisse des traces. Les vêtements de protection UV sont faits de tissus qui bloquent un pourcentage élevé des rayons ultraviolets, ce qui aide à réduire l'exposition au soleil des personnes qui travaillent et s'amusent dehors. Les chemises et les kangourous anti-UV personnalisés sont populaires auprès des paysagistes, des couvreurs, des guides touristiques, du personnel de camp, des sauveteurs, des excursions de pêche, des terrains de golf, des équipes sportives et des équipes d'événements extérieurs.",
        "Notre gamme UV comprend des t-shirts à manches longues, des chemises solaires à capuchon et des hauts techniques, dont beaucoup ont un indice FPU indiqué sur la page produit. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Comprendre l'indice FPU", p: [
        "Le FPU, ou facteur de protection contre les ultraviolets (UPF en anglais), mesure la quantité de rayons UV qu'un tissu bloque. Un tissu FPU 50 bloque environ 98 pour cent des rayons UV. Les tissus synthétiques à tissage ou à tricot serré et les tissus traités offrent une meilleure protection que le coton léger. Les manches longues, les capuchons et les encolures plus hautes augmentent la surface couverte, et les couleurs pâles gardent plus au frais en plein soleil.",
        "Lorsqu'un vêtement a un indice FPU, la page produit l'indique, pour que vous puissiez comparer les modèles facilement.",
      ] },
      { h: "Du confort par temps chaud", p: [
        "Les chemises anti-UV sont habituellement faites de polyester léger qui évacue l'humidité, sèche rapidement et reste frais par temps chaud. Beaucoup ont des panneaux de ventilation, des trous pour les pouces qui couvrent les mains et des capuchons qui protègent le cou et les oreilles. En été, les équipes préfèrent souvent une chemise anti-UV légère à manches longues à un t-shirt à manches courtes, car elle protège les bras sans ajouter de chaleur.",
        "Combinez les vêtements anti-UV avec un bob ou un chapeau à large bord pour une protection solaire complète.",
      ] },
      { h: "Décorer les vêtements anti-UV", p: [
        "L'impression DTF est un choix populaire pour les chemises anti-UV, car elle reproduit les logos en couleurs sur les tissus techniques sans minimum. La sérigraphie convient bien aux plus gros tirages. La broderie peut être ajoutée sur certains modèles plus épais. Les excursions de pêche, les tournois et les équipes sportives ajoutent souvent des logos de commanditaires sur les manches et le dos, ce qui transforme les chemises anti-UV en articles promotionnels.",
      ] },
      ORDER("Commandez vos vêtements de protection UV personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Que signifie FPU 50?", a: "Un tissu FPU 50 bloque environ 98 pour cent des rayons UV." },
      { q: "Les chemises anti-UV sont-elles chaudes à porter l'été?", a: "Non. Elles sont faites de tissus légers qui évacuent l'humidité, conçus pour rester frais au soleil." },
      { q: "Puis-je ajouter des logos de commanditaires sur les chemises anti-UV?", a: "Oui. Les manches et le dos sont des emplacements populaires pour les logos de commanditaires sur les chemises de tournoi et d'équipe." },
    ],
  },

  "hi-vis": {
    sections: [
      { h: "Vêtements haute visibilité personnalisés", p: [
        "Quand votre équipe travaille près de la circulation, d'équipement lourd ou par faible luminosité, être vu est essentiel. Les vêtements haute visibilité utilisent des couleurs fluorescentes et des bandes réfléchissantes pour faire ressortir les travailleurs le jour comme la nuit. Les vêtements haute visibilité personnalisés vous permettent de répondre aux besoins de visibilité tout en identifiant clairement votre entreprise auprès du public, des clients et des superviseurs de chantier.",
        "Notre gamme haute visibilité comprend des t-shirts, des manches longues, des vestes de sécurité, des cotons ouatés et des manteaux en jaune-vert et en orange fluorescents. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Classes et conformité", p: [
        "Les vêtements haute visibilité sont souvent classés selon la quantité de tissu fluorescent et de matériau réfléchissant qu'ils comportent. Les classes supérieures offrent une plus grande couverture et sont exigées pour le travail près d'une circulation plus rapide et dans des conditions plus dangereuses. Lorsqu'un vêtement est certifié selon une norme reconnue, sa classe est indiquée sur la page produit.",
        "Les exigences varient selon la province, l'industrie et l'employeur : confirmez donc toujours la classe et la norme exigées par votre milieu de travail avant de commander. En cas de doute, communiquez avec notre équipe en précisant vos exigences et nous vous aiderons à choisir des produits appropriés.",
      ] },
      { h: "Décorer la haute visibilité sans compromettre la sécurité", p: [
        "Les logos sur les vêtements haute visibilité ne doivent pas couvrir les bandes réfléchissantes ni nuire à leur efficacité, et de grandes décorations peuvent réduire la surface fluorescente du vêtement. Nous plaçons les logos dans des zones qui préservent les caractéristiques de sécurité, habituellement sur la poitrine gauche et, lorsque l'espace le permet, sur le haut du dos entre les bandes. L'impression DTF et la sérigraphie conviennent à la plupart des tissus haute visibilité, et la broderie peut être ajoutée sur certains vêtements plus épais.",
        "Un grand nom d'entreprise au dos aide le public et les superviseurs de chantier à reconnaître votre équipe de loin.",
      ] },
      { h: "Qui utilise les vêtements haute visibilité", p: [
        "Les équipes routières et de construction, les signaleurs, les travailleurs des services publics et des télécommunications, les paysagistes, le personnel d'entrepôt et de logistique, les préposés au stationnement, la sécurité d'événements et les bénévoles comptent tous sur les vêtements haute visibilité. Les t-shirts haute visibilité à manches longues et les cotons ouatés sont populaires pour les matins frais, alors que les manteaux et les parkas haute visibilité gardent les équipes au chaud en hiver.",
      ] },
      ORDER("Commandez vos vêtements haute visibilité personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Vos vêtements haute visibilité sont-ils certifiés?", a: "Lorsqu'un vêtement est certifié selon une norme reconnue, la page produit indique sa classe. Confirmez qu'il répond aux exigences de votre milieu de travail avant de commander." },
      { q: "Le logo couvrira-t-il les bandes réfléchissantes?", a: "Non. Nous plaçons les logos dans des zones qui préservent les bandes réfléchissantes et la surface fluorescente." },
      { q: "Quelle couleur choisir, jaune ou orange?", a: "Les deux sont courantes. Certains milieux de travail exigent une couleur précise : vérifiez d'abord les exigences de votre chantier." },
    ],
  },

  responsible: {
    sections: [
      { h: "Vêtements responsables et durables", p: [
        "De plus en plus d'entreprises, d'écoles et d'organisations veulent des vêtements à leur image qui reflètent leurs valeurs. Notre collection Produits responsables réunit des vêtements et des accessoires faits de matériaux et selon des pratiques plus durables, comme le coton biologique, le polyester recyclé et des fibres d'origine responsable. Choisir ces produits est une façon simple de réduire l'empreinte de votre marchandise et de montrer à vos clients et à votre personnel que la durabilité vous tient à cœur.",
        "La collection comprend des t-shirts, des cotons ouatés, des kangourous, des polos, des couvre-chefs et des sacs. Choisissez un modèle, ajoutez votre logo et prévisualisez-le avant de commander.",
      ] },
      { h: "Les matériaux expliqués", p: [
        "Le coton biologique est cultivé sans pesticides ni engrais de synthèse, ce qui réduit l'utilisation de produits chimiques en agriculture. Le polyester recyclé est fait de plastique postconsommation, comme des bouteilles, ce qui détourne les déchets des sites d'enfouissement et réduit le besoin de nouvelles fibres à base de pétrole. Certains vêtements mélangent des fibres recyclées et biologiques, ou utilisent des teintures et des procédés certifiés. Les pages produits indiquent les matériaux et les certifications fournies par le fabricant, pour que vous puissiez comparer les options.",
        "La qualité du vêtement compte aussi. Une chemise bien faite portée pendant des années est souvent plus durable qu'un article bon marché vite jeté.",
      ] },
      { h: "Rendre votre commande plus responsable", p: [
        "Au-delà des matériaux, vous pouvez réduire le gaspillage en commandant des tailles et des quantités justes, en choisissant des designs intemporels que les gens continueront de porter et en sélectionnant des couleurs qui plaisent à votre public. Recueillir les tailles à l'avance évite les surplus, et un design que les gens adorent se porte bien plus longtemps qu'un design créé pour un seul événement. L'impression DTF n'a pas de minimum : il est donc facile de commander exactement ce qu'il vous faut et de commander de nouveau plus tard.",
      ] },
      { h: "Qui choisit les vêtements responsables", p: [
        "Les vêtements durables sont populaires auprès des organisations environnementales, des écoles et des universités, des marques de plein air, des cafés et des restaurants, des entreprises de mieux-être, des entreprises technologiques et de toute marque qui tient à ses engagements environnementaux. C'est aussi un choix attentionné pour les uniformes du personnel et les trousses d'accueil, qui fait connaître vos valeurs aux nouveaux membres de l'équipe dès le premier jour.",
        "Associez les vêtements responsables à des sacs fourre-tout recyclés et à des couvre-chefs en coton biologique pour une gamme de marchandise complète et cohérente.",
      ] },
      ORDER("Commandez vos vêtements durables personnalisés"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Qu'est-ce qui rend un produit responsable?", a: "Les produits de cette collection utilisent des matériaux ou des pratiques plus durables, comme le coton biologique ou le polyester recyclé. Les détails sont indiqués sur chaque page produit." },
      { q: "Le polyester recyclé est-il de bonne qualité?", a: "Oui. Il offre le même rendement que le polyester conventionnel et est utilisé dans beaucoup de vêtements techniques de qualité." },
      { q: "Puis-je décorer les vêtements durables de la même façon?", a: "Oui. La plupart des modèles peuvent être imprimés ou brodés comme les autres vêtements. Chaque page produit indique les méthodes offertes." },
    ],
  },
};

export default PROTECTION;
