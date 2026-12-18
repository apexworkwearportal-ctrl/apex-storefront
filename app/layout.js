import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import StyledJsxRegistry from "@/components/StyledJsxRegistry";
import Script from "next/script";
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

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <meta name="google-site-verification" content="fvLxc1KiRo7veVXUV8Gdgb0NQGN6Le6nQ3lDNOrHgAA" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
      </head>
      <body>
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        <IntentPrefetch />
        {/* Google Tag Manager */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=GT-578B9MQH"
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'GT-578B9MQH');
          `}</Script>
        {/* Google Ads */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=AW-18524779255"
        />
        <Script id="google-ads-init">{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'AW-18524779255');
        `}</Script>
        {/* Microsoft Clarity */}
        <Script id="microsoft-clarity" strategy="afterInteractive">{`
          (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "z7z21d37p2");
        `}</Script>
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
