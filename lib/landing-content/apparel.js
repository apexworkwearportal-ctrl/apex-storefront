// Apparel category guide text + FAQs, keyed by apparel taxonomy id (/apparel/<id>).
// Extra sections (…-extra.js) go before each page's closing section.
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
    lead: "Custom printed and embroidered apparel for teams, trades, events and brands — decorated in Mississauga and shipped across Canada.",
    sections: [
      {
        h: "Custom branded apparel for teams, staff and events",
        p: [
          "From everyday cotton t-shirts and heavyweight fleece hoodies to moisture-wicking polos, structured hats and hi-vis workwear, our apparel studio brings hundreds of blank styles from trusted brands like Gildan, Bella+Canvas, Champion, Adidas and Under Armour into one place.",
          "Every garment can be customized online with a live visual preview. Upload your logo, choose front, back or sleeve placement, pick your decoration method and see volume pricing update automatically before you check out.",
        ],
      },
      {
        h: "Choosing the right decoration method",
        p: ["We decorate every order in-house in Mississauga, Ontario using three commercial methods:"],
        list: [
          "DTF print (any quantity): vibrant full-colour transfers with sharp fine detail and no minimum order — ideal for small runs, complex logos and fast turnarounds.",
          "Screen printing (from 25 pieces): the best value per piece for team shirts, event giveaways and bulk uniform runs.",
          "Embroidery (from 10 pieces): durable stitched logos on polos, jackets, hoodies, hats and workwear that hold up through years of wear.",
        ],
      },
      {
        h: "Bulk discounts and fast Ontario turnaround",
        p: [
          "Pricing drops automatically as your order quantity grows, and you can mix sizes across the same garment and logo setup. Standard production is 5 to 7 business days from our Mississauga workshop, with rush options available for tight event deadlines and free shipping on apparel orders over $150 with code APEXFREE.",
        ],
      },
    ],
    faqs: [
      {
        q: "What is the minimum order quantity for custom apparel?",
        a: "DTF full-colour printing has no minimum — you can order from 1 piece. Embroidery starts at 10 pieces and screen printing starts at 25 pieces.",
      },
      {
        q: "How long does custom apparel production take?",
        a: "Standard turnaround is 5 to 7 business days from our Mississauga, Ontario workshop. If you have a tight event or job-site deadline, call us at (647) 570-1249 for rush options.",
      },
      {
        q: "Can I see my logo on the garment before ordering?",
        a: "Yes. Click Customize on any garment to open our live Mockup Builder, upload your logo, position it on the front, back or sleeves, and preview it before adding to cart.",
      },
      {
        q: "Can I mix garment sizes in one bulk order?",
        a: "Yes. You can mix sizes (XS through 5XL depending on the style) within the same product and artwork setup to qualify for bulk volume pricing.",
      },
      {
        q: "Do you offer free shipping on apparel orders?",
        a: "Yes, custom apparel orders over $150 qualify for free shipping across Canada using code APEXFREE at checkout. Local pickup in Mississauga is also available.",
      },
    ],
  },
};

const BASE = { ...ROOT_APPAREL, ...TOPS, ...OUTER_BOTTOMS, ...HEADWEAR, ...ACCESSORIES, ...PROTECTION };
const EXTRAS = [TOPS_EXTRA, TOPS_EXTRA2, OB_EXTRA, HAP_EXTRA];

const APPAREL = Object.fromEntries(Object.entries(BASE).map(([id, entry]) => {
  const sections = entry.sections || [];
  return [id, { ...entry, sections: [...sections.slice(0, -1), ...EXTRAS.flatMap((x) => x[id] || []), ...sections.slice(-1)] }];
}));
export default APPAREL;
