// Quebec French (fr-CA) copy for the main category landing pages (lib/main-category-config.js).
// Server only (imported by lib/landing-pages.js and components/MainCategoryPage.js), so the client
// bundle never carries it. Same slugs and fields as MAIN_CATEGORY_CONFIG; text fields only.
// In French these defaults win over admin text saved in English (admin text is translated later,
// with the rest of the database content); missing fields fall back to the English config.
import { APPAREL_DECORATION_CHIPS, FAQ_SHELL, PHONE_DISPLAY } from "./main-category-config.js";

const PRINT_TRUST = [
  { icon: "tag", title: "Garantie du meilleur prix", line: "Nous battons toute soumission écrite" },
  { icon: "layers", title: "Jusqu'à 40 % d'économie en volume", line: "Le prix baisse avec la quantité" },
  { icon: "clock", title: "Prix instantanés en ligne", line: "Aucun formulaire, aucune attente" },
  { icon: "map-pin", title: "Imprimé en Ontario", line: "Livré partout au Canada" },
];

const APPAREL_TRUST = [
  { icon: "tag", title: "Garantie du meilleur prix", line: "Nous battons toute soumission écrite" },
  { icon: "clock", title: "Production en 5 à 7 jours", line: "Commandes urgentes bienvenues" },
  { icon: "layers", title: "Jusqu'à 40 % d'économie en volume", line: "Le prix baisse avec la quantité" },
  { icon: "truck", title: "Livraison gratuite dès $150", line: "Avec le code APEXFREE" },
];

const PRINT_QUOTES = [
  "Je travaille avec Ash depuis un an sur plusieurs projets : livres, formulaires, dépliants, chemises de présentation.",
  "Même les plus petits détails de l'impression sont clairs et nets. La qualité en valait vraiment la peine, à un excellent prix.",
  "Ash a été très efficace, la communication était fluide et la livraison est arrivée comme promis.",
];

const APPAREL_QUOTES = [
  "Même les plus petits détails de l'impression sont clairs et nets. La qualité en valait vraiment la peine, à un excellent prix.",
  "Ash a livré la broderie personnalisée! Nous avions une idée de cadeau de dernière minute et Ash est resté en contact avec nous tout au long du processus.",
  "Ash a été très efficace, la communication était fluide et la livraison est arrivée comme promis.",
];

const CALL = `Appelez le ${PHONE_DISPLAY}`;
const UPLOAD = "Téléversez votre logo";
const APPAREL_EYEBROW = "Atelier de vêtements personnalisés";

export const APPAREL_DECORATION_CHIPS_FR = [
  { label: "Impression DTF", note: "toute quantité" },
  { label: "Sérigraphie", note: "dès 25" },
  { label: "Broderie", note: "dès 10" },
];

export const FAQ_SHELL_FR = {
  ...FAQ_SHELL,
  heading: "Vos questions, nos réponses",
  text: "Vous ne trouvez pas ce qu'il vous faut? Notre équipe de Mississauga est là pour vous aider, du lundi au vendredi, de 9 h à 20 h 30.",
};

export const MAIN_CATEGORY_CONFIG_FR = {
  apparel: {
    eyebrow: APPAREL_EYEBROW,
    h1: "Vêtements personnalisés avec votre logo",
    intro: "T-shirts, kangourous, polos, casquettes et vêtements de travail de marques comme Gildan, Adidas et Under Armour. Créez votre design en ligne avec un aperçu en direct, puis nous imprimons ou brodons à Mississauga en 5 à 7 jours.",
    cta1Label: "Magasiner les vêtements",
    cta2Label: UPLOAD,
    tilesHeading: "Magasiner par type de vêtement",
    tilesSubheading: "Choisissez une catégorie pour voir directement les styles populaires, ou parcourez toute la collection.",
    trustPoints: APPAREL_TRUST,
    reviewQuotes: APPAREL_QUOTES,
    sectionDescriptions: {
      tops: "T-shirts, kangourous, polos et hauts de performance pour les équipes, le personnel et les événements.",
      outerwear: "Manteaux, coquilles souples et vestes qui gardent vos équipes au chaud et votre logo bien visible.",
      bottoms: "Pantalons molletonnés, joggers et shorts pour compléter un ensemble d'équipe ou de personnel.",
      headwear: "Casquettes, snapbacks et tuques, brodées ou imprimées.",
      accessories: "Sacs et articles promotionnels pour vos événements, cadeaux et trousses d'accueil.",
      "personal-protection": "Vêtements haute visibilité et de sécurité pour les équipes sur les chantiers et les routes.",
    },
  },

  "polos-knits": {
    eyebrow: APPAREL_EYEBROW,
    h1: "Polos et tricots personnalisés avec votre logo",
    intro: "{count} polos, chandails à quart de zip et chandails de marques Adidas, Under Armour, Port Authority et Gildan. Brodés ou imprimés à Mississauga en 5 à 7 jours, avec aperçu de maquette en direct.",
    cta1Label: "Magasiner polos et tricots",
    cta2Label: UPLOAD,
    tilesHeading: "Polos et tricots par style",
    tilesSubheading: "Choisissez un style pour comparer les tissus de performance, les grammages et les prix de volume.",
    trustPoints: APPAREL_TRUST,
    reviewQuotes: APPAREL_QUOTES,
    sectionDescriptions: {
      polos: "Polos de performance anti-humidité et polos piqués classiques pour le personnel, les équipes de vente et les tournois de golf.",
      "knit-quarter-zips": "Chandails à quart de zip et pulls superposables, très élégants avec un logo brodé sur la poitrine.",
      sweaters: "Chandails sobres pour le bureau et l'hôtellerie, pour des uniformes d'équipe à l'année.",
    },
  },

  "t-shirts": {
    eyebrow: APPAREL_EYEBROW,
    h1: "T-shirts personnalisés avec votre logo",
    intro: "{count} styles à manches courtes, à manches longues et camisoles de Gildan, Bella+Canvas, Next Level et Champion. Créez votre design en ligne avec prix instantanés et production rapide en Ontario.",
    cta1Label: "Magasiner les t-shirts",
    cta2Label: UPLOAD,
    tilesHeading: "T-shirts par manche et par style",
    tilesSubheading: "Choisissez un style de t-shirt pour comparer coton, mélanges, t-shirts de performance et prix de départ.",
    trustPoints: APPAREL_TRUST,
    reviewQuotes: APPAREL_QUOTES,
    sectionDescriptions: {
      "short-sleeves": "T-shirts de tous les jours en coton, en coton filé à l'anneau et de performance pour les équipes, les promotions, les événements et les marques.",
      "long-sleeves": "T-shirts à manches longues et chemises de travail pour les journées fraîches, les équipes et les événements extérieurs.",
      "tank-tops": "Camisoles légères et t-shirts sans manches pour les gyms, les événements d'été et les équipes sportives.",
    },
  },

  "sweatshirts-fleece": {
    eyebrow: APPAREL_EYEBROW,
    h1: "Kangourous et cotons ouatés personnalisés",
    intro: "{count} styles de kangourous, de cotons ouatés à col rond et de molletons à glissière de Gildan, Independent Trading Co., Champion et plus encore. Imprimés ou brodés à Mississauga.",
    cta1Label: "Magasiner kangourous et cotons ouatés",
    cta2Label: UPLOAD,
    tilesHeading: "Kangourous et cotons ouatés par style",
    tilesSubheading: "Choisissez col rond, kangourou ou molleton à glissière pour comparer les grammages et les prix de volume.",
    trustPoints: APPAREL_TRUST,
    reviewQuotes: APPAREL_QUOTES,
    sectionDescriptions: {
      crewneck: "Cotons ouatés à col rond classiques, mi-lourds et lourds, pour la marchandise, les équipes et les uniformes.",
      hooded: "Kangourous en molleton de 8 oz à 14 oz : notre couche la plus populaire pour la broderie et le DTF.",
      "fleece-zips": "Vestes et kangourous en molleton à glissière complète ou à quart de zip pour les équipes, le personnel et la superposition.",
    },
  },

  headwear: {
    eyebrow: "Atelier de couvre-chefs personnalisés",
    h1: "Casquettes et couvre-chefs brodés personnalisés",
    intro: "{count} casquettes structurées, casquettes de camionneur, casquettes souples, tuques et visières de Richardson, Flexfit, Yupoong et New Era. Brodées à Mississauga avec aperçu de maquette en direct.",
    cta1Label: "Magasiner les couvre-chefs",
    cta2Label: UPLOAD,
    tilesHeading: "Couvre-chefs par type",
    tilesSubheading: "Choisissez casquettes, tuques, chapeaux bob ou visières pour comparer les coupes et les prix de départ.",
    trustPoints: APPAREL_TRUST,
    reviewQuotes: APPAREL_QUOTES,
    sectionDescriptions: {
      hats: "Casquettes structurées, non structurées, ajustées, snapback, à 5 et à 6 panneaux, prêtes pour la broderie.",
      beanies: "Tuques en tricot avec ou sans revers pour les équipes d'hiver, les événements et la marchandise.",
      "bucket-hats": "Chapeaux bob décontractés pour les promotions extérieures, les tournois de golf et les événements d'été.",
      visors: "Visières sport légères pour le golf, le tennis et les équipes d'accueil en plein air.",
    },
  },

  "business-cards-stationery": {
    eyebrow: "Imprimé en Ontario",
    h1: "Cartes d'affaires personnalisées",
    intro: "{count} papiers et finis, du lustré de tous les jours à la dorure et aux tranches peintes. Créez votre design en ligne, approuvez votre épreuve et nous imprimons en Ontario. Besoin de vos cartes aujourd'hui? Commandez nos cartes en 3 heures.",
    cta1Label: "Trouver votre carte",
    cta2Label: "Besoin de vos cartes aujourd'hui?",
    tilesHeading: "Quel type de carte vous faut-il?",
    tilesSubheading: "Choisissez un style de carte pour comparer côte à côte les papiers, les finis et les prix de départ.",
    trustPoints: [
      { icon: "tag", title: "Garantie du meilleur prix", line: "Nous battons toute soumission écrite" },
      { icon: "clock", title: "Prêtes en 3 heures", line: "Avec les cartes d'affaires en 3 heures" },
      { icon: "layers", title: "Jusqu'à 40 % d'économie en volume", line: "Le prix baisse avec la quantité" },
      { icon: "map-pin", title: "Imprimé en Ontario", line: "Imprimé et fini localement" },
    ],
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "business-cards": "Cartes de 14 pt à 18 pt de tous les jours, aux finis mat, lustré, AQ et laminé. Le meilleur rapport qualité-prix pour la plupart des entreprises.",
      "specialty-business-cards": "Dorure, vernis UV sélectif, tranches peintes, papier nacré, kraft, toucher velours et formes sur mesure pour une carte mémorable.",
      "folded-business-cards": "Quatre panneaux pour vos services, une carte, une liste de prix ou une carte fidélité à poinçonner.",
    },
  },

  stationery: {
    eyebrow: "Imprimé en Ontario",
    h1: "Papeterie d'affaires personnalisée",
    intro: "Papier à en-tête, enveloppes, formulaires NCR, blocs-notes et chemises de présentation assortis à votre image de marque. Créez votre design en ligne, approuvez votre épreuve et nous imprimons en Ontario.",
    cta1Label: "Magasiner la papeterie",
    cta2Label: CALL,
    tilesHeading: "Papeterie par type",
    tilesSubheading: "Choisissez une catégorie de papeterie pour voir les formats, les papiers et les prix en direct.",
    trustPoints: PRINT_TRUST,
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "letterhead-envelopes": "Papier à en-tête et enveloppes à votre image pour vos soumissions, factures et envois aux clients.",
      "forms-notepads": "Formulaires autocopiants NCR pour bons de travail et reçus, plus des blocs-notes à votre image.",
      "presentation-folders": "Chemises à pochettes pour vos propositions, soumissions et dossiers clients.",
    },
  },

  "marketing-direct-mail": {
    eyebrow: "Imprimés marketing",
    h1: "Dépliants, cartes postales et publicité imprimée",
    intro: "Dépliants, brochures, cartes postales, accroche-portes et cartes de présentoir pour promouvoir votre entreprise localement. Prix instantanés en ligne, imprimé en Ontario, avec impression en 3 heures sur certaines cartes postales et cartes de présentoir.",
    cta1Label: "Magasiner la publicité imprimée",
    cta2Label: "Besoin d'imprimer aujourd'hui?",
    tilesHeading: "Publicité imprimée par type",
    tilesSubheading: "Choisissez un format pour comparer les papiers, les formats et les prix de volume.",
    trustPoints: [
      { icon: "tag", title: "Garantie du meilleur prix", line: "Nous battons toute soumission écrite" },
      { icon: "clock", title: "Prêt en 3 heures", line: "Cartes postales et cartes de présentoir en 3 heures" },
      { icon: "layers", title: "Jusqu'à 40 % d'économie en volume", line: "Le prix baisse avec la quantité" },
      { icon: "map-pin", title: "Imprimé en Ontario", line: "Livré partout au Canada" },
    ],
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "flyers-brochures": "Dépliants, brochures, livrets et signets pour vos menus, promotions et événements.",
      postcards: "Cartes postales standard et de spécialité pour vos envois, remerciements et promotions.",
      "door-to-door-handouts": "Accroche-portes, cartes de présentoir et cartes détachables pour le marketing de quartier.",
    },
  },

  "signs-banners": {
    eyebrow: "Imprimé en Ontario",
    h1: "Enseignes et bannières personnalisées",
    intro: "Pancartes de terrain, chevalets, bannières, bannières déroulantes, enseignes rigides et affiches pour vitrines, événements et chantiers. Prix instantanés en ligne, imprimé en Ontario.",
    cta1Label: "Trouver votre enseigne",
    cta2Label: CALL,
    tilesHeading: "Quel type d'enseigne vous faut-il?",
    tilesSubheading: "Choisissez un type d'enseigne ou de bannière pour comparer les matériaux, la quincaillerie et les prix de départ.",
    trustPoints: PRINT_TRUST,
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "yard-lawn-signs": "Pancartes de terrain en coroplast et piquets en H pour l'immobilier, les campagnes et les chantiers.",
      "sidewalk-a-frame-signs": "Chevalets recto verso qui attirent les passants jusqu'à votre porte.",
      "rigid-permanent-signage": "Enseignes en aluminium, styrène, carton mousse et Sintra pour un usage durable à l'intérieur comme à l'extérieur.",
      "banners-banner-stands": "Bannières en vinyle, bannières déroulantes et supports en X pour événements, vitrines et salons professionnels.",
      "posters-large-format-prints": "Affiches et impressions grand format pour vos promotions, présentoirs et événements.",
      "point-of-purchase-displays": "Panneaux d'affichage et nappes pour comptoirs, kiosques et salons professionnels.",
    },
  },

  "vinyl-decals-graphics": {
    eyebrow: "Imprimé en Ontario",
    h1: "Vinyle, décalques et graphiques personnalisés",
    intro: "Graphiques pour vitrines et murs, décalques de plancher, aimants de voiture et autocollants électrostatiques pour vitrines, véhicules et événements. Prix instantanés en ligne, imprimé en Ontario.",
    cta1Label: "Magasiner les graphiques",
    cta2Label: CALL,
    tilesHeading: "Vinyle et décalques par type",
    tilesSubheading: "Choisissez une surface ou un type de graphique pour voir les matériaux et les prix instantanés.",
    trustPoints: PRINT_TRUST,
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "wall-window-graphics": "Vinyle adhésif, décalques muraux et graphiques de vitrine pour commerces, bureaux et promotions.",
      "floor-graphics": "Décalques de plancher durables pour l'orientation, les promotions et les événements.",
      "vehicle-promotional-magnets": "Aimants de voiture et aimants promotionnels qui transforment véhicules et frigos en publicités.",
      "static-clings": "Autocollants électrostatiques pour vitres, sans adhésif, faciles à repositionner.",
      "safety-compliance-decals": "Décalques de sécurité et de conformité durables pour les lieux de travail, les véhicules et l'équipement.",
    },
  },

  "labels-packaging": {
    eyebrow: "Imprimé en Ontario",
    h1: "Étiquettes, autocollants et emballages personnalisés",
    intro: "Étiquettes en rouleau, autocollants découpés et feuilles d'autocollants pour vos produits et emballages, plus des boîtes pour l'expédition et l'entreposage. Prix instantanés en ligne, imprimé en Ontario.",
    cta1Label: "Magasiner les étiquettes",
    cta2Label: CALL,
    tilesHeading: "Étiquettes et emballages par type",
    tilesSubheading: "Choisissez étiquettes, autocollants ou emballages pour comparer les finis et les prix de départ.",
    trustPoints: PRINT_TRUST,
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "labels-stickers": "Étiquettes en rouleau, autocollants à coupe carrée et feuilles d'autocollants pour vos produits, emballages et cadeaux promotionnels.",
      packaging: "Boîtes pour entreposer, organiser et expédier vos produits.",
    },
  },

  "cards-invitations-calendars": {
    eyebrow: "Imprimé en Ontario",
    h1: "Cartes de souhaits, invitations et calendriers personnalisés",
    intro: "Cartes de souhaits, invitations, chevalets de table, impressions sur toile et plus encore pour les Fêtes, les événements et les cadeaux clients. Prix instantanés en ligne, imprimé en Ontario.",
    cta1Label: "Magasiner les cartes",
    cta2Label: CALL,
    tilesHeading: "Cartes et impressions de spécialité",
    tilesSubheading: "Choisissez une catégorie pour comparer les papiers, les formats et les prix de départ.",
    trustPoints: PRINT_TRUST,
    reviewQuotes: PRINT_QUOTES,
    sectionDescriptions: {
      "greeting-cards-invitations": "Cartes de souhaits et invitations pour les Fêtes, les remerciements, les mariages et les événements.",
      "event-table-cards": "Chevalets pour tables, comptoirs, menus et événements.",
      "calendars-specialty-prints": "Impressions sur toile, plastiques et autres articles de spécialité.",
    },
  },
};

const isFr = (lang) => lang === "fr-CA";

/**
 * French overlay on a resolved config (resolveMainCategoryConfig). English (or any slug without
 * French copy) is returned unchanged. `count` replaces {count} in the French intro.
 */
export function localizeMainCategoryConfig(cfg, slug, lang, count = 0) {
  if (!isFr(lang)) return cfg;
  // Same fallback as resolveMainCategoryConfig (unknown slug = business cards copy).
  const fr = MAIN_CATEGORY_CONFIG_FR[slug] || MAIN_CATEGORY_CONFIG_FR["business-cards-stationery"];
  const out = { ...cfg };
  for (const k of ["eyebrow", "h1", "cta1Label", "cta2Label", "tilesHeading", "tilesSubheading", "trustPoints", "reviewQuotes"]) {
    if (fr[k]) out[k] = fr[k];
  }
  if (fr.intro) out.intro = fr.intro.replace(/\{count\}/g, String(count || ""));
  out.sectionDescriptions = { ...(cfg.sectionDescriptions || {}), ...(fr.sectionDescriptions || {}) };
  out.frSectionDescriptions = fr.sectionDescriptions || {};
  return out;
}

export const faqShellFor = (lang) => (isFr(lang) ? FAQ_SHELL_FR : FAQ_SHELL);
export const decorationChipsFor = (lang) => (isFr(lang) ? APPAREL_DECORATION_CHIPS_FR : APPAREL_DECORATION_CHIPS);
