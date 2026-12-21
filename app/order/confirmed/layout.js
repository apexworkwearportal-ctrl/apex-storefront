// Order confirmation (thank-you) page. Never in search results: it only makes sense after a payment.
export const metadata = {
  title: "Order Confirmation | Apex Workwear",
  robots: { index: false, follow: false },
};

export default function OrderConfirmedLayout({ children }) {
  return children;
}
