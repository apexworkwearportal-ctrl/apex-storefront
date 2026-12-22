// tax strings (en). Tax codes and province names in French come from lib/tax.js (taxCodeName,
// provinceDisplayName, taxLineDisplayName(line, breakdown, lang)); these are the words around them,
// for customer-facing places (cart, account, customer emails, Stripe custom text).
const messages = {
  salesTax: "Sales Tax",
  taxProvince: "Tax province: {province}",
  storePickupNote: "{province} (store pickup)",
  registration: {
    gstHst: "GST/HST No.",
    qst: "QST No.",
    bcPst: "BC PST No.",
    skPst: "SK PST No.",
  },
  stripeCustomText: "Apex Workwear GST/HST No. {number}",
};

export default messages;
