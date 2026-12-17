// The store's own address: where parcels ship from and where pickup orders are collected.
// One place for it, so shipping quotes, checkout and emails never disagree.
// Safe for the browser: no server imports (the email falls back to the public store address).

export const STORE_ADDRESS = {
  name: "Apex Workwear",
  address1: "1515 Britannia Rd E",
  address2: "Unit 14-15",
  city: "Mississauga",
  province: "ON",
  country: "CA",
  postalCode: "L4W 4K1",
  phone: "+16475701249",
  email: "apexworkwearportal@gmail.com",
};

/** One line, e.g. "1515 Britannia Rd E, Unit 14-15, Mississauga, ON L4W 4K1". */
export const STORE_ADDRESS_LINE = `${STORE_ADDRESS.address1}, ${STORE_ADDRESS.address2}, ${STORE_ADDRESS.city}, ${STORE_ADDRESS.province} ${STORE_ADDRESS.postalCode}`;

/** The store's contact email for carriers: the admin notification address when set (server only). */
export function storeContactEmail() {
  const fromEnv = typeof process !== "undefined" ? String(process.env.ADMIN_NOTIFICATION_EMAIL || "").trim() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEnv) ? fromEnv : STORE_ADDRESS.email;
}
