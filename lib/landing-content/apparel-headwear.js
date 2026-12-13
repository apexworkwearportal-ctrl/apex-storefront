// Guide text + FAQs: apparel Headwear, keyed by taxonomy id.
const EMB_FAQ = { q: "How are hats decorated?", a: "Hats are embroidered. Embroidery starts at 10 pieces and gives a raised, stitched logo that lasts as long as the hat. The front panel is the most common placement, with optional side or back logos on many styles." };
const PREVIEW_FAQ = { q: "Can I see my logo on the hat before I order?", a: "Yes. Upload your logo in our design studio, place and resize it on the front of the hat and preview it on your chosen colour before adding it to the cart." };
const HAT_DECO = { h: "Embroidery on headwear", p: [
  "Embroidery is the standard decoration for hats because it suits curved panels, holds its shape and survives sun, sweat and years of wear. The front centre is the classic spot, usually around 2 to 2.5 inches tall, with room for a small logo or website on the side or the back strap area. Simple, bold logos with clean shapes stitch best at hat size, so very fine text or small details may be simplified. Our team checks every logo before production and will contact you if anything needs adjusting.",
] };
const ORDER = (name) => ({ h: `Order custom ${name}`, p: [
  `Pick a style above, choose a colour and open the design studio to add your logo. The price per piece updates instantly as you change quantities, and any setup fees are shown before checkout. We embroider in Mississauga, Ontario and ship across Canada. Need help choosing a fit or a colour? Call or email our team and we will recommend options for your group.`,
] });

const HEADWEAR = {
  headwear: {
    sections: [
      { h: "Custom hats, caps and toques", p: [
        "Headwear is one of the most effective places to put a logo. A hat sits at eye level, it is worn outdoors where people see it, and it is worn again and again for years. Custom caps and toques are also one of the easiest items to order for a group, because most styles are adjustable or come in a small number of sizes. That makes headwear a favourite for teams, staff uniforms, events, giveaways and merchandise.",
        "Our Headwear department covers baseball caps in every profile, trucker and snapback styles, fitted caps, five-panel and six-panel caps, knit beanies and toques, bucket hats and visors. Every style can be embroidered with your logo, and you can preview it to scale before you order.",
      ] },
      { h: "What you'll find here", list: [
        "Hats: structured and unstructured caps, fitted and adjustable, five-panel and six-panel",
        "Beanies: knit toques with or without cuffs and pom-poms for cold weather",
        "Bucket hats: all-round brims for sun protection and casual style",
        "Visors: open-top shade for golf, tennis and hot days",
      ], p: [] },
      { h: "Choosing a style for your group", p: [
        "Start with how the hat will be worn. Structured six-panel caps look sharp for corporate teams and retail staff, because the front panel stands up and shows the logo clearly. Unstructured caps and dad hats have a relaxed, lived-in look that suits casual brands and merchandise. Trucker caps with mesh backs are cool in summer and popular with outdoor crews. Beanies are essential for Canadian winters, and bucket hats and visors are ideal for summer events, golf days and camps.",
        "Adjustable closures, such as snapbacks, hook-and-loop straps and buckles, fit most adults and make ordering simple. Fitted caps look premium but need individual sizes, so they suit smaller teams where you can collect each person's size.",
      ] },
      HAT_DECO,
      { h: "Hats for events, staff and merchandise", p: [
        "Branded caps and toques are among the most popular giveaways at trade shows, tournaments and community events, because almost everyone will wear one. For staff, a matching cap completes a uniform and keeps the sun off during outdoor work. Brands, breweries, clubs and creators sell caps and beanies as merchandise because they have a strong margin and are easy to ship. Seasonal planning helps: order caps and visors in spring, and toques by early fall before the cold arrives.",
      ] },
      ORDER("headwear"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Do hats come in sizes?", a: "Most caps are one size with an adjustable closure. Fitted caps come in sizes, and many beanies are one size fits most. Youth sizes are available on some styles." },
      { q: "What is the minimum order for embroidered hats?", a: "Embroidery starts at 10 pieces, and the price per piece drops as your quantity grows." },
      { q: "Which hat style is best for a company logo?", a: "A structured six-panel cap shows a front logo most clearly. Unstructured caps suit a softer, casual look." },
    ],
  },

  hats: {
    sections: [
      { h: "Custom baseball caps and hats", p: [
        "The baseball cap is the most worn piece of branded headwear in the world. It is practical, it suits almost every age and style, and it puts your logo front and centre at eye level. Custom caps are used as staff uniforms, team gear, event giveaways and retail merchandise, and they are one of the simplest items to order for a group because most styles adjust to fit.",
        "This section brings together every cap style we carry: structured and unstructured crowns, fitted and adjustable closures, five-panel and six-panel builds, trucker mesh backs, snapbacks and dad hats. Each one can be embroidered with your logo and previewed before you order.",
      ] },
      { h: "Understanding cap construction", p: [
        "Caps are described by their crown, panels, brim and closure. A structured crown has a stiff backing behind the front panels so it stands up and holds its shape, while an unstructured crown is soft and sits closer to the head. Six-panel caps have a seam down the centre front, and five-panel caps have one wide front panel that gives a seamless area for a logo. Profiles range from low, which sits close to the head, to mid and high, which give a taller front. Brims can be curved or flat.",
        "Closures matter for ordering. Snapbacks, hook-and-loop straps, buckles and stretch bands fit a wide range of heads, while fitted caps come in individual sizes for a tailored look.",
      ] },
      { h: "Matching the cap to the job", p: [
        "Corporate teams and retail staff usually choose structured mid-profile caps in navy, black or charcoal with a clean front logo. Outdoor crews and landscapers like trucker caps with mesh backs for airflow. Breweries, coffee shops and lifestyle brands favour unstructured dad hats with tonal embroidery. Sports teams and clubs often choose fitted or flat-brim snapbacks in team colours. For events and giveaways, an adjustable cap in a popular colour is the safest choice because it fits nearly everyone.",
      ] },
      HAT_DECO,
      ORDER("caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "What is the difference between five-panel and six-panel caps?", a: "Six-panel caps have a centre front seam and a classic shape. Five-panel caps have one wide front panel with no seam, which gives a smooth area for a logo." },
      { q: "Structured or unstructured?", a: "Structured caps stand up and show a logo clearly. Unstructured caps are softer and more relaxed." },
      { q: "Can I add a logo on the side or back?", a: "Many styles allow side or back embroidery in addition to the front logo. The design studio shows the available locations for each cap." },
    ],
  },

  "structured-hats": {
    sections: [
      { h: "Custom structured caps", p: [
        "Structured caps have a firm buckram or foam backing behind the front panels, so the crown stands up and holds a clean, upright shape. That structure gives your logo a flat, stable surface where it is easy to read from a distance, which is why structured caps are the go-to choice for company uniforms, sports teams and promotional programs. They keep their shape through daily wear and look sharp in photos.",
        "Our structured caps come in a range of profiles, from mid to high crowns, with curved or flat brims and snapback, hook-and-loop or fitted closures. Choose a colour, upload your logo and preview the embroidery before ordering.",
      ] },
      { h: "Why choose a structured cap", p: [
        "If your logo is the priority, a structured cap is the best canvas. The stiff front prevents the panels from creasing, so a centred embroidered logo stays crisp and upright. Structured caps also look more formal and polished than soft caps, which suits customer-facing teams, corporate events and branded merchandise where presentation matters. Many structured caps feature a contrast underbrim or sandwich brim that adds a touch of colour and personality to the design.",
        "Because they hold their shape, structured caps also stack, store and ship well, and they look consistent across a whole team when everyone wears the same style.",
      ] },
      { h: "Profiles and fit", p: [
        "Mid-profile structured caps suit most people and are the most popular choice for teams and uniforms. High-profile caps have a taller front that gives extra space for larger logos and suits a bold, sporty look. Flat-brim structured caps are popular with streetwear brands and younger audiences, while pre-curved brims feel classic. Adjustable closures cover most adult head sizes; fitted structured caps offer a tailored look but require individual sizes.",
        "If you are unsure, order a small sample in two profiles and let your team try them before placing the full order.",
      ] },
      HAT_DECO,
      { h: "Popular uses", p: [
        "Structured caps are a staple for trade and construction companies, golf and sports clubs, car dealerships, retail chains and event staff. They are also one of the best-selling merchandise items for bands, podcasts and creators. Pair a structured cap with a matching polo or tee for a complete uniform, or bundle it with a toque for a year-round headwear set.",
      ] },
      ORDER("structured caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "What makes a cap structured?", a: "A stiff backing behind the front panels keeps the crown upright and holds its shape." },
      { q: "Are structured caps good for logos?", a: "Yes. The firm front gives embroidery a flat, stable surface, so logos stay crisp and easy to read." },
      { q: "Which profile should I choose?", a: "Mid-profile suits most people. High-profile gives more room for larger logos and a bolder look." },
    ],
  },

  "unstructured-hats": {
    sections: [
      { h: "Custom unstructured caps and dad hats", p: [
        "Unstructured caps have no stiff backing behind the front panels, so the crown is soft and sits low and relaxed on the head. Often called dad hats, they have a comfortable, broken-in look that suits casual brands, coffee shops, breweries, outdoor companies and lifestyle merchandise. They are lightweight, easy to pack and comfortable enough to wear all day.",
        "Most unstructured caps are made from washed cotton twill or chino fabric with a pre-curved brim and an adjustable strap with a metal buckle or slide. Choose a colour, add your logo and preview the embroidery before you order.",
      ] },
      { h: "Why choose an unstructured cap", p: [
        "Unstructured caps feel familiar and approachable. They fit a wide range of head shapes, they fold into a bag without damage and they look better the more they are worn. For merchandise, dad hats appeal to a broad audience and pair well with tees and hoodies. For staff, they are a relaxed alternative to a structured cap that still keeps the sun off and shows your brand.",
        "Garment-washed and pigment-dyed styles have a faded, vintage feel that suits heritage brands and outdoor businesses. Classic colours such as khaki, stone, navy, olive and black are always popular, and tonal embroidery, where the thread is close to the cap colour, gives a subtle, modern look.",
      ] },
      { h: "Designing for a soft crown", p: [
        "Because the front panels are soft, logos on unstructured caps look best a little smaller and simpler than on structured caps. Compact logos, short wordmarks and simple icons stitch cleanly and follow the natural curve of the crown. Very wide or detailed logos can pucker slightly on a soft panel, so our team reviews every design and will suggest adjustments if needed. A small side or back logo is a nice finishing touch.",
      ] },
      HAT_DECO,
      { h: "Popular uses", p: [
        "Unstructured caps are a favourite for brewery and cafe staff, outdoor guides, golf and camping gift packs, wedding and event favours, and creator merchandise. They also make thoughtful client gifts when paired with a mug or tote bag in matching colours. Because they are so easy to wear, they tend to become everyday hats, which keeps your logo visible for years.",
      ] },
      ORDER("unstructured caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "What is a dad hat?", a: "A dad hat is an unstructured, low-profile cap with a pre-curved brim and an adjustable strap, usually in washed cotton." },
      { q: "Do logos look good on unstructured caps?", a: "Yes, especially compact logos and short wordmarks. Very wide designs may be scaled down to suit the soft crown." },
      { q: "Do unstructured caps fit everyone?", a: "Most have an adjustable strap and fit the majority of adult head sizes." },
    ],
  },

  "fitted-hats": {
    sections: [
      { h: "Custom fitted caps", p: [
        "Fitted caps have a closed back with no strap or snap, and they come in specific sizes. Some use a stretch band that covers a size range, such as small/medium and large/extra-large, while others are sized precisely. The result is a clean, premium look from every angle, with no adjuster visible at the back. Fitted caps are popular with sports teams, athletic brands and companies that want a polished, retail-quality product.",
        "Choose a style and colour, add your logo and preview the embroidery. Because fitted caps come in sizes, you will select a quantity for each size when you order.",
      ] },
      { h: "Stretch-fit and sized options", p: [
        "Stretch-fit caps use an elastic band inside the crown and flexible fabric, so each size covers a range of head sizes. They are comfortable, keep their shape and are easier to order for a group than precisely sized caps. Flex-style caps with two size ranges are a common choice for teams and uniforms. Precisely sized fitted caps offer the most tailored fit but require each wearer's exact size.",
        "When ordering for a group, collect head sizes in advance where possible. If you cannot, a stretch-fit style weighted towards the most common size range usually covers most adults.",
      ] },
      { h: "Why choose fitted caps", p: [
        "Without an adjuster, the back of a fitted cap becomes an extra branding space for a small logo, a number or a website. The closed back also gives a sleek, finished look that feels premium and is well suited to merchandise sold at a higher price point. Sports teams like fitted caps because they stay put during activity, and athletic and performance brands use them to match their product range.",
        "Performance fitted caps made from moisture-wicking polyester are ideal for running, golf and outdoor work in warm weather.",
      ] },
      HAT_DECO,
      ORDER("fitted caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "How do I choose fitted cap sizes?", a: "Check the size chart on the product page. Stretch-fit styles cover a range per size, so most groups need only two sizes." },
      { q: "Can I add a logo on the back of a fitted cap?", a: "Yes. With no strap, the back is a clean area for a small logo, number or website on many styles." },
      { q: "Are fitted caps good for teams?", a: "Yes. They stay in place during activity and give a clean, uniform look." },
    ],
  },

  "adjustable-hats": {
    sections: [
      { h: "Custom adjustable caps", p: [
        "Adjustable caps are the easiest headwear to order for a group. A snapback, hook-and-loop strap, buckle or slide lets each wearer set the fit, so one size covers most adults. That makes adjustable caps the first choice for giveaways, events, large teams and online merchandise, where collecting individual sizes is impractical.",
        "This section includes snapbacks, trucker caps with mesh backs, strapback dad hats and adjustable structured caps in many colours and profiles. Choose a style, add your logo and preview the embroidery before you order.",
      ] },
      { h: "Types of closures", p: [
        "Snapbacks use a plastic snap strap and are popular with flat-brim and streetwear styles. Hook-and-loop straps are quick to adjust and common on sports and promotional caps. Strapbacks with a metal buckle or slide feel premium and suit unstructured dad hats. Each closure covers a wide range of adult head sizes, and youth adjustable caps are available in some styles for school and camp programs.",
        "The closure also affects the look from behind. A metal slide or buckle adds a finished detail, while a snapback has a sporty, casual feel.",
      ] },
      { h: "Trucker caps and mesh backs", p: [
        "Trucker caps combine a foam or structured front with breathable mesh panels at the back. They are cool in summer, comfortable for long days outside and have a relaxed, recognisable style. The solid front panel provides a large, smooth area for an embroidered logo. Two-tone truckers with a contrasting front and mesh are a classic look for outdoor businesses, farms, landscapers, fishing charters and breweries.",
      ] },
      HAT_DECO,
      { h: "Best for events and giveaways", p: [
        "When you do not know the head sizes of your recipients, an adjustable cap removes the guesswork. Trade show visitors, tournament players, volunteers, customers and new hires can all wear the same cap comfortably. For merchandise stores, adjustable caps reduce returns and inventory complexity because there is only one size to stock.",
      ] },
      ORDER("adjustable caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Do adjustable caps fit everyone?", a: "Most adjustable caps fit the majority of adult head sizes. Youth styles are available for smaller heads." },
      { q: "What is the difference between a snapback and a strapback?", a: "A snapback closes with a plastic snap strap. A strapback uses a fabric strap with a metal buckle or slide." },
      { q: "Are trucker caps good for summer?", a: "Yes. The mesh back panels let air through, keeping the wearer cool." },
    ],
  },

  "five-panel-hats": {
    sections: [
      { h: "Custom five-panel caps", p: [
        "A five-panel cap has one wide front panel instead of two, so there is no seam running down the middle of the front. That gives a smooth, uninterrupted surface for a logo or wordmark, which is why five-panel caps are popular with skate, surf, outdoor and streetwear brands. Many five-panel styles have a low or mid profile, a flat or slightly curved brim and a strapback or snapback closure.",
        "Choose a style and colour, add your design and preview the embroidery on the wide front panel before you order.",
      ] },
      { h: "Why the front panel matters", p: [
        "On a six-panel cap, the centre seam runs through the middle of the logo area, so designs need to be stitched across it. A five-panel front has no seam, so wide wordmarks, horizontal logos and patches sit cleanly in the centre. If your brand uses a long name or a horizontal logo, a five-panel cap is often the best way to display it. The wide front also suits woven or leather patches for a distinctive look.",
      ] },
      { h: "Styles and fabrics", p: [
        "Five-panel caps come in a variety of fabrics, including cotton twill, nylon, corduroy, canvas and performance materials. Nylon and quick-dry styles, sometimes called camp caps, are popular for running, hiking, paddling and outdoor work, because they are light and dry quickly. Cotton and corduroy styles have a casual, retro character that suits lifestyle brands, coffee shops and creators.",
        "Colours range from classic black, navy and khaki to bold seasonal shades, and contrast brims add extra personality.",
      ] },
      HAT_DECO,
      { h: "Popular uses", p: [
        "Five-panel caps are a favourite for outdoor gear shops, running clubs, skate and surf shops, music festivals and creator merchandise. Their modern look appeals to younger audiences and helps a merchandise range stand out from standard caps.",
      ] },
      ORDER("five-panel caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "What is a five-panel cap?", a: "A cap with one wide front panel and no centre seam, giving a smooth area for a logo." },
      { q: "Are five-panel caps good for wide logos?", a: "Yes. With no seam in the middle, horizontal logos and wordmarks sit cleanly across the front." },
      { q: "Are there lightweight five-panel styles?", a: "Yes. Nylon and quick-dry camp caps are light and popular for running and outdoor activities." },
    ],
  },

  "six-panel-hats": {
    sections: [
      { h: "Custom six-panel caps", p: [
        "The six-panel cap is the classic baseball cap shape. Six triangular panels meet at a button on top, with two panels forming the front. This construction gives a rounded, balanced crown that fits a wide range of head shapes and looks familiar to everyone. Six-panel caps are the most common choice for company uniforms, sports teams, promotional programs and merchandise.",
        "They come structured or unstructured, in low, mid and high profiles, with curved or flat brims and every type of closure. Choose a style, add your logo and preview it to scale.",
      ] },
      { h: "Designing across the centre seam", p: [
        "Because the front is made from two panels, there is a seam down the centre. Experienced embroiderers stitch across it every day, and logos look clean and centred when the cap is properly prepared. Structured six-panel caps have a firm backing behind the front, which keeps the seam flat and the logo crisp. Unstructured six-panel caps look best with compact logos that follow the soft crown.",
        "For very wide or horizontal logos, consider a five-panel cap with a seamless front instead.",
      ] },
      { h: "Choosing profile and closure", p: [
        "Mid-profile structured six-panel caps are the most popular choice for teams and uniforms because they suit most people. Low-profile unstructured styles have a relaxed dad-hat look. High-profile caps give extra room for bold logos. Adjustable closures make group ordering simple, while fitted styles give a premium finish for teams that can collect sizes.",
        "Classic colours such as black, navy, charcoal, white and khaki work with most uniforms, and two-tone options with a contrasting brim or mesh back add character.",
      ] },
      HAT_DECO,
      { h: "Popular uses", p: [
        "Six-panel caps are used by trades and construction companies, sports clubs and leagues, golf courses, car dealerships, retail chains, schools, charities and event organisers. They are an affordable, practical item that people wear for years.",
      ] },
      ORDER("six-panel caps"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Can logos be embroidered across the centre seam?", a: "Yes. This is standard on six-panel caps, and structured fronts keep the seam flat for a clean logo." },
      { q: "What profile is most popular?", a: "Mid-profile structured six-panel caps are the most popular for teams, uniforms and promotions." },
      { q: "Are six-panel caps available in youth sizes?", a: "Some styles come in youth sizes. Check each product page for available sizes." },
    ],
  },

  beanies: {
    sections: [
      { h: "Custom beanies and toques", p: [
        "In Canada, a warm toque is essential for half the year. Custom beanies keep your team, customers and fans warm while putting your logo right at eye level all winter long. They are affordable, one size fits most and loved by almost everyone, which makes them one of the best-value items for staff gifts, outdoor crews, schools, ski clubs, events and merchandise.",
        "Our beanies include cuffed and uncuffed knit toques, pom-pom beanies, slouchy styles, fleece-lined and reflective options in a wide range of colours. Choose a style, add your logo and preview the embroidery before you order.",
      ] },
      { h: "Cuffed, uncuffed and pom-pom styles", p: [
        "Cuffed beanies have a folded band at the bottom that adds warmth over the ears and gives a neat, flat area for an embroidered logo. Uncuffed beanies are a single layer that sits close to the head for a modern, streamlined look. Pom-pom beanies add a playful touch and are popular for school spirit wear, winter festivals and family gifts. Slouchy beanies have extra length at the top for a relaxed style.",
        "For the coldest days, fleece-lined beanies add an extra layer of warmth and comfort. Reflective and high-visibility beanies help keep outdoor workers visible in low light.",
      ] },
      { h: "Decorating beanies", p: [
        "Beanies are embroidered, usually on the front of the cuff or on the front of the knit for uncuffed styles. Because knit fabric stretches, logos on beanies look best when they are bold and simple, around 2 inches tall. Our embroiderers use backing that keeps the knit stable and the logo crisp. Woven and leather-look patches are another popular option for a premium, outdoor look.",
        "Tonal designs, with thread close to the beanie colour, look subtle and modern, while contrasting thread makes a logo stand out from a distance.",
      ] },
      { h: "When to order", p: [
        "Toque demand peaks in the fall, and popular colours can sell out by early winter. Order beanies in late summer or early fall to secure stock and give yourself time to hand them out before the first cold snap. Beanies also make excellent holiday gifts for staff and clients, especially when bundled with a hoodie, scarf or mug.",
      ] },
      ORDER("beanies and toques"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Do beanies come in sizes?", a: "Most beanies are one size fits most adults. Some styles come in youth sizes." },
      { q: "Where does the logo go on a beanie?", a: "On the front of the cuff for cuffed styles, or on the front of the knit for uncuffed styles." },
      { q: "When should I order toques for winter?", a: "Late summer or early fall, before popular colours sell out." },
    ],
  },

  "bucket-hats": {
    sections: [
      { h: "Custom bucket hats", p: [
        "Bucket hats have a soft crown and a downward-sloping brim that goes all the way around, protecting the face, ears and neck from the sun. Once a fishing and outdoor staple, they are now a popular fashion item with festival-goers, streetwear fans and younger audiences. Custom bucket hats work well for summer camps, music festivals, golf events, beach and water activities, outdoor guides and lifestyle merchandise.",
        "Choose from cotton twill, canvas, nylon and quick-dry performance fabrics in a range of colours. Add your logo, preview it on the front and order with confidence.",
      ] },
      { h: "Sun protection all around", p: [
        "Unlike a cap, a bucket hat shades the whole head, which makes it a practical choice for long days outdoors. Camp counsellors, gardeners, landscapers, lifeguards, tour guides and event staff appreciate the extra coverage. Some performance bucket hats include moisture-wicking sweatbands, chin cords and vents for comfort in hot weather. Light colours reflect sunlight and stay cooler, while darker colours hide wear.",
      ] },
      { h: "Decorating bucket hats", p: [
        "Bucket hats are embroidered on the front of the crown, usually with a small to medium logo that suits the soft fabric and curved shape. Compact logos and short wordmarks look best. Some styles also allow a small logo on the side or back of the crown. Because the crown is unstructured, our team uses stabilising backing to keep the embroidery neat and flat.",
        "Tonal embroidery gives a subtle fashion look, while contrasting thread makes the logo pop on bold colours.",
      ] },
      { h: "Sizing", p: [
        "Bucket hats often come in sizes such as small/medium and large/extra-large, and some styles are one size with an adjustable cord. Check the size chart on each product page. For events and camps, order a mix weighted towards the larger size, and include youth sizes where available for children's programs.",
        "Bucket hats also fold flat, so they pack easily into bags, gift boxes and event kits.",
      ] },
      ORDER("bucket hats"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Do bucket hats come in sizes?", a: "Many come in two sizes, and some are one size with an adjustable cord. Check the size chart on each product." },
      { q: "Are bucket hats good for sun protection?", a: "Yes. The all-round brim shades the face, ears and neck." },
      { q: "What logo size works on a bucket hat?", a: "Compact logos and short wordmarks look best on the soft, curved crown." },
    ],
  },

  visors: {
    sections: [
      { h: "Custom visors", p: [
        "Visors give shade where it matters, over the eyes, while leaving the top of the head open for airflow. They are a favourite for golf, tennis, pickleball, running, beach volleyball and outdoor events in hot weather, and they are easy to wear with a ponytail. Custom visors are popular for tournaments, charity golf days, summer camps, resort staff and sports clubs.",
        "Our visors come in cotton twill and performance fabrics with adjustable hook-and-loop or buckle closures. Choose a colour, add your logo and preview the embroidery on the front panel.",
      ] },
      { h: "Why choose a visor", p: [
        "On hot days, a full cap can trap heat. A visor keeps the sun out of the eyes while letting heat escape from the top of the head, which makes it more comfortable for active sports and long days outdoors. Visors also suit people who wear their hair up, and they are light and easy to pack for travel and tournaments.",
        "Performance visors with moisture-wicking sweatbands keep sweat out of the eyes during play, and quick-dry fabrics are ideal for water sports and humid conditions.",
      ] },
      { h: "Decorating visors", p: [
        "Visors are embroidered on the front panel, which is shorter than a cap crown. Compact, horizontal logos and short wordmarks fit best, usually around 1.5 to 2 inches tall. Our team will check your logo and suggest adjustments if the design is very tall or detailed. A contrasting thread colour helps the logo stand out on the narrow panel.",
      ] },
      { h: "Visors for golf and tournaments", p: [
        "Golf courses, tournament organisers and charity events often include visors in player gift bags alongside caps, towels and balls. Offering both a cap and a visor lets players choose the style they prefer. Visors also sell well in pro shops and resort gift stores during the summer season.",
        "For staff who work outdoors at pools, marinas, patios and summer events, a matching visor completes the uniform and keeps the sun off throughout long shifts.",
      ] },
      ORDER("visors"),
    ],
    faqs: [EMB_FAQ, PREVIEW_FAQ,
      { q: "Do visors fit everyone?", a: "Most visors have an adjustable closure and fit the majority of adults." },
      { q: "What logo size works on a visor?", a: "Compact, horizontal logos around 1.5 to 2 inches tall fit the front panel best." },
      { q: "Are visors good for golf events?", a: "Yes. They are popular in player gift bags and pro shops, often offered alongside caps." },
    ],
  },
};

export default HEADWEAR;
