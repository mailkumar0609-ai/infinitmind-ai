import type { MetadataRoute } from "next";
import { getPublicTopics, siteUrl } from "@/lib/publicTopics";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const topics = process.env.SUPABASE_SERVICE_ROLE_KEY ? await getPublicTopics().catch(() => []) : [];
  return [
    ...["", "/topics", "/demo", "/forecast-record", "/prediction-record", "/coordinator-record", "/signup", "/login", "/terms", "/privacy", "/refund", "/contact"].map((p) => ({ url: `${base}${p}` })),
    ...topics.map((t) => ({ url: `${base}/topics/${t.id}` })),
  ];
}
