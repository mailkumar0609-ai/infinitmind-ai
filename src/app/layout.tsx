import type { Metadata, Viewport } from "next";
import "@fontsource/sora/latin-400.css";
import "@fontsource/sora/latin-600.css";
import "@fontsource/sora/latin-700.css";
import "./globals.css";
import { AppLinkHandler } from "./AppLinkHandler";
import OfflineSupport from "./OfflineSupport";

export const metadata: Metadata = {
  title: "InfiniteMind AI",
  description: "Learn without limits: NEET practice with NTA-style marking, doubts answered from NCERT, and your plan to exam day.",
  appleWebApp: { capable: true, title: "InfiniteMind", statusBarStyle: "default" },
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
