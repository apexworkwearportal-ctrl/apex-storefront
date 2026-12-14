// Guide text + FAQs: 3 Hour Printing (/print/3-hour-printing). See ./index.js for the shape.
// Facts come from the 3-Hour products themselves: ready in as little as 3 hours, orders after 2 PM
// are not ready the same day, pickup or shipping, printed and finished in Ontario.
const RUSH = {
  "3-hour-printing": {
    sections: [
      { h: "Same-day printing when you are out of time", p: [
        "Sometimes the deadline is today. A trade show moved up, a new hire starts in the morning, an event needs handouts this afternoon or you simply ran out of business cards before a big meeting. Our 3 Hour Printing range is built for exactly those moments: a short list of our most-needed products, printed and finished in as little as 3 hours.",
        "Every 3-hour product has live pricing, just like the rest of the shop. Choose your options, upload print-ready artwork and check out. Printing starts as soon as your order and files come in, and you can pick your order up or have it shipped.",
      ] },
      { h: "What you can get in 3 hours", p: [
        "We keep the rush range focused on the items people need most urgently, on stocks we have ready to print:",
      ], list: [
        "3-Hour Business Cards: 16pt gloss cardstock, standard 3.5 x 2 in, full colour or black and white, one or two-sided",
        "3-Hour Flyers: 8.5 x 11, 11 x 17, 5.5 x 8.5 and 4 x 6 in, from 50 to 2,500 pieces",
        "3-Hour 16pt Postcards: thick postcards for mailers, promotions and appointment reminders",
        "3-Hour 12pt Postcards and Rack Cards: lighter cards for handouts, menus and display racks",
        "3-Hour Booklets: short-run booklets for programs, price lists and guides",
      ] },
      { h: "How the timing works", p: [
        "The 3-hour clock starts once your order is placed and your artwork is ready to print. Orders placed after 2 PM are not ready the same day, so order early in the day if you need your print the same afternoon.",
        "If you are working to a hard deadline, such as an event start time, call us before you order. We will tell you honestly what can be ready and when, so there are no surprises.",
      ] },
      { h: "Get your files right the first time", p: [
        "The fastest orders are the ones that need no fixes. Upload a print-ready PDF at the finished size, with 1/8 inch bleed if your design runs to the edge and text kept 1/8 inch inside the trim line. Use high-resolution images (300 dpi at final size) and embed or outline your fonts. If anything in your file needs attention, we will contact you right away, but every back-and-forth uses time on the clock.",
        "Not sure your file is ready? Choose a simple layout, export to PDF and double-check the size before uploading. A clean file is the single best way to make a 3-hour turnaround.",
      ] },
      { h: "Pickup or shipping", p: [
        "3-hour orders can be picked up or shipped. Pickup is the fastest way to have your print in hand the same day. If you choose shipping, the 3-hour time is how long printing takes; delivery time is added on top, depending on the carrier and where you are.",
      ] },
      { h: "When you have more time", p: [
        "If your deadline is a few days away, our regular products offer far more choice: more paper stocks, finishes such as soft touch, foil and spot UV, more sizes and more quantities. Rush printing is for when speed matters most; standard turnaround is the best value when it does not.",
      ] },
      { h: "Order rush printing now", p: [
        "Pick a product below, choose your options and upload your artwork to start the clock. Questions about timing? Call or email our team in Mississauga, Ontario and we will help you hit your deadline.",
      ] },
    ],
    faqs: [
      { q: "How fast is 3 hour printing?", a: "3-hour products are printed and finished in as little as 3 hours from when your order is placed with print-ready artwork. Orders placed after 2 PM are not ready the same day." },
      { q: "What can I order with a 3 hour turnaround?", a: "Business cards, flyers, 16pt postcards, 12pt postcards and rack cards, and booklets. Each product lists its sizes, stocks and quantities." },
      { q: "Can I pick up my order?", a: "Yes. 3-hour orders can be picked up or shipped. Pickup is the fastest way to have your print the same day." },
      { q: "Does shipping count toward the 3 hours?", a: "No. The 3 hours is printing and finishing time. If you choose shipping, delivery time is added on top." },
      { q: "What if my file has a problem?", a: "We contact you right away. The 3-hour clock depends on print-ready artwork, so fixes can delay your order. Upload a PDF at the finished size with bleed to avoid delays." },
      { q: "Can other products be printed in 3 hours?", a: "The 3-hour turnaround applies to the products on this page. For anything else on a tight deadline, call or email us before ordering and we will tell you what is possible." },
    ],
  },
};

export default RUSH;
