// Guide text + FAQs: apparel Outerwear and Bottoms, keyed by taxonomy id.
const DECO_FAQ = { q: "Which decoration method should I choose?", a: "DTF printing suits full-colour designs and small quantities, with no minimum. Screen printing is the best value for 25+ pieces with 1 to 4 ink colours. Embroidery (10+ pieces) gives a stitched, premium finish that is ideal for jackets, vests and workwear." };
const PREVIEW_FAQ = { q: "Can I see my logo on the garment before I order?", a: "Yes. Our design studio lets you upload your logo, place it on the garment, resize it and preview it to scale on your chosen colour before you add it to the cart." };
const ORDER = (name) => ({ h: `Order custom ${name}`, p: [
  `Browse the styles above, open a product and start designing. The price per piece is shown instantly and drops as your quantity grows, with any setup fees listed clearly before checkout. We decorate in Mississauga, Ontario and ship across Canada. If you need help choosing a style, size range or decoration method, call or email our team.`,
] });

const OUTER_BOTTOMS = {
  outerwear: {
    sections: [
      { h: "Custom jackets, vests and outerwear", p: [
        "Outerwear is the most visible layer your team wears. In Canada, jackets, vests and fleece are worn for much of the year, which means a logo on outerwear is seen on job sites, at events, on the sidelines and around town for months at a time. Custom outerwear keeps your team warm and dry while presenting a professional, unified look to customers.",
        "Our Outerwear department covers everything from lightweight windbreakers and rain coats to insulated jackets, fleece, shirt jackets, rugged workwear and vests. Choose a style and colour in our design studio, upload your logo, place it and preview it to scale. Select your sizes and quantities and the price updates instantly, with lower prices for larger orders.",
      ] },
      { h: "What you'll find here", list: [
        "Jackets: insulated, soft shell and casual jackets for cold weather and corporate wear",
        "Fleece: warm fleece jackets and pullovers for layering",
        "Rain Coats: waterproof shells for wet weather",
        "Shirt Jackets: heavyweight shirt jackets and shackets for a rugged, casual look",
        "Windbreakers: lightweight wind-resistant jackets for spring, fall and sport",
        "Workwear: durable jackets built for trades and outdoor crews",
        "Vests: insulated, fleece and soft shell vests for core warmth with free arms",
      ], p: [] },
      { h: "Decorating outerwear", p: [
        "Embroidery is the most popular choice for jackets and vests. It gives a premium, durable finish that holds up to weather and wear, and it starts at 10 pieces. A left-chest logo is the classic placement, often with a larger logo or company name across the back for visibility. DTF printing offers full-colour logos with no minimum and works on many outerwear fabrics, which makes it a good choice for small teams and detailed designs. Screen printing suits larger orders of 25 or more where the fabric allows.",
        "Some technical fabrics, such as waterproof shells with coatings, have special requirements. Each product page shows which methods are available, and our team can advise on the best option for a particular style.",
      ] },
      { h: "Choosing the right outerwear", p: [
        "Think about the climate and the work. Outdoor crews in winter need insulated jackets or a fleece layered under a shell. Field staff in spring and fall are comfortable in soft shells, windbreakers and vests. Rain coats are essential for wet climates and outdoor events. Corporate teams often prefer soft shells and quilted jackets that look smart over business casual clothing.",
        "Layering is the most flexible approach for Canadian weather. A fleece or vest over a long sleeve tee or polo, with a shell on top for wind and rain, can be adjusted as conditions change through the day and across the seasons.",
      ] },
      { h: "Outerwear as a gift", p: [
        "Branded jackets and vests are among the most valued corporate gifts. They are practical, worn for years and visible every time they are worn. Many companies give embroidered soft shells or quilted vests to staff during the holidays, to new hires as part of an onboarding kit, or to top clients and partners. Because quality outerwear lasts, the cost per wear is very low.",
      ] },
      ORDER("outerwear"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is the best placement for a jacket logo?", a: "The left chest is the classic placement. A larger logo or company name across the upper back adds visibility." },
      { q: "Can waterproof jackets be decorated?", a: "Many can, but some coated fabrics have limits. Each product page shows the available decoration methods, and our team can advise." },
      { q: "Are jackets good corporate gifts?", a: "Yes. Embroidered soft shells, vests and fleece are practical, long-lasting and among the most appreciated branded gifts." },
    ],
  },

  jackets: {
    sections: [
      { h: "Custom jackets with your logo", p: [
        "A custom jacket keeps your team warm and makes your brand visible wherever they go. Embroidered jackets are worn by contractors and service technicians on calls, by delivery and transport crews, by coaches and sports teams on the sidelines, and by corporate teams at events and in the office. Because people wear jackets every day through the colder months, they deliver some of the longest-lasting brand exposure of any garment.",
        "Choose a jacket style and colour in our design studio, upload your logo and position it, then preview it to scale. Pick your sizes and quantities and the price updates instantly, with lower prices for larger orders. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Jacket styles", p: [
        "Soft shell jackets are lightweight, stretchy and wind- and water-resistant, making them a versatile choice for spring, fall and mild winter days. Insulated and puffer jackets provide serious warmth for cold weather and outdoor work. Quilted jackets look sharp over business casual clothing. Bomber and casual jackets suit teams, schools and merchandise. Check each product page for fabric, insulation, water resistance, pockets and hood options.",
        "Many styles come in men's and women's fits, and some in youth sizes, so you can outfit everyone in a matching look.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, the classic, durable choice for jackets",
        "DTF printing: full-colour logos with no minimum, on suitable fabrics",
        "Screen printing: 25+ pieces with 1 to 4 colours, for larger orders where the fabric allows",
      ], p: [
        "A left-chest logo is standard, and a large back logo or company name gives extra visibility at a distance, which is especially valuable for crews and service teams.",
      ] },
      { h: "Who orders custom jackets?", p: [
        "Construction, landscaping, snow removal and trades companies order jackets so their crews are warm and identifiable on site. Property management and security teams use them as uniforms. Schools and sports teams order jackets for coaches and players. Corporate teams wear soft shells at events, trade shows and outdoor meetings. Many businesses also give jackets as holiday or milestone gifts, since a quality jacket is used for years.",
      ] },
      { h: "Tips for choosing jackets", p: [
        "Match the jacket to the conditions your team works in. If staff move between indoors and outdoors, a soft shell or a light insulated jacket avoids overheating. For long hours outside in winter, choose an insulated jacket with a hood, and consider pairing it with a fleece layer. Darker colours hide dirt and wear; brighter colours improve visibility. For crews working near traffic, look at our Hi-Vis & Safety category for compliant high-visibility jackets.",
        "Check the size chart carefully, and consider ordering a size up for staff who wear thick layers underneath.",
      ] },
      { h: "Caring for your jackets", p: [
        "Follow the care label on each jacket. Most can be washed on a gentle cycle in cold water with the zippers closed, and hung or tumbled dry on low heat. Avoid fabric softener on technical fabrics, as it can reduce water resistance. Embroidery is durable and keeps its shape through regular cleaning, so your logo stays crisp season after season.",
      ] },
      ORDER("jackets"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is a soft shell jacket?", a: "A lightweight, stretchy jacket that resists wind and light rain. It is versatile for spring, fall and mild winter days." },
      { q: "Should I order jackets a size up?", a: "If staff will wear thick layers underneath, ordering a size up can be more comfortable. Check each size chart." },
      { q: "Do you have high-visibility jackets?", a: "Yes, see our Hi-Vis & Safety category under Personal Protection." },
    ],
  },

  "outerwear-fleece": {
    sections: [
      { h: "Custom fleece jackets and pullovers", p: [
        "Fleece is warm, soft, lightweight and quick to dry, which makes it one of the most practical layers for Canadian weather. A fleece jacket can be worn on its own on cool days or layered under a shell in winter. With an embroidered logo, fleece becomes a comfortable uniform for outdoor crews, coaches, school staff, retail teams and corporate offices, and a popular gift for employees and clients.",
        "Choose a fleece style and colour in our design studio, upload your logo, position it and preview it to scale. Select sizes and quantities and the price updates instantly, with lower prices for larger orders. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Fleece styles", p: [
        "You will find full-zip fleece jackets, quarter-zip and half-zip pullovers, and fleece vests in a range of weights. Microfleece is thin and light, ideal for layering under jackets. Midweight fleece is warm enough to wear on its own in spring and fall. Heavyweight and sherpa-style fleece offer extra warmth and a premium feel. Check each product page for fabric weight, pockets and fit.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, the most popular choice for fleece",
        "DTF printing: full-colour logos with no minimum on suitable fleece fabrics",
        "Screen printing: 25+ pieces with 1 to 4 colours, where the fleece surface allows",
      ], p: [
        "Fleece has a soft, textured surface, so embroidery usually gives the cleanest, most durable result. A left-chest logo is classic; add a back logo for visibility.",
      ] },
      { h: "Who orders custom fleece?", p: [
        "Landscaping and construction crews layer fleece under high-visibility vests and shells. Schools and daycares outfit staff for outdoor supervision. Coaches and sports teams wear fleece on the sidelines. Retail stores and garden centres use fleece as cool-weather uniforms. Corporate teams give fleece jackets as gifts and wear them at outdoor events. Because fleece is comfortable and versatile, it is one of the most-worn branded garments people own.",
      ] },
      { h: "Layering with fleece", p: [
        "Fleece works best as part of a layering system. Start with a tee or polo, add a fleece for warmth, and top it with a shell or rain coat when wind or rain arrives. This flexibility lets your team adjust throughout the day as they move between indoors and outdoors. If you are building a cold-weather uniform, choose a fleece and shell in coordinating colours with matching logos.",
        "When sizing, remember that fleece may be worn over thicker layers. Check each size chart and consider a size up for outdoor crews.",
      ] },
      { h: "Caring for fleece", p: [
        "Wash fleece inside out in cold water with zippers closed and tumble dry on low or hang to dry. Avoid high heat and fabric softener, which can cause pilling and reduce softness. Embroidery holds up well to washing, keeping your logo crisp through many seasons of wear.",
      ] },
      ORDER("fleece"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Is embroidery or printing better on fleece?", a: "Embroidery usually gives the cleanest, most durable result on textured fleece. DTF printing is available for full-colour logos on suitable fabrics." },
      { q: "What is microfleece?", a: "A thin, lightweight fleece that is ideal for layering under jackets while still adding warmth." },
      { q: "How do I stop fleece from pilling?", a: "Wash inside out in cold water, avoid fabric softener and dry on low heat or hang to dry." },
    ],
  },

  "rain-coats": {
    sections: [
      { h: "Custom rain coats and waterproof shells", p: [
        "When the weather turns wet, a good rain coat keeps your team dry, comfortable and productive. Custom rain coats are essential for outdoor crews, delivery drivers, landscapers, event staff, guides, security teams and anyone who works through rain and wind. With your logo on the chest or back, your team stays identifiable and professional even in the worst weather.",
        "Choose a rain coat style and colour in our design studio, upload your logo and position it, then preview it to scale. Pick sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Rain coat features", p: [
        "Rain coats range from lightweight packable shells to heavier waterproof jackets. Look for features such as sealed or taped seams, adjustable hoods, storm flaps over zippers, ventilation and adjustable cuffs. Some styles have a breathable membrane that lets moisture escape, which keeps the wearer comfortable during physical work. Check each product page for waterproof ratings, fabric details and fit.",
        "Rain coats are usually worn over other layers, so check the size chart and consider ordering a size up for crews who wear fleece or hoodies underneath.",
      ] },
      { h: "Decorating waterproof fabrics", list: [
        "Embroidery: 10+ pieces on suitable shells, a durable, premium finish",
        "DTF printing: full-colour logos with no minimum on compatible fabrics",
      ], p: [
        "Waterproof fabrics have coatings and membranes, so the decoration method matters. Embroidery creates small needle holes, which is usually fine on chest logos but can affect waterproofing on very technical shells. DTF printing is applied with heat and pressure and works on many coated fabrics. Each product page lists the available methods, and our team can recommend the best option.",
      ] },
      { h: "Who orders rain coats?", p: [
        "Landscaping, construction and property maintenance companies keep rain coats for every crew member. Delivery and courier teams wear them on wet days. Golf courses, marinas, campgrounds and tour operators supply them to staff. Event organisers order them for volunteers at outdoor festivals and races. Schools and camps provide them for outdoor programs. Branded rain gear shows customers that your team is prepared and professional in any weather.",
      ] },
      { h: "Visibility in the rain", p: [
        "Rain reduces visibility, so colour choice matters. Bright colours such as yellow, orange and lime are easier to see in grey weather, which is important for crews working near roads or equipment. For work that requires certified high-visibility clothing, see our Hi-Vis & Safety category. For corporate and guest-facing teams, darker colours such as black and navy look smart and hide wear.",
      ] },
      { h: "Caring for rain coats", p: [
        "Follow the care label. Most rain coats can be washed gently in cold water with a mild detergent and hung to dry. Avoid fabric softener and high heat, which can damage waterproof coatings. Re-treating the surface with a waterproofing spray from time to time helps water bead off and keeps the coat performing well.",
      ] },
      ORDER("rain coats"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Does embroidery affect waterproofing?", a: "Embroidery creates small needle holes. This is usually fine for chest logos, but on very technical shells DTF printing may be the better choice. Our team can advise." },
      { q: "Should rain coats be ordered a size up?", a: "If they will be worn over fleece or hoodies, a size up is often more comfortable. Check each size chart." },
      { q: "Which colours are best for visibility in rain?", a: "Bright colours such as yellow, orange and lime are easiest to see. For certified hi-vis, see our Hi-Vis & Safety category." },
    ],
  },

  "shirt-jackets": {
    sections: [
      { h: "Custom shirt jackets", p: [
        "Shirt jackets, sometimes called shackets, combine the look of a heavy flannel or twill shirt with the warmth of a light jacket. They are rugged, comfortable and stylish, which makes them a favourite for trades, breweries, coffee shops, outdoor brands, creative studios and casual corporate teams. With an embroidered logo or a patch-style design, a shirt jacket gives your team a modern workwear look.",
        "Choose a shirt jacket style and colour in our design studio, upload your logo, position it and preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Styles and fabrics", p: [
        "Shirt jackets come in heavyweight flannels, brushed twills, canvas and quilted or sherpa-lined versions for extra warmth. Most have button or snap fronts, chest pockets and a relaxed fit that layers over tees and hoodies. Check each product page for fabric weight, lining, pockets and colour options.",
        "Because shirt jackets are worn over other layers, check the size chart and consider the layers your team will wear underneath.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, ideal for chest logos above or beside pockets",
        "DTF printing: full-colour logos with no minimum, great for back designs",
      ], p: [
        "Chest pockets and button plackets affect logo placement. A logo above the left pocket, on the pocket flap or across the upper back works well. Embroidered designs suit the textured, heritage look of flannel and twill.",
      ] },
      { h: "Who orders shirt jackets?", p: [
        "Carpenters, electricians and contractors wear them as rugged uniform layers. Craft breweries, distilleries, coffee roasters and restaurants use them for staff and sell them as merchandise. Outdoor brands, outfitters and cottage-country businesses love their heritage style. Creative agencies and tech companies choose them as casual, modern team apparel. Shirt jackets are also popular gifts because they suit everyday wear outside work.",
      ] },
      { h: "Design ideas", p: [
        "Shirt jackets suit understated, heritage-inspired designs: a simple embroidered logo, a badge-style emblem or your company name in a classic font. Tone-on-tone thread gives a subtle, premium look, while contrast thread makes the logo pop. For merchandise, a larger embroidered or printed design across the back adds a statement. Preview several colour combinations in the design studio before ordering.",
      ] },
      { h: "Care tips", p: [
        "Wash shirt jackets in cold water and hang to dry or tumble dry on low heat to prevent shrinking, especially for cotton flannel. Lined and quilted styles may need a gentle cycle. Embroidery holds up well to washing and keeps its texture over time.",
      ] },
      ORDER("shirt jackets"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is a shacket?", a: "A shirt jacket: a heavyweight shirt-style layer, often flannel or twill, that is worn like a light jacket." },
      { q: "Where should I put my logo on a shirt jacket?", a: "Above the left chest pocket, on the pocket flap or across the upper back." },
      { q: "Are shirt jackets good for merchandise?", a: "Yes. Their heritage style makes them popular merchandise for breweries, coffee shops and outdoor brands." },
    ],
  },

  windbreakers: {
    sections: [
      { h: "Custom windbreakers", p: [
        "Windbreakers are lightweight jackets that block wind and light rain without adding bulk. They are perfect for spring and fall, cool summer evenings, outdoor events and sports, and they pack down easily for travel. Custom windbreakers are popular with sports teams, coaches, golf events, running clubs, school groups, event staff and corporate teams who want a sporty, branded layer.",
        "Choose a windbreaker style and colour in our design studio, upload your logo and position it, then preview it to scale. Pick sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Windbreaker styles", p: [
        "Styles include full-zip jackets, quarter-zip and half-zip pullovers (anoraks), and packable jackets that fold into a pocket. Many have hoods, mesh linings for breathability and elastic or adjustable cuffs. Fabrics are usually lightweight nylon or polyester with a wind-resistant and often water-resistant finish. Check each product page for features and fit.",
      ] },
      { h: "Decoration options", list: [
        "DTF printing: full-colour logos with no minimum on lightweight fabrics",
        "Embroidery: 10+ pieces for a premium chest logo on suitable styles",
        "Screen printing: 25+ pieces with 1 to 4 colours where the fabric allows",
      ], p: [
        "Lightweight windbreaker fabrics are thin, so smaller embroidered logos and flexible prints give the best result. A chest logo with a larger back design is a popular layout for teams and events.",
      ] },
      { h: "Who orders windbreakers?", p: [
        "Sports teams and coaches wear them for warm-ups and on the sidelines. Golf tournaments give them to players and volunteers. Running and cycling clubs use them for training in cool weather. Schools order them for teams, trips and staff. Event organisers outfit volunteers for spring and fall events. Corporate teams wear them at outdoor gatherings, company retreats and trade shows. Their light weight and packability make them easy to bring anywhere.",
      ] },
      { h: "Design tips", p: [
        "Windbreakers have a sporty look that suits bold colours and clean designs. Team colours with contrasting logos work well, and colour-blocked styles stand out at events. Keep text and logos proportionate to the lightweight fabric. Use high-resolution or vector artwork and preview your design on the chosen colour in the studio before ordering.",
        "For mixed groups, check the size chart and order a range of sizes. Windbreakers are usually worn over light layers, so standard sizing works for most people.",
      ] },
      { h: "Care tips", p: [
        "Wash windbreakers in cold water on a gentle cycle with zippers closed, and hang to dry. Avoid high heat and fabric softener, which can affect water-resistant finishes and prints.",
      ] },
      ORDER("windbreakers"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Are windbreakers waterproof?", a: "Most are wind-resistant and water-resistant for light rain. For heavy rain, see our Rain Coats category." },
      { q: "What is an anorak?", a: "A pullover windbreaker with a partial zip, often with a hood and a front pocket." },
      { q: "Is embroidery possible on thin windbreakers?", a: "Yes, on suitable styles. Smaller logos work best on lightweight fabrics, and DTF printing is a flexible alternative." },
    ],
  },

  "outerwear-workwear": {
    sections: [
      { h: "Custom workwear jackets", p: [
        "Workwear outerwear is built for people who work with their hands. Heavy-duty canvas, duck and ripstop jackets resist abrasion, wind and cold, with reinforced seams, utility pockets and durable zippers designed for daily use on job sites. With your company logo embroidered on the chest or printed across the back, workwear turns your crew into a professional, identifiable team.",
        "Choose a workwear style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Workwear features", p: [
        "Look for heavyweight fabrics such as cotton duck and canvas, insulated or quilted linings for cold weather, reinforced elbows and cuffs, tool and phone pockets, and hoods for extra protection. Some styles include water-repellent finishes. Check each product page for fabric, insulation, pockets and fit, and consider whether your crew will layer hoodies or fleece underneath.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, the most durable choice for heavy workwear fabrics",
        "DTF printing: full-colour logos with no minimum on suitable fabrics",
      ], p: [
        "Embroidery holds up best to the abrasion and frequent washing that workwear goes through. A left-chest logo with your company name or phone number across the back gives maximum visibility on job sites.",
      ] },
      { h: "Who orders workwear?", p: [
        "Construction companies, general contractors, carpenters, electricians, plumbers, HVAC technicians, landscapers, roofers, snow removal crews, warehouses, farms and municipal crews all rely on durable workwear. Branded jackets help customers recognise your team on site, support a professional image when crews visit homes and businesses, and build pride within the team.",
      ] },
      { h: "Building a crew uniform", p: [
        "A complete cold-weather uniform might include a branded tee or long sleeve, a hoodie or fleece layer, and a workwear jacket on top, all in coordinating colours with the same logo. For crews working near traffic or heavy equipment, add certified high-visibility vests or jackets from our Hi-Vis & Safety category. Keep a record of each worker's size and order a few spares so replacements are ready when gear wears out.",
        "Darker colours such as brown, black, charcoal and navy hide dirt and wear, while brighter colours improve visibility.",
      ] },
      { h: "Care tips", p: [
        "Brush off dirt before washing, wash in cold water with zippers and snaps closed, and hang or tumble dry on low. Heavy canvas softens over time with washing. Embroidery keeps its look through regular cleaning, so your logo stays sharp for the life of the jacket.",
      ] },
      ORDER("workwear jackets"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Which decoration is most durable on workwear?", a: "Embroidery holds up best to abrasion and frequent washing on heavy canvas and duck fabrics." },
      { q: "Should I add my phone number to work jackets?", a: "Many companies add their name and phone number or website across the back, which turns every jacket into advertising on job sites." },
      { q: "Do you have high-visibility workwear?", a: "Yes, see our Hi-Vis & Safety category for high-visibility vests and jackets." },
    ],
  },

  vests: {
    sections: [
      { h: "Custom vests", p: [
        "Vests keep the core warm while leaving the arms free to move, which makes them one of the most practical layers for active work and changing weather. A custom vest with an embroidered logo is a favourite for corporate teams, real estate agents, financial advisors, golf events, retail and garden centre staff, coaches and outdoor crews. Vests layer easily over polos, dress shirts, hoodies and long sleeves, and under shells in winter.",
        "Choose a vest style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Vest styles", p: [
        "Puffer and quilted vests provide lightweight insulation and a modern look. Soft shell vests resist wind and light rain and have a smooth, professional finish. Fleece vests are soft, warm and casual. Workwear vests in canvas or duck are built for job sites. Check each product page for insulation, pockets, fabric and fit.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, the classic choice for a professional chest logo",
        "DTF printing: full-colour logos with no minimum on suitable fabrics",
      ], p: [
        "A left-chest logo is standard on vests. On quilted vests, the stitching channels affect where a logo sits, so choose a size that fits within the channels for a clean look. A back logo adds visibility for crews and event staff.",
      ] },
      { h: "Who orders custom vests?", p: [
        "Corporate teams wear embroidered puffer and soft shell vests over business casual outfits, especially in finance, real estate and tech. Golf tournaments give vests to players and sponsors. Garden centres, hardware stores and farmers' markets use them as staff uniforms. Coaches wear them on the sidelines. Outdoor crews layer them over hoodies for extra warmth without restricting movement. Vests are also one of the most popular corporate gifts.",
      ] },
      { h: "Gifting and uniforms", p: [
        "Vests make excellent gifts because they fit a wide range of body types and wardrobes. A quilted or soft shell vest with a subtle embroidered logo is something recipients wear outside work, keeping your brand visible. For uniforms, pair vests with polos or dress shirts in coordinating colours, and keep a record of sizes for easy reorders.",
        "When choosing sizes, consider the layers underneath. A vest worn over a hoodie may need a size up, while one worn over a dress shirt fits true to size.",
      ] },
      { h: "Care tips", p: [
        "Wash vests in cold water on a gentle cycle with zippers closed and tumble dry on low. For insulated puffer vests, a few clean tennis balls in the dryer help restore loft. Avoid fabric softener on soft shells to protect water resistance.",
      ] },
      ORDER("vests"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where should my logo go on a quilted vest?", a: "On the left chest, sized to fit within the quilting channels for a clean look." },
      { q: "Are vests good corporate gifts?", a: "Yes. They suit many body types and wardrobes and are worn often, which keeps your brand visible." },
      { q: "What is the difference between a puffer and a soft shell vest?", a: "A puffer vest is insulated and quilted for warmth; a soft shell vest is smooth, stretchy and resists wind and light rain." },
    ],
  },

  bottoms: {
    sections: [
      { h: "Custom pants, shorts and joggers", p: [
        "Branded bottoms complete the look. Matching sweatpants and joggers turn team hoodies into full sets, custom shorts keep sports teams and camps comfortable in summer, durable work pants and coveralls equip crews for the job, and loungewear makes a cozy gift or merchandise line. Our Bottoms department brings these categories together so you can outfit your team from head to toe.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly, with lower prices for larger orders. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "What you'll find here", list: [
        "Activewear Bottoms: performance pants and shorts for sport and training",
        "Sweatpants & Joggers: fleece bottoms for teams, schools and merchandise",
        "Loungewear: soft, relaxed bottoms for comfort and gifting",
        "Pants: work and casual pants for uniforms",
        "Shorts: athletic and casual shorts for summer teams and events",
        "Coveralls: full-body work garments for trades and industrial crews",
      ], p: [] },
      { h: "Decorating bottoms", p: [
        "Bottoms have smaller decoration areas than tops, so logos are usually placed on the upper thigh, hip or back pocket area. DTF printing works well on fleece and performance fabrics with no minimum. Embroidery adds a premium touch to joggers, sweatpants and work pants starting at 10 pieces. Screen printing suits larger team orders of 25 or more with a simple logo.",
        "A small logo on the left thigh is the classic placement for sweatpants and shorts. Coveralls offer chest and back areas similar to jackets, which makes them easy to brand for visibility on job sites.",
      ] },
      { h: "Matching sets", p: [
        "Matching sets are increasingly popular for teams, schools, gyms, brands and corporate gifts. Pair a hoodie or crewneck with joggers in the same colour and logo for a coordinated look that people love to wear. For sports teams, matching shorts and performance tees create a complete uniform. Ordering tops and bottoms together ensures colours match and simplifies sizing.",
      ] },
      { h: "Sizing tips", p: [
        "Bottoms sizing varies more between styles than tops, so check each size chart for waist, hip and inseam measurements where provided. Collect sizes from team members in advance where possible, and order a few extras in common sizes. Youth sizes are available for many styles, which makes it easy to outfit school and junior teams.",
      ] },
      { h: "Order custom bottoms", p: [
        "Browse the categories above or scroll through every product, open a style and start designing. The price per piece drops as your quantity grows. Contact our team for help with sizing, sets or decoration.",
      ] },
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where do logos go on pants and shorts?", a: "Usually on the upper thigh or hip, with the left thigh the most common placement." },
      { q: "Can I order matching hoodie and jogger sets?", a: "Yes. Choose a hoodie and jogger in the same colour and use the same logo for a coordinated set." },
      { q: "Do you have youth sizes?", a: "Many bottoms come in youth sizes. Check each product's size options." },
    ],
  },

  "activewear-bottoms": {
    sections: [
      { h: "Custom activewear bottoms", p: [
        "Performance pants, shorts and leggings are designed for movement, training and competition. Made from lightweight, moisture-wicking and often stretchy fabrics, they keep athletes comfortable and dry. Custom activewear bottoms are ideal for sports teams, gyms and fitness studios, running clubs, dance studios, summer camps and corporate wellness programs.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Styles and features", p: [
        "You will find athletic shorts, training pants, track pants and leggings in performance fabrics. Features may include stretch for freedom of movement, moisture-wicking and quick-dry fabrics, mesh panels for ventilation, zip pockets and tapered or relaxed fits. Check each product page for details and size charts, including women's and youth sizes where available.",
      ] },
      { h: "Decoration options", list: [
        "DTF printing: flexible, full-colour logos with no minimum, ideal for stretch fabrics",
        "Screen printing: 25+ pieces with 1 to 4 colours for team orders",
        "Embroidery: 10+ pieces for small logos on heavier performance fabrics",
      ], p: [
        "Stretch fabrics move with the body, so flexible decorations such as DTF prints are usually the best choice. Place logos on the upper thigh or hip, away from seams.",
      ] },
      { h: "Who orders activewear bottoms?", p: [
        "Sports teams order matching shorts and track pants for practices and games. Gyms and studios sell branded shorts and leggings to members. Dance and cheer teams wear coordinated bottoms for practice and performances. Running clubs and race organisers include them in team kits. Summer camps outfit staff with comfortable shorts. Corporate wellness programs give activewear as rewards for fitness challenges.",
      ] },
      { h: "Building a team kit", p: [
        "A complete team kit often includes performance tees or tanks, shorts or track pants, and a warm-up layer such as a hoodie or windbreaker, all in team colours with matching logos. Ordering the kit together ensures colours coordinate and makes sizing easier. Collect sizes from each player in advance and order a few spares for new members.",
        "Bright team colours and contrasting logos make your team easy to spot at tournaments and events.",
      ] },
      { h: "Care tips", p: [
        "Wash performance bottoms inside out in cold water and hang or tumble dry on low. Avoid fabric softener, which can reduce moisture-wicking, and avoid high heat, which can damage stretch fibres and prints.",
      ] },
      ORDER("activewear bottoms"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Which decoration works best on stretch fabrics?", a: "DTF printing is flexible and moves with stretch fabrics, which makes it the best choice for most activewear bottoms." },
      { q: "Where should logos go on shorts?", a: "On the upper thigh or hip, away from seams and pockets." },
      { q: "Can I order a full team kit?", a: "Yes. Combine tops, bottoms and warm-up layers in matching colours with the same logo." },
    ],
  },

  "sweatpants-joggers": {
    sections: [
      { h: "Custom sweatpants and joggers", p: [
        "Sweatpants and joggers are comfort essentials. Paired with a matching hoodie or crewneck, they create a coordinated set that teams, schools, gyms, brands and businesses love. Custom joggers are popular as team warm-ups, spirit wear, merchandise, loungewear gifts and comfortable uniforms for casual workplaces.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Sweatpants or joggers?", p: [
        "Classic sweatpants have a relaxed, straight or open leg and are known for comfort. Joggers have a tapered leg with elastic or ribbed cuffs at the ankle, giving a modern, athletic look that pairs well with sneakers. Both are usually made from soft cotton-polyester fleece with an elastic waistband and drawcord, and many include pockets. Check each product page for fabric weight, pockets and fit.",
      ] },
      { h: "Decoration options", list: [
        "DTF printing: full-colour logos with no minimum",
        "Embroidery: 10+ pieces for a premium logo on the thigh or hip",
        "Screen printing: 25+ pieces with 1 to 4 colours for team and school orders",
      ], p: [
        "The left thigh is the classic logo placement. Some groups add a second design down the leg or on the back. Keep logos away from pockets and seams for a clean result.",
      ] },
      { h: "Matching sets", p: [
        "Matching hoodie and jogger sets are one of the most popular custom apparel orders. Choose the same colour for both pieces, or a contrasting combination such as a grey hoodie with black joggers, and use the same logo for a coordinated look. Sets make excellent team warm-ups, merchandise bundles, staff gifts and spirit wear for schools and clubs.",
        "Ordering both pieces together ensures the colours match exactly and simplifies collecting sizes.",
      ] },
      { h: "Who orders custom joggers?", p: [
        "Sports teams wear them for travel and warm-ups. Schools and universities sell them as spirit wear. Gyms and studios offer them as merchandise. Brands and creators include them in clothing lines. Companies give jogger sets as cozy holiday gifts or for remote work welcome kits. Dance studios and cheer teams wear them for practices and competitions.",
      ] },
      { h: "Sizing and care", p: [
        "Check the size chart for waist and inseam where provided, and order a range of sizes for your group. Youth sizes are available for many styles. Wash inside out in cold water and tumble dry on low to prevent shrinking and protect the decoration.",
      ] },
      ORDER("sweatpants and joggers"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "What is the difference between sweatpants and joggers?", a: "Joggers have a tapered leg with cuffed ankles for a modern look. Sweatpants usually have a relaxed straight or open leg." },
      { q: "Where should I put my logo on joggers?", a: "The left thigh is the classic placement. Keep logos away from pockets and seams." },
      { q: "Can I order matching hoodie and jogger sets?", a: "Yes. Choose both pieces in matching colours with the same logo for a coordinated set." },
    ],
  },

  loungewear: {
    sections: [
      { h: "Custom loungewear", p: [
        "Loungewear is all about comfort. Soft, relaxed bottoms and sets made for relaxing at home, travelling or casual days are popular as gifts, merchandise and team apparel. Custom loungewear with a subtle logo makes a thoughtful employee gift, a cozy addition to a brand's merchandise line, or a comfortable keepsake for events, retreats and teams.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Styles and fabrics", p: [
        "Loungewear includes soft lounge pants, relaxed shorts and comfortable sets in fabrics such as brushed fleece, French terry, jersey knit and soft blends. These fabrics feel gentle against the skin and drape comfortably. Check each product page for fabric, fit and size range.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, a subtle, premium logo that suits loungewear",
        "DTF printing: full-colour designs with no minimum",
        "Screen printing: 25+ pieces with 1 to 4 colours for larger orders",
      ], p: [
        "Small, understated logos usually look best on loungewear. A tonal embroidered logo on the thigh or a small print near the hip gives a premium, retail-ready look.",
      ] },
      { h: "Gift ideas", p: [
        "Loungewear makes an excellent gift for employees, clients and members. Many companies send loungewear sets in remote-work welcome kits, holiday gift boxes and wellness packages. Spas, hotels and wellness brands sell branded loungewear to guests. Wedding parties and bachelorette groups order matching lounge sets as keepsakes. Teams and clubs enjoy cozy sets for travel and team events.",
        "Pair lounge pants with a matching hoodie, crewneck or tee for a complete set, and consider adding a toque or blanket for a premium gift bundle.",
      ] },
      { h: "Design tips", p: [
        "Keep designs minimal for a sophisticated look that people are happy to wear outside the house. Tone-on-tone colours, small embroidered logos and soft neutral shades such as heather grey, oatmeal, navy and black are popular choices. Preview several options in the design studio before ordering.",
      ] },
      { h: "Sizing and care", p: [
        "Loungewear is usually cut for a relaxed fit. Check the size chart and order a range of sizes for gifts. Wash in cold water and tumble dry on low or hang to dry to keep fabrics soft and decorations looking their best.",
      ] },
      ORDER("loungewear"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Is loungewear a good corporate gift?", a: "Yes. It is comfortable, useful and popular in remote-work kits, holiday boxes and wellness packages." },
      { q: "What logo style suits loungewear?", a: "Small, understated logos, such as tonal embroidery on the thigh, give a premium, retail-ready look." },
      { q: "Can I create matching lounge sets?", a: "Yes. Pair lounge pants with a matching hoodie, crewneck or tee in the same colour and logo." },
    ],
  },

  pants: {
    sections: [
      { h: "Custom work and uniform pants", p: [
        "Pants are a core part of any uniform. Durable work pants equip trades and crews for demanding jobs, while casual and chino-style pants give hospitality, retail and service teams a neat, professional look. Branded pants complete a coordinated uniform alongside your polos, shirts and jackets.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Pant styles", p: [
        "Work pants are made from durable canvas, twill or ripstop fabrics with reinforced knees, tool and cargo pockets and hammer loops. Uniform and chino-style pants offer a cleaner look for customer-facing roles. Some styles add stretch for comfort and movement. Check each product page for fabric, pockets, fit and size options, including waist and inseam where provided.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, a durable logo on the hip, thigh or back pocket",
        "DTF printing: full-colour logos with no minimum on suitable fabrics",
      ], p: [
        "Logos on pants are usually small and placed on the upper thigh, near the front pocket or on the back pocket area. Many businesses leave pants plain and brand the tops, while others add a small logo for a fully coordinated uniform.",
      ] },
      { h: "Who orders uniform pants?", p: [
        "Contractors, electricians, plumbers, landscapers and warehouse teams order durable work pants for their crews. Restaurants, hotels and retail stores outfit staff in consistent uniform pants. Cleaning and maintenance companies choose comfortable, hard-wearing pants for long shifts. Schools and security teams use them as part of a complete uniform.",
      ] },
      { h: "Sizing for a team", p: [
        "Pants sizing is more specific than tops, so collect waist and inseam sizes from each team member where possible. Check each size chart, as fits vary between brands and styles. Order a few spares in common sizes for new hires and replacements, and keep a record of each person's size for future reorders.",
        "For a coordinated uniform, choose pants in a neutral colour such as black, navy, khaki or charcoal that works with your branded tops.",
      ] },
      { h: "Care tips", p: [
        "Wash work pants in cold or warm water according to the care label and tumble dry on low to prevent shrinking. Treat stains promptly. Embroidery holds up well to regular washing and wear.",
      ] },
      ORDER("pants"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where should a logo go on pants?", a: "Usually on the upper thigh, near the front pocket or on the back pocket area. Keep logos small." },
      { q: "Which colours are best for uniform pants?", a: "Neutral colours such as black, navy, khaki and charcoal match most branded tops and hide wear." },
      { q: "How do I get the right sizes for my team?", a: "Collect waist and inseam sizes from each person and check each product's size chart." },
    ],
  },

  shorts: {
    sections: [
      { h: "Custom shorts", p: [
        "Custom shorts keep teams cool and coordinated in warm weather. They are a staple for sports teams and leagues, summer camps, gyms and fitness studios, running clubs, beach and outdoor events, and casual summer uniforms. Paired with matching tees or tanks, branded shorts create a complete summer kit.",
        "Choose a style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Short styles", p: [
        "Athletic shorts in lightweight performance fabrics wick moisture and dry quickly, which makes them ideal for sports and training. Fleece and French terry shorts are soft and casual, popular for merchandise and lounging. Some styles include pockets, drawcords and liners. Check each product page for fabric, inseam length and size range, including youth sizes where available.",
      ] },
      { h: "Decoration options", list: [
        "DTF printing: full-colour logos with no minimum, great on performance fabrics",
        "Screen printing: 25+ pieces with 1 to 4 colours for team orders",
        "Embroidery: 10+ pieces for small logos on fleece and heavier fabrics",
      ], p: [
        "The left leg, near the hem or the hip, is the classic logo placement. Teams often add numbers or a second logo on the back or the opposite leg.",
      ] },
      { h: "Who orders custom shorts?", p: [
        "Basketball, soccer, volleyball and baseball teams order matching shorts for practices and games. Summer camps outfit staff and campers. Gyms and studios sell them as merchandise. Running clubs include them in race kits. Schools order them for physical education and sports programs. Businesses with outdoor summer work, such as landscaping and pool services, may use them as part of a summer uniform where appropriate.",
      ] },
      { h: "Team kits", p: [
        "For teams, pair shorts with performance tees, jerseys or tanks in matching colours, and add hoodies or windbreakers for cooler days. Ordering the whole kit together makes sizing easier and ensures colours match. Collect sizes from players in advance and order a few extras for new members.",
        "Bright, contrasting team colours make players easy to identify and look great in team photos.",
      ] },
      { h: "Care tips", p: [
        "Wash shorts inside out in cold water and hang or tumble dry on low. Avoid fabric softener on performance shorts to maintain moisture-wicking.",
      ] },
      ORDER("shorts"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Where should logos go on shorts?", a: "On the left leg near the hem or the hip is the classic placement." },
      { q: "Do you have youth shorts?", a: "Many styles come in youth sizes. Check each product's size options." },
      { q: "Which shorts are best for sports teams?", a: "Lightweight performance shorts that wick moisture and dry quickly are best for sport and training." },
    ],
  },

  coveralls: {
    sections: [
      { h: "Custom coveralls", p: [
        "Coveralls protect clothing and the body from dirt, grease, paint and wear in demanding work environments. A full-body garment with long sleeves and legs, they are standard gear in automotive shops, manufacturing, oil and gas, agriculture, painting, cleaning and maintenance. Branded coveralls keep your crew protected and identifiable while presenting a professional image to customers.",
        "Choose a coverall style and colour in our design studio, upload your logo and position it, then preview it to scale. Select sizes and quantities and the price updates instantly. Decorated in Mississauga, Ontario and shipped across Canada.",
      ] },
      { h: "Coverall features", p: [
        "Coveralls come in durable cotton, polyester-cotton blends and heavier canvas or duck fabrics, with insulated versions for cold weather. Common features include front zip or snap closures, multiple tool and utility pockets, reinforced knees and elbows, adjustable cuffs and action backs for movement. Some styles have specialised properties for particular industries. Check each product page for fabric, features and size range.",
      ] },
      { h: "Decoration options", list: [
        "Embroidery: 10+ pieces, the most durable choice for work garments",
        "DTF printing: full-colour logos with no minimum on suitable fabrics",
      ], p: [
        "Coveralls offer branding space similar to a jacket: a logo on the left chest and a large company name or logo across the back. Many businesses also add the employee's name on the right chest for easy identification.",
      ] },
      { h: "Who orders custom coveralls?", p: [
        "Auto repair shops and dealerships outfit technicians in branded coveralls. Manufacturing plants, warehouses and industrial facilities use them for production staff. Painting, drywall and renovation contractors protect their clothing on site. Farms and agricultural businesses use insulated coveralls in winter. HVAC and plumbing companies use them for dirty jobs. Branded coveralls build a professional image when crews visit customer sites.",
      ] },
      { h: "Choosing the right coverall", p: [
        "Consider the work environment. General-purpose coveralls suit most shop and site work. Insulated coveralls are essential for outdoor winter work. Some industries require specific protective properties, such as flame resistance; check your workplace safety requirements and the product details carefully before ordering. For crews near traffic, pair coveralls with high-visibility vests from our Hi-Vis & Safety category.",
        "Coveralls are worn over clothing, so check the size chart for chest and inseam and consider ordering a size up for workers who wear thick layers.",
      ] },
      { h: "Care tips", p: [
        "Follow the care label, especially for coveralls with specialised properties. Pre-treat heavy grease and stains, wash in warm water and tumble dry on low. Embroidery holds up well to industrial washing.",
      ] },
      ORDER("coveralls"),
    ],
    faqs: [DECO_FAQ, PREVIEW_FAQ,
      { q: "Can coveralls have employee names?", a: "Many businesses add the company logo on the left chest and an employee name on the right chest. Contact us about personalised names." },
      { q: "Do you have insulated coveralls?", a: "Insulated styles are available where listed. Check each product page for insulation and features." },
      { q: "Are flame-resistant coveralls available?", a: "Check each product's details for its protective properties, and confirm your workplace safety requirements before ordering." },
    ],
  },
};

export default OUTER_BOTTOMS;
