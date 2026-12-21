import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import StyledJsxRegistry from "@/components/StyledJsxRegistry";
import GoogleTags from "@/components/GoogleTags";
import TrackingRoot from "@/components/TrackingRoot";
import { trackingBootScript } from "@/lib/tracking-boot";
import { adsConfig } from "@/lib/ad-conversion";
import { Inter } from "next/font/google";
import NavigationProgress from "@/components/NavigationProgress";
import IntentPrefetch from "@/components/IntentPrefetch";
import { Suspense } from "react";

// Inter, served from this site with the page (next/font) instead of a stylesheet from Google that
// loaded after the page and swapped the text (the header changed height as it arrived). Same weights
// as before (300-800); globals.css uses it through --font-inter.
const inter = Inter({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], display: "swap", variable: "--font-inter" });

// Phones: the page always fits the screen width; no pinch zoom, and no zoom when a text box is
// tapped (iPhone zooms into boxes with text under 16px; globals.css also keeps them at 16px).
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata = {
  title: "Apex Workwear | Custom Printing Storefront",
  description: "Configure options, get instant pricing, and check out directly. High-quality print products from your local GTA partner.",
  metadataBase: new URL("https://www.apexworkwear.ca"), // live host; the bare domain redirects here
  // No site-wide canonical: each page sets its own (a "/" here made every page point at the homepage).
  openGraph: {
    title: "Apex Workwear | Custom Printing Storefront",
    description: "Get instant pricing on custom business cards, flyers, brochures, yard signs, and more.",
    url: "/",
    siteName: "Apex Workwear",
    locale: "en_CA",
    type: "website",
  },
};

// Google Ads account id: GOOGLE_ADS_ID (server env), else AW-18524779255 (docs/conversion-tracking.md).
const { adsId } = adsConfig(process.env);

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <meta name="google-site-verification" content="fvLxc1KiRo7veVXUV8Gdgb0NQGN6Le6nQ3lDNOrHgAA" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        {/* Runs first: sets up gtag (live) or the tracking test logger (lib/tracking-boot.js). */}
        <script id="apex-tracking-boot" dangerouslySetInnerHTML={{ __html: trackingBootScript({ adsId }) }} />
      </head>
      <body>
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        <IntentPrefetch />
        {/* Google tag (once, for Google Ads + Merchant Center) and Microsoft Clarity; neither loads in
            tracking test mode (?tracking_test=1). See docs/conversion-tracking.md. */}
        <GoogleTags adsId={adsId} />
        <TrackingRoot />
        <StyledJsxRegistry>
          <AuthProvider>
            <CartProvider>
              {children}
            </CartProvider>
          </AuthProvider>
        </StyledJsxRegistry>
      </body>
    </html>
  );
}
