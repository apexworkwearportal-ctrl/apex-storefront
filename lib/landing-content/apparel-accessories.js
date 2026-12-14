// Guide text + FAQs: apparel Accessories, keyed by taxonomy id.
const DECO_FAQ = { q: "How are bags and accessories decorated?", a: "Most accessories can be embroidered (10+ pieces) or DTF printed (no minimum). Screen printing is available on many totes and bags for 25+ pieces with 1 to 4 ink colours. Each product page shows the methods available for that item." };
const PREVIEW_FAQ = { q: "Can I preview my logo before ordering?", a: "Yes. Our design studio lets you upload your logo, place and resize it on the item and preview it on your chosen colour before you add it to the cart." };
const ACC_DECO = { h: "Decorating accessories", p: [
  "Accessories come in many fabrics, from cotton canvas and polyester to nylon, terry and fleece, so the best decoration method depends on the item. Embroidery gives a durable, premium finish on aprons, duffels, blankets and towels. DTF printing reproduces full-colour logos with no minimum, which suits small orders and detailed artwork. Screen printing is the best value for larger runs of totes and drawstring bags with simple one to four colour designs. Each product page shows which methods are available, and our team reviews every order before production.",
] };
const ORDER = (name) => ({ h: `Order custom ${name}`, p: [
  `Choose an item above, pick a colour and open the design studio to add your logo. The price per piece updates instantly as your quantity changes, and any setup fees are shown before checkout. We decorate in Mississauga, Ontario and ship across Canada. If you need advice on styles, colours or decoration, call or email our team.`,
] });

const ACCESSORIES = {
  accessories: {
    sections: [
      { h: "Custom bags, aprons, blankets and towels", p: [
        "Branded accessories carry your logo into places apparel cannot reach: the gym, the office, the beach, the kitchen, the couch and the airport. They are practical items people use every day, which makes them some of the most effective promotional products and merchandise you can order. Accessories also round out a uniform or a gift kit, adding value without the sizing complexity of garments.",
        "Our Accessories department includes backpacks, duffels, drawstring bags and tote bags, plus aprons, blankets and towels. Every item can be customised with your logo and previewed before you order.",
      ] },
      { h: "What you'll find here", list: [
        "Bags: backpacks, duffels, drawstring bags and totes for work, travel, school and events",
        "Aprons: bib and waist aprons for kitchens, cafes, retail and workshops",
        "Blankets: fleece, sherpa and throw blankets for gifts and events",
        "Towels: golf, sport, beach and hand towels for teams and tournaments",
      ], p: [] },
      { h: "Accessories without sizing headaches", p: [
        "One of the biggest advantages of accessories is that they are one size. You do not need to collect sizes from your team or guess what recipients wear, which makes ordering simple and reduces waste. That is why bags, blankets and towels are favourites for trade show giveaways, conference kits, client gifts, onboarding packs and fundraising.",
        "Accessories also pair naturally with apparel. A tote bag with a matching tee, a duffel with a hoodie or an apron with a cap creates a coordinated set that looks thoughtful and professional.",
      ] },
      ACC_DECO,
      { h: "Gifts and merchandise", p: [
        "Blankets and quality backpacks are among the most appreciated corporate gifts, especially during the holidays. Totes and drawstring bags are budget-friendly giveaways at events and in welcome kits. Towels are a staple of golf tournaments, gyms and sports teams. Aprons give restaurants, cafes and craft businesses a branded look behind the counter and are popular merchandise for food and drink brands.",
      ] },
      ORDER("accessories"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Do accessories come in sizes?", a: "Most accessories are one size, which makes them easy to order for groups and giveaways." },
      { q: "Which accessories make the best corporate gifts?", a: "Blankets, backpacks and duffels are popular premium gifts. Totes and drawstring bags suit larger giveaways." },
      { q: "Can I order accessories with matching apparel?", a: "Yes. Add apparel and accessories to the same order to create coordinated kits and bundles." },
    ],
  },

  bags: {
    sections: [
      { h: "Custom bags with your logo", p: [
        "A branded bag goes everywhere its owner goes: to work, to school, to the gym, on trips and on errands. Every journey is another chance for people to see your logo, which makes custom bags one of the best-value promotional items available. Bags are also useful, so recipients keep them and use them for years instead of tucking them away.",
        "This section includes backpacks, duffels, drawstring bags and tote bags in a wide range of sizes, fabrics and colours. Choose a bag, add your logo and preview it to scale before ordering.",
      ] },
      { h: "Choosing the right bag", p: [
        "Match the bag to how it will be used. Backpacks suit students, commuters, field staff and travellers who need to carry laptops and gear. Duffels are ideal for sports teams, gyms and weekend travel. Drawstring bags are lightweight, affordable and perfect for events, races, camps and school programs. Tote bags are versatile everyday carriers for groceries, books, trade show materials and retail purchases.",
        "Think about your budget per piece and the impression you want to make. A premium backpack or duffel works well as a gift for staff or top clients, while totes and drawstring bags are better for large giveaways.",
      ] },
      { h: "Fabrics and features", p: [
        "Cotton canvas totes have a natural, sturdy feel and are popular with retail, book and lifestyle brands. Polyester and nylon bags are lightweight, water-resistant and easy to clean, which suits sports, travel and outdoor use. Look for features such as padded laptop sleeves, water bottle pockets, zippered compartments and reinforced handles, depending on how the bag will be used.",
        "Recycled and organic fabric options are also available for businesses that want a more sustainable product.",
      ] },
      ACC_DECO,
      ORDER("bags"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Which bag is best for a giveaway?", a: "Tote and drawstring bags are affordable, useful and popular for events and welcome kits." },
      { q: "Which bags make good staff gifts?", a: "Backpacks and duffels are practical, premium gifts that people use every day." },
      { q: "Are recycled bags available?", a: "Yes. Some styles are made with recycled or organic materials. Look for these details on each product page." },
    ],
  },

  backpacks: {
    sections: [
      { h: "Custom backpacks", p: [
        "Backpacks are carried every day by students, commuters, technicians, sales reps and travellers, and they are seen in offices, schools, buses, airports and job sites. A custom backpack with your logo is a practical gift that people genuinely use, which keeps your brand visible for years. Backpacks are popular for employee onboarding kits, client gifts, school programs, conference speakers and sports teams.",
        "Our backpacks range from lightweight daypacks to padded laptop backpacks and rugged outdoor styles. Choose a colour, add your logo and preview the decoration before ordering.",
      ] },
      { h: "Features to look for", p: [
        "Laptop backpacks have a padded sleeve that protects a computer, plus organiser pockets for chargers, notebooks and pens. They suit office teams, students and field staff who work on the go. Daypacks are lighter and simpler, ideal for school, events and casual use. Outdoor and hiking backpacks add durable fabrics, water-resistant coatings, side bottle pockets and chest straps for comfort on longer days.",
        "Consider capacity, usually measured in litres, along with the number of compartments, padding on the straps and back panel, and reflective details for visibility when walking or cycling at night.",
      ] },
      { h: "Decorating backpacks", p: [
        "Backpacks are usually decorated on the front pocket or the main front panel. Embroidery gives a premium, durable finish that suits staff and client gifts. DTF printing reproduces detailed, full-colour logos with no minimum. Because backpacks have zippers, seams and pockets, the available logo area varies by style, and the design studio shows the space you can use for each product.",
        "A clean, centred logo of 3 to 4 inches wide is a common choice that looks professional and stays visible.",
      ] },
      { h: "Backpacks as gifts", p: [
        "A quality backpack makes a memorable welcome gift for new employees, especially when filled with a water bottle, notebook and branded apparel. For schools and youth programs, matching backpacks build team spirit and make it easy to spot students on field trips. For conferences and events, backpacks are a premium speaker or VIP gift that attendees use long after the event ends.",
      ] },
      ORDER("backpacks"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where is the logo placed on a backpack?", a: "Usually on the front pocket or main front panel. The design studio shows the available area for each style." },
      { q: "Do you have laptop backpacks?", a: "Yes. Several styles include padded laptop sleeves. Check each product page for the laptop size it fits." },
      { q: "Are backpacks good onboarding gifts?", a: "Yes. A branded backpack filled with useful items is a popular and practical welcome kit for new hires." },
    ],
  },

  duffels: {
    sections: [
      { h: "Custom duffel bags", p: [
        "Duffel bags carry gear to the gym, the rink, the field and the weekend away. Their large main compartment fits uniforms, shoes, towels and equipment, and their wide side panels give plenty of room for a bold logo. Custom duffels are a favourite for sports teams, gyms and fitness studios, travel programs, corporate retreats and staff gifts.",
        "Our duffels come in a range of sizes and fabrics, from compact gym bags to large travel and equipment bags. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "Sizes and features", p: [
        "Small gym duffels hold a change of clothes, shoes and a towel, while larger sports and travel duffels hold full equipment kits or a few days of clothing. Look for features such as separate shoe compartments, wet pockets for damp gear, end pockets for water bottles, padded shoulder straps and reinforced bases. Water-resistant polyester and nylon fabrics are durable and easy to wipe clean after outdoor use.",
        "Rolling duffels and convertible backpack duffels are also popular for travelling teams and frequent flyers.",
      ] },
      { h: "Decorating duffels", p: [
        "The side panel of a duffel is a large, flat area that suits a bold logo or team name. Embroidery gives a classic, durable look that holds up to heavy use, while DTF printing allows full-colour designs with no minimum. For teams, adding a player name or number to the end panel personalises each bag and makes it easy to identify in a busy change room.",
      ] },
      { h: "Duffels for teams and gyms", p: [
        "Matching team duffels look sharp when a team arrives at a tournament, and they keep each player's gear organised. Gyms and fitness studios sell branded duffels in their retail area and include them in membership packages. Companies give duffels as gifts for retreats, incentive trips and fitness challenges. Because they last for years, the cost per use is low and the brand exposure is high.",
        "Pair duffels with matching hoodies, joggers and towels for a complete team or gym kit.",
      ] },
      ORDER("duffel bags"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where does the logo go on a duffel bag?", a: "The side panel is the most common placement, with room for names or numbers on the end panel." },
      { q: "Can I personalise each bag with a name?", a: "Contact our team for personalised names or numbers, and we will help you set up the order." },
      { q: "Are duffels good for sports teams?", a: "Yes. They hold full equipment kits and look sharp when the whole team carries matching bags." },
    ],
  },

  drawstring: {
    sections: [
      { h: "Custom drawstring bags", p: [
        "Drawstring bags, also called cinch packs or sport packs, are lightweight bags that close with a cord and double as shoulder straps. They are inexpensive, easy to carry and useful for gym clothes, swim gear, school supplies and event giveaways. That makes them one of the most popular promotional bags for races, camps, schools, sports leagues, trade shows and community events.",
        "Our drawstring bags come in polyester, nylon, cotton and recycled fabrics in many colours. Add your logo and preview it on the front before ordering.",
      ] },
      { h: "Why drawstring bags work for events", p: [
        "When you need to hand out hundreds of bags, budget matters. Drawstring bags offer a large print area at a low cost per piece, and they are light enough to ship and store easily. Participants can use them right away to carry their race kit, conference materials or camp supplies, which means your logo is on display throughout the event and long afterwards.",
        "Race organisers often fill drawstring bags with a shirt, bib, sponsor samples and snacks. Schools and camps use them for gym kits and field trips.",
      ] },
      { h: "Fabrics and features", p: [
        "Polyester drawstring bags are light, durable and water-resistant, which suits sports and outdoor use. Cotton drawstring bags have a natural feel that suits lifestyle brands and eco-focused programs. Some styles add a zippered front pocket, reinforced corners or mesh panels for ventilation. Recycled polyester options are made from plastic bottles and appeal to sustainability-minded organisations.",
      ] },
      ACC_DECO,
      { h: "Planning quantities", p: [
        "For events, order a few more bags than your registration count to cover walk-ins, volunteers and sponsors. Screen printing becomes very cost-effective at larger quantities, so ordering for several events at once can lower the price per bag. Choose a colour that contrasts with your logo so it stands out from a distance.",
      ] },
      ORDER("drawstring bags"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is the best decoration for drawstring bags?", a: "Screen printing is the best value for larger runs with simple designs. DTF printing suits small orders and full-colour logos." },
      { q: "Are drawstring bags good for races and events?", a: "Yes. They are affordable, light and useful for carrying race kits and event materials." },
      { q: "Are recycled drawstring bags available?", a: "Yes. Some styles are made from recycled polyester. Look for this on the product page." },
    ],
  },

  totes: {
    sections: [
      { h: "Custom tote bags", p: [
        "Tote bags are the everyday carry-all. They hold groceries, books, laptops, gym clothes, beach gear and trade show materials, and they are reused again and again. A custom tote turns every trip to the store or the office into brand exposure. Totes are popular with retailers, bookstores, libraries, conferences, farmers' markets, non-profits and creators, and they are a sustainable alternative to single-use bags.",
        "Our totes range from lightweight cotton and recycled fabrics to heavy canvas and jute, in many sizes and colours. Add your design and preview it before ordering.",
      ] },
      { h: "Choosing a tote", p: [
        "Lightweight cotton totes are affordable and ideal for giveaways, events and retail packaging. Heavy canvas totes feel premium and hold heavier loads, which suits book shops, gift shops and merchandise. Gusseted totes have a wider base for groceries and bulky items. Zippered totes and totes with inside pockets suit work and travel. Look at handle length too: shorter handles are carried by hand, while longer handles go over the shoulder.",
        "Natural, black, navy and colour totes are available, and natural cotton gives a classic, eco-friendly look.",
      ] },
      { h: "Decorating totes", p: [
        "The large, flat front of a tote is one of the best printing surfaces available. Screen printing is the most popular method for totes, giving bold, durable colours at a low cost for 25 or more pieces. DTF printing handles detailed full-colour artwork with no minimum. Embroidery adds a premium finish on heavier canvas totes. Many brands use the whole front panel for an illustration or slogan, turning the tote into a piece of merchandise people want to carry.",
      ] },
      { h: "Totes for retail, events and merchandise", p: [
        "Retailers sell branded totes at the counter or give them with larger purchases. Conferences fill totes with programs and sponsor gifts. Artists, bands, podcasts and bookshops sell printed totes as affordable merchandise. Non-profits use totes for fundraising and awareness campaigns. Because totes are reused for years, they are one of the most cost-effective ways to keep a brand in public view.",
      ] },
      ORDER("tote bags"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is the best decoration for tote bags?", a: "Screen printing is the most popular and best value for 25+ totes. DTF printing suits small runs and full-colour designs." },
      { q: "What size print fits on a tote?", a: "It depends on the tote size. The design studio shows the available print area for each style." },
      { q: "Are canvas totes worth the extra cost?", a: "For merchandise and premium gifts, yes. Heavy canvas holds more weight and lasts longer." },
    ],
  },

  aprons: {
    sections: [
      { h: "Custom aprons", p: [
        "Aprons are part of the uniform in restaurants, cafes, bakeries, breweries, salons, garden centres, hardware stores and workshops. A branded apron keeps clothes clean, holds tools and order pads, and makes staff instantly recognisable to customers. Custom aprons are also popular merchandise for food and drink brands and gifts for home cooks, barbecue fans and crafters.",
        "Our aprons include full-length bib aprons, waist aprons and server aprons in cotton, polyester blends, canvas and denim. Choose a style, add your logo and preview it before ordering.",
      ] },
      { h: "Bib aprons and waist aprons", p: [
        "Bib aprons cover the chest and the front of the body, with a neck strap and waist ties. They offer the most protection and are the standard choice for kitchens, baristas, bakers and workshop staff. Waist aprons tie around the hips and leave the upper body free, which suits servers, bartenders and retail staff who need quick access to pockets for pens, order pads and payment devices.",
        "Look for adjustable neck straps, long waist ties, multiple pockets and stain-resistant or easy-care fabrics for busy environments.",
      ] },
      { h: "Decorating aprons", p: [
        "Embroidery is the most popular choice for aprons because it survives frequent washing and looks professional. The chest of a bib apron is the classic logo placement, and waist aprons are decorated on the front panel or a pocket. DTF printing offers full-colour designs with no minimum, and screen printing suits larger runs of canvas or cotton aprons for merchandise.",
        "Choose a thread colour that contrasts with the apron fabric so the logo is easy to read across a counter or dining room.",
      ] },
      { h: "Care and durability", p: [
        "Aprons in commercial kitchens are washed often. Polyester and cotton-polyester blends hold their colour and shape better than pure cotton and resist wrinkles. Darker colours such as black, charcoal and navy hide stains well. Keep a few spare aprons for each team member so a clean one is always available during busy services.",
      ] },
      ORDER("aprons"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Bib apron or waist apron?", a: "Bib aprons give full protection for kitchens and baristas. Waist aprons suit servers and retail staff who need easy pocket access." },
      { q: "What is the best decoration for aprons?", a: "Embroidery is the most durable for frequently washed aprons. DTF printing suits full-colour logos." },
      { q: "Which colours hide stains best?", a: "Black, charcoal and navy are the most practical for kitchens and workshops." },
    ],
  },

  blankets: {
    sections: [
      { h: "Custom blankets", p: [
        "A custom blanket is one of the most appreciated branded gifts you can give. Blankets are used at home on the couch, at cottages, in the car, at outdoor games and on picnics, and they are kept for years. That makes them a premium choice for holiday gifts, client appreciation, employee milestones, real estate closing gifts, fundraising and university and school merchandise.",
        "Our blankets include fleece throws, sherpa-lined blankets, knit blankets and outdoor and picnic blankets in a range of colours and sizes. Add your logo and preview it before you order.",
      ] },
      { h: "Choosing a blanket", p: [
        "Fleece throws are lightweight, soft and affordable, which suits larger gift programs and events. Sherpa-lined blankets have a soft fleece side and a plush, wool-like side for extra warmth and a premium feel. Knit blankets offer a cosy, home-decor look. Outdoor and picnic blankets often include a water-resistant backing and a carry strap, ideal for sporting events, concerts and camping.",
        "Consider the size as well: a standard throw of around 50 by 60 inches suits most uses.",
      ] },
      { h: "Decorating blankets", p: [
        "Embroidery is the classic decoration for blankets, usually in one corner where it is visible when the blanket is folded or draped. It gives a refined, long-lasting finish that suits premium gifts. Larger designs can be printed with DTF on some fabrics. Tonal embroidery, with thread close to the blanket colour, looks elegant and subtle, while contrasting thread makes the logo stand out.",
      ] },
      { h: "Blankets as gifts", p: [
        "Blankets are a natural holiday gift for staff and clients, especially in a Canadian winter. Real estate agents give branded blankets as closing gifts, schools sell them as alumni and spirit merchandise, and sports teams sell stadium blankets to fans. Pair a blanket with a mug and hot chocolate for a cosy gift box, or with a toque and hoodie for a winter bundle.",
        "Because blankets are not sized, they are easy to order in quantity without collecting any information from recipients.",
      ] },
      ORDER("blankets"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where does the logo go on a blanket?", a: "Usually in one corner, so it shows when the blanket is folded or draped." },
      { q: "Fleece or sherpa?", a: "Fleece is light and affordable. Sherpa-lined blankets are warmer and feel more premium." },
      { q: "Are blankets good corporate gifts?", a: "Yes. They are practical, kept for years and especially popular during the holidays." },
    ],
  },

  towels: {
    sections: [
      { h: "Custom towels", p: [
        "Branded towels are useful, long-lasting and always welcome. Golf towels hang on bags at every tournament, sport towels are used at gyms and on the sidelines, beach towels travel to lakes and pools, and hand towels add a finishing touch to spas and hotels. Custom towels are favourites for golf events, sports teams, fitness studios, resorts, swim clubs and summer giveaways.",
        "Our towels include golf towels, sport and gym towels, beach towels and hand towels in cotton terry, velour and microfibre. Add your logo and preview it before ordering.",
      ] },
      { h: "Choosing the right towel", p: [
        "Golf towels are compact, often with a grommet and hook to attach to a bag. Sport towels are slightly larger and quick-drying, ideal for gyms, yoga studios and teams. Beach towels are large and absorbent for pools, lakes and beaches. Cotton terry towels are thick and absorbent, velour towels have a smooth surface that shows decoration beautifully, and microfibre towels are light, quick-drying and easy to pack.",
      ] },
      { h: "Decorating towels", p: [
        "Embroidery is the most durable choice for towels because it survives frequent washing and holds up on thick terry loops. It is usually placed along the hem or in one corner. On velour and smooth microfibre, printed designs also look crisp and allow full-colour logos. A clean, centred logo near the hem looks professional on golf and sport towels.",
        "Choose a towel colour that contrasts with your logo, or use tonal embroidery for a subtle, upscale look.",
      ] },
      { h: "Towels for golf, teams and resorts", p: [
        "Golf tournaments often include a branded towel in every player gift bag, and pro shops sell them year-round. Sports teams and gyms hand out sport towels to members and athletes. Resorts, spas and hotels use branded towels to elevate the guest experience and sell them in gift shops. Swim clubs and summer camps give beach towels to members and campers as keepsakes.",
        "Towels are one size, so they are easy to order in quantity and ship without any sizing questions.",
      ] },
      ORDER("towels"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is the best decoration for towels?", a: "Embroidery is the most durable on terry towels. Printing works well on velour and microfibre for full-colour designs." },
      { q: "Are golf towels good for tournaments?", a: "Yes. Golf towels are a staple of player gift bags and pro shops." },
      { q: "Which towel fabric dries fastest?", a: "Microfibre dries fastest and packs small, which suits sport and travel." },
    ],
  },
};

export default ACCESSORIES;
