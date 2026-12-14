// Guide text + FAQs: apparel Personal Protection and Responsible Products, keyed by taxonomy id.
const DECO_FAQ = { q: "Which decoration method should I choose?", a: "DTF printing suits full-colour logos and small quantities with no minimum. Screen printing is the best value for 25+ pieces with 1 to 4 ink colours. Embroidery (10+ pieces) gives a stitched, professional finish that suits chef coats, scrubs and uniforms. Each product page shows the methods available." };
const PREVIEW_FAQ = { q: "Can I see my logo on the garment before I order?", a: "Yes. Our design studio lets you upload your logo, place and resize it, and preview it to scale on your chosen colour before adding it to the cart." };
const ORDER = (name) => ({ h: `Order custom ${name}`, p: [
  `Browse the styles above, open a product and start designing. The price per piece is shown instantly and drops as your quantity grows, with any setup fees listed clearly before checkout. We decorate in Mississauga, Ontario and ship across Canada. If you need help choosing a style, size range or decoration method, call or email our team.`,
] });

const PROTECTION = {
  "personal-protection": {
    sections: [
      { h: "Custom protective workwear and uniforms", p: [
        "Some jobs need more than a tee and a logo. Kitchens, clinics, outdoor crews, road crews and warehouses all have specific needs for comfort, hygiene, sun protection and visibility. Our Personal Protection department brings together uniforms designed for those environments, so you can outfit your team with garments that do the job and carry your brand at the same time.",
        "You will find chef coats and kitchen wear, medical scrubs, UV-protective apparel and high-visibility safety garments. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "What you'll find here", list: [
        "Chefwear: chef coats, cook shirts and kitchen uniforms for restaurants and catering",
        "Scrubs: medical, dental and veterinary scrub tops and pants",
        "UV Protection: sun-protective shirts and hoodies rated for outdoor work and play",
        "Hi-Vis: high-visibility shirts, vests and jackets for road, site and warehouse crews",
      ], p: [] },
      { h: "Matching the garment to the workplace", p: [
        "Start with the hazards and conditions your team faces. Kitchen staff need breathable, easy-care fabrics that handle heat and frequent washing. Healthcare and veterinary teams need comfortable scrubs that move with them through long shifts. Landscapers, guides, camp staff and outdoor workers benefit from UV-protective fabrics that reduce sun exposure. Anyone working near traffic or moving equipment needs high-visibility colours and reflective tape.",
        "Branding these garments helps customers, patients and the public identify your staff quickly, which improves service and safety.",
      ] },
      { h: "A note on safety standards", p: [
        "Where a garment is certified to a safety standard, such as a high-visibility class, the product page will say so. Always check that the garment meets the requirements of your workplace, your province and your clients before ordering. Our team decorates garments in a way that preserves their function, for example by keeping logos clear of reflective tape on hi-vis items. If you have specific compliance requirements, contact us before ordering and we will help you choose the right products.",
      ] },
      { h: "Decorating protective wear", p: [
        "Embroidery is the classic choice for chef coats and scrubs because it looks professional and survives industrial washing. DTF and screen printing work well on UV shirts and many hi-vis garments, where a large back print improves identification at a distance. A left-chest logo with a name or role is common for clinics and kitchens.",
      ] },
      ORDER("protective workwear"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Are your hi-vis garments certified?", a: "Where a garment is certified to a safety standard, the product page lists it. Always confirm it meets your workplace requirements before ordering." },
      { q: "Can I add staff names to uniforms?", a: "Contact our team for name personalisation on chef coats and scrubs, and we will help you set up the order." },
      { q: "Will decoration affect safety features?", a: "We place logos so they do not cover reflective tape or other safety features." },
    ],
  },

  chefwear: {
    sections: [
      { h: "Custom chef coats and kitchen uniforms", p: [
        "A crisp chef coat with an embroidered logo tells guests that your kitchen takes pride in its work. Chefwear is designed for the heat, steam and spills of a professional kitchen, with breathable fabrics, protective double-breasted fronts and easy-care finishes. Custom chefwear is used by restaurants, hotels, catering companies, culinary schools, food trucks, bakeries and meal-prep businesses.",
        "Our range includes traditional chef coats, lightweight cook shirts and kitchen-ready styles in white, black and other colours. Choose a style, add your logo and preview the embroidery before ordering.",
      ] },
      { h: "Why chef coats are built the way they are", p: [
        "The classic double-breasted chef coat protects the chest from heat and splashes, and it can be re-buttoned on the other side to hide stains during service. Long sleeves protect arms from burns, while vented and mesh-back styles improve airflow in hot kitchens. Cook shirts are a lighter, more casual alternative popular with open kitchens, cafes and food trucks.",
        "Look for poly-cotton blends that resist wrinkles and stains, or performance fabrics that wick moisture and stay cool during long shifts.",
      ] },
      { h: "Decorating chefwear", p: [
        "Embroidery is the standard for chef coats because it looks professional and survives frequent hot washing. The left chest is the classic location for the restaurant logo, often with the chef's name or title beneath it. Some kitchens add a small logo on the sleeve. For open kitchens where guests see the team, a clean, consistent embroidered logo on every coat makes a strong impression.",
        "Choose thread colours that contrast well with the coat: dark thread on white coats and white or metallic thread on black coats.",
      ] },
      { h: "Building a kitchen uniform", p: [
        "Complete the look with matching aprons, caps or bandanas, and pants in black or a classic houndstooth. Keeping three or more coats per cook ensures a clean coat is always ready, even during busy weeks. Track each team member's size so reorders and new hires can be outfitted quickly.",
      ] },
      ORDER("chefwear"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Can I add a chef's name to the coat?", a: "Yes. Contact our team for name embroidery and we will help you set up the order." },
      { q: "White or black chef coats?", a: "White is classic and signals cleanliness. Black hides stains and suits modern and open kitchens." },
      { q: "Will embroidery survive hot washing?", a: "Yes. Embroidery is the most durable decoration for frequently washed kitchen wear." },
    ],
  },

  scrubs: {
    sections: [
      { h: "Custom medical scrubs", p: [
        "Scrubs are the everyday uniform of hospitals, clinics, dental offices, veterinary practices, labs, spas and care homes. A matching set of scrubs with your practice logo makes staff easy to identify, presents a clean and professional image to patients and builds a sense of team. Custom scrubs are also popular for health-care schools, pharmacies and wellness clinics.",
        "Our range includes scrub tops and pants in a variety of fits and colours. Choose a style, add your logo and preview the embroidery before ordering.",
      ] },
      { h: "Comfort for long shifts", p: [
        "Health-care staff spend long hours on their feet, bending, lifting and moving between rooms. Look for scrubs with stretch fabrics that move with the body, moisture-wicking finishes that keep staff cool, and plenty of pockets for pens, phones and instruments. Modern fits with tapered legs and contoured tops look polished, while classic fits offer a relaxed feel.",
        "Easy-care fabrics resist wrinkles and fading, so scrubs look fresh after repeated washing.",
      ] },
      { h: "Colour coding and identification", p: [
        "Many practices use scrub colours to distinguish roles, such as nurses, assistants, technicians and administrative staff. This helps patients and colleagues quickly understand who is who. An embroidered logo on the left chest, with an optional name or role below, adds a personal and professional touch.",
        "Choose colours that suit your brand and the environment: calming blues and greens are traditional, while navy, black, wine and charcoal look modern.",
      ] },
      { h: "Decorating scrubs", p: [
        "Embroidery is the preferred decoration for scrubs because it is durable, washable and professional. The left chest is the standard location. Keep logos compact and simple, around 3 inches wide, so they look neat on the chest panel. Our team reviews every logo and will advise if any details need to be simplified for embroidery.",
      ] },
      ORDER("scrubs"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where should the logo go on scrubs?", a: "The left chest is standard, with an optional name or role underneath." },
      { q: "Can I order scrub tops and pants together?", a: "Yes. Add tops and pants in matching colours to the same order." },
      { q: "Are scrubs available in different fits?", a: "Yes. Check each product page for classic and modern fits and the size chart." },
    ],
  },

  "uv-protection": {
    sections: [
      { h: "Custom UV-protective apparel", p: [
        "Long hours in the sun take a toll. UV-protective apparel is made from fabrics that block a high percentage of ultraviolet rays, helping reduce sun exposure for people who work and play outdoors. Custom UV shirts and hoodies are popular with landscapers, roofers, tour guides, camp staff, lifeguards, fishing charters, golf courses, sports teams and outdoor event crews.",
        "Our UV range includes long sleeve tees, hooded sun shirts and performance tops, many with a UPF rating listed on the product page. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "Understanding UPF ratings", p: [
        "UPF, or Ultraviolet Protection Factor, measures how much UV radiation a fabric blocks. A UPF 50 fabric blocks about 98 percent of UV rays. Tightly woven or knit synthetic fabrics and treated fabrics offer higher protection than lightweight cotton. Long sleeves, hoods and higher necklines increase the area covered, and lighter colours keep the wearer cooler in direct sun.",
        "Where a garment has a UPF rating, the product page will list it, so you can compare styles easily.",
      ] },
      { h: "Comfort in the heat", p: [
        "UV shirts are usually made from lightweight, moisture-wicking polyester that dries quickly and feels cool on hot days. Many include ventilation panels, thumbholes to cover the hands and hoods to protect the neck and ears. Crews often prefer a light long sleeve UV shirt to a short sleeve tee in summer because it protects their arms without adding heat.",
        "Combine UV apparel with a bucket hat or wide-brim hat for complete sun protection.",
      ] },
      { h: "Decorating UV apparel", p: [
        "DTF printing is a popular choice for UV shirts because it reproduces full-colour logos on performance fabrics with no minimum. Screen printing works well for larger runs. Embroidery can be added to some heavier styles. Fishing charters, tournaments and sports teams often add sponsor logos on the sleeves and back, turning UV shirts into promotional pieces.",
      ] },
      ORDER("UV-protective apparel"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What does UPF 50 mean?", a: "A UPF 50 fabric blocks about 98 percent of UV rays." },
      { q: "Are UV shirts hot to wear in summer?", a: "No. They are made from lightweight, moisture-wicking fabrics designed to stay cool in the sun." },
      { q: "Can I add sponsor logos to UV shirts?", a: "Yes. Sleeves and backs are popular locations for sponsor logos on tournament and team shirts." },
    ],
  },

  "hi-vis": {
    sections: [
      { h: "Custom high-visibility apparel", p: [
        "When your crew works near traffic, heavy equipment or in low light, being seen is essential. High-visibility apparel uses fluorescent colours and reflective tape to make workers stand out during the day and at night. Custom hi-vis garments let you meet visibility needs while clearly identifying your company to the public, clients and site supervisors.",
        "Our hi-vis range includes tees, long sleeves, safety vests, sweatshirts and jackets in fluorescent yellow-green and orange. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "Classes and compliance", p: [
        "High-visibility garments are often classified by how much fluorescent fabric and reflective material they include. Higher classes provide more coverage and are required for work near faster traffic and in more hazardous conditions. Where a garment is certified to a recognised standard, its class is listed on the product page.",
        "Requirements vary by province, industry and employer, so always confirm which class and standard your workplace needs before ordering. If you are unsure, contact our team with your requirements and we will help you choose suitable products.",
      ] },
      { h: "Decorating hi-vis without compromising safety", p: [
        "Logos on hi-vis apparel must not cover or interfere with reflective tape, and large decorations can reduce the fluorescent area of the garment. We place logos in areas that keep the safety features intact, typically on the left chest and, where space allows, the upper back between tape stripes. DTF and screen printing work well on most hi-vis fabrics, and embroidery can be added to some heavier garments.",
        "A large company name on the back helps the public and site supervisors identify your crew from a distance.",
      ] },
      { h: "Who uses hi-vis apparel", p: [
        "Road and construction crews, traffic controllers, utility and telecom workers, landscapers, warehouse and logistics staff, parking attendants, event security and volunteers all rely on high-visibility clothing. Long sleeve hi-vis tees and sweatshirts are popular for cool mornings, while hi-vis jackets and parkas keep crews warm in winter.",
      ] },
      ORDER("hi-vis apparel"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Are your hi-vis garments certified?", a: "Where a garment is certified to a recognised standard, the product page lists its class. Confirm it meets your workplace requirements before ordering." },
      { q: "Will a logo cover the reflective tape?", a: "No. We place logos in areas that keep reflective tape and fluorescent coverage intact." },
      { q: "Which colour should I choose, yellow or orange?", a: "Both are common. Some workplaces specify a colour, so check your site requirements first." },
    ],
  },

  responsible: {
    sections: [
      { h: "Responsible and sustainable apparel", p: [
        "More businesses, schools and organisations want branded apparel that reflects their values. Our Responsible Products collection brings together garments and accessories made with more sustainable materials and practices, such as organic cotton, recycled polyester and responsibly sourced fibres. Choosing these products is a simple way to reduce the footprint of your merchandise and show customers and staff that sustainability matters to you.",
        "The collection spans tees, sweatshirts, hoodies, polos, headwear and bags. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "Materials explained", p: [
        "Organic cotton is grown without synthetic pesticides and fertilisers, which reduces chemical use in farming. Recycled polyester is made from post-consumer plastic, such as bottles, which keeps waste out of landfills and reduces the need for new petroleum-based fibres. Some garments blend recycled and organic fibres, or use certified dyes and processes. Product pages list the materials and any certifications provided by the manufacturer, so you can compare options.",
        "Garment quality matters too. A well-made shirt that is worn for years is often more sustainable than a cheaper item that is quickly discarded.",
      ] },
      { h: "Making your order more responsible", p: [
        "Beyond the materials, you can reduce waste by ordering accurate sizes and quantities, choosing timeless designs that people will keep wearing, and selecting colours that suit your audience. Collecting sizes in advance avoids leftover stock, and a design that people love is worn far longer than one created for a single event. DTF printing has no minimum, so it is easy to order exactly what you need and reorder later.",
      ] },
      { h: "Who chooses responsible apparel", p: [
        "Sustainable apparel is popular with environmental organisations, schools and universities, outdoor brands, cafes and restaurants, wellness businesses, tech companies and any brand that values its environmental commitments. It is also a thoughtful choice for staff uniforms and onboarding kits, signalling your values to new team members from day one.",
        "Pair responsible apparel with recycled tote bags and organic cotton headwear for a complete, consistent merchandise range.",
      ] },
      ORDER("sustainable apparel"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What makes a product responsible?", a: "Products in this collection use more sustainable materials or practices, such as organic cotton or recycled polyester. Details are listed on each product page." },
      { q: "Is recycled polyester good quality?", a: "Yes. It performs like conventional polyester and is used in many quality performance garments." },
      { q: "Can I decorate sustainable apparel the same way?", a: "Yes. Most styles can be printed or embroidered just like other garments. Each product page shows the available methods." },
    ],
  },
};

export default PROTECTION;
