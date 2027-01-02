import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/publicTopics";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/consent/", "/auth/", "/teacher/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
