import type { MetadataRoute } from "next";

/** Installable app (PWA): "Add to home screen" on Android and iPhone opens it full screen with the InfiniteMind icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "InfiniteMind AI",
    short_name: "InfiniteMind",
    description: "Learn without limits: NEET practice, doubts answered from NCERT, and your plan to exam day.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
