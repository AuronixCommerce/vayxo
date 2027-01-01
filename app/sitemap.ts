import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/", 
    "/login",
    "/signup",
    "/help",
    "/legal",
    "/legal/terms",
    "/legal/privacy",
    "/legal/cookies",
    "/legal/community",
  ].map((path) => ({ url: "https://www.vayrox.online" + path }));
}
