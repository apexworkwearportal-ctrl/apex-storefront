// Quebec French (fr-CA) apparel category guide text + FAQs, keyed by apparel taxonomy id (/apparel/<id>).
// Same files, keys and assembly as ../apparel.js: extra sections go before each page's closing section.
import TOPS from "./apparel-tops.js";
import TOPS_EXTRA from "./apparel-tops-extra.js";
import TOPS_EXTRA2 from "./apparel-tops-extra2.js";
import OUTER_BOTTOMS from "./apparel-outer-bottoms.js";
import OB_EXTRA from "./apparel-outer-bottoms-extra.js";
import HEADWEAR from "./apparel-headwear.js";
import ACCESSORIES from "./apparel-accessories.js";
import PROTECTION from "./apparel-protection.js";
import HAP_EXTRA from "./apparel-hap-extra.js";

const ROOT_APPAREL = {
  apparel: {
    lead: "Vêtements imprimés et brodés à votre image pour les équipes, les métiers, les événements et les marques, décorés à Mississauga et livrés partout au Canada.",
    sections: [
      {
        h: "Vêtements à votre image pour les équipes, le personnel et les événements",
        p: [
          "Des t-shirts en coton de tous les jours et des kangourous en molleton épais aux polos anti-humidité, en passant par les casquettes structurées et les vêtements de travail haute visibilité, notre atelier de vêtements réunit en un seul endroit des centaines de modèles vierges de marques reconnues comme Gildan, Bella+Canvas, Champion, Adidas et Under Armour.",
          "Chaque vêtement peut être personnalisé en ligne avec un aperçu visuel en direct. Téléversez votre logo, choisissez l'emplacement à l'avant, au dos ou sur la manche, sélectionnez votre méthode de décoration et voyez les prix de volume se mettre à jour automatiquement avant de passer à la caisse.",
        ],
      },
      {
        h: "Choisir la bonne méthode de décoration",
        p: ["Nous décorons chaque commande à l'interne, à Mississauga, en Ontario, avec trois méthodes commerciales :"],
        list: [
          "Impression DTF (toute quantité) : transferts couleur éclatants aux détails fins et précis, sans minimum de commande. Idéal pour les petits tirages, les logos complexes et les délais rapides.",
          "Sérigraphie (dès 25 pièces) : le meilleur prix à la pièce pour les chandails d'équipe, les cadeaux promotionnels et les grandes commandes d'uniformes.",
          "Broderie (dès 10 pièces) : des logos brodés durables sur les polos, manteaux, kangourous, casquettes et vêtements de travail, qui résistent à des années d'usure.",
        ],
      },
      {
        h: "Rabais de volume et production rapide en Ontario",
        p: [
          "Le prix baisse automatiquement à mesure que la quantité augmente, et vous pouvez combiner différentes tailles pour un même vêtement et un même logo. La production standard est de 5 à 7 jours ouvrables dans notre atelier de Mississauga, avec des options express pour les échéances serrées et la livraison gratuite sur les commandes de vêtements de plus de $150 avec le code APEXFREE.",
        ],
      },
    ],
    faqs: [
      {
        q: "Quelle est la quantité minimale de commande pour des vêtements personnalisés?",
        a: "L'impression couleur DTF n'a aucun minimum : vous pouvez commander dès 1 pièce. La broderie commence à 10 pièces et la sérigraphie, à 25 pièces.",
      },
      {
        q: "Combien de temps prend la production de vêtements personnalisés?",
        a: "Le délai standard est de 5 à 7 jours ouvrables dans notre atelier de Mississauga, en Ontario. Si vous avez une échéance serrée pour un événement ou un chantier, appelez-nous au (647) 570-1249 pour les options express.",
      },
      {
        q: "Puis-je voir mon logo sur le vêtement avant de commander?",
        a: "Oui. Cliquez sur Personnaliser sur n'importe quel vêtement pour ouvrir notre outil de maquette en direct, téléversez votre logo, placez-le à l'avant, au dos ou sur les manches, et prévisualisez-le avant de l'ajouter au panier.",
      },
      {
        q: "Puis-je combiner plusieurs tailles dans une même commande en gros?",
        a: "Oui. Vous pouvez combiner les tailles (du XS au 5XL selon le modèle) pour un même produit et un même design afin d'obtenir les prix de volume.",
      },
      {
        q: "Offrez-vous la livraison gratuite sur les commandes de vêtements?",
        a: "Oui, les commandes de vêtements personnalisés de plus de $150 sont livrées gratuitement partout au Canada avec le code APEXFREE à la caisse. Le ramassage local à Mississauga est aussi offert.",
      },
    ],
  },
};

const BASE = { ...ROOT_APPAREL, ...TOPS, ...OUTER_BOTTOMS, ...HEADWEAR, ...ACCESSORIES, ...PROTECTION };
const EXTRAS = [TOPS_EXTRA, TOPS_EXTRA2, OB_EXTRA, HAP_EXTRA];

const APPAREL_FR = Object.fromEntries(Object.entries(BASE).map(([id, entry]) => {
  const sections = entry.sections || [];
  return [id, { ...entry, sections: [...sections.slice(0, -1), ...EXTRAS.flatMap((x) => x[id] || []), ...sections.slice(-1)] }];
}));
export default APPAREL_FR;
