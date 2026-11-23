import type { Metadata, Viewport } from "next";
import "@fontsource/sora/latin-400.css";
import "@fontsource/sora/latin-600.css";
import "@fontsource/sora/latin-700.css";
import "./globals.css";
import { AppLinkHandler } from "./AppLinkHandler";
import OfflineSupport from "./OfflineSupport";

const SITE_TITLE = "InfiniteMind AI — Your AI NEET coach in Hindi & English";
const SITE_DESCRIPTION =
  "An agentic AI coach for NEET: plans your day, teaches what you're missing with AI teacher Vikram Sir, and checks every answer. No ads. Free beta for NEET 2027.";

export const metadata: Metadata = {
  metadataBase: new URL("https://infinitemindai.live"),
  title: "InfiniteMind AI",
  description: SITE_DESCRIPTION,
  appleWebApp: { capable: true, title: "InfiniteMind", statusBarStyle: "default" },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://infinitemindai.live",
    type: "website",
    siteName: "InfiniteMind AI",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "InfiniteMind AI: Your AI NEET coach in Hindi & English" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = { themeColor: "#FFFFFF" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AppLinkHandler />
        <OfflineSupport />
        {children}
      </body>
    </html>
  );
}
