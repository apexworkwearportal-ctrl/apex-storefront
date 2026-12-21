/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["firebase-admin", "jose", "jwks-rsa"],
  // Separate build folder for a production check while `next dev` uses .next (local only;
  // unset everywhere else, so Vercel builds exactly as before).
  ...(process.env.APEX_DIST_DIR ? { distDir: process.env.APEX_DIST_DIR } : {}),
  // The thank-you page moved to /order/confirmed (2026-12-20). Old Stripe links and bookmarks
  // still work: the whole query string (orderId, session_id, ad tags) goes along. Not permanent,
  // and the old address never loads a page, so the old Google Ads "page view of /checkout/success"
  // conversion can never fire again (conversions now come from /api/checkout/confirm, once).
  async redirects() {
    return [
      { source: "/checkout/success", destination: "/order/confirmed", permanent: false },
    ];
  },
  experimental: {
    // The browser keeps a page it has opened or prefetched for 30 seconds, so going back, or opening
    // it again, is instant. After that it asks the server again (every page is built live, nothing
    // is cached on the server or the CDN). 30 is the shortest Next.js allows for prefetched pages.
    staleTimes: { dynamic: 30, static: 30 },
  },
};

export default nextConfig;
