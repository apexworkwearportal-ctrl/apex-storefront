// Metadata for the apparel shop (the page itself is a client component).
export const metadata = {
  title: "Custom Apparel & Embroidery — T-Shirts, Hoodies, Polos & Hats | Apex Workwear",
  description: "Custom printed and embroidered t-shirts, hoodies, polos, jackets, hats and bags with your logo. Live design preview, low minimums and bulk pricing across Canada.",
  alternates: { canonical: "/apparel" },
  openGraph: {
    title: "Custom Apparel & Embroidery | Apex Workwear",
    description: "Custom printed and embroidered apparel with your logo. Live design preview and bulk pricing.",
    url: "/apparel",
    siteName: "Apex Workwear",
    locale: "en_CA",
    type: "website",
  },
};

export default function ApparelLayout({ children }) {
  return children;
}
