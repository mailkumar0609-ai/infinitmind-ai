import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InfiniteMind AI",
  description: "Learn without limits: NEET practice with NTA-style marking, doubts answered from NCERT, and your plan to exam day.",
  appleWebApp: { capable: true, title: "InfiniteMind", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0E1440" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
