import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/login", "/signup", "/legal/", "/help"],
      disallow: [
        "/api/",
        "/admin",
        "/settings",
        "/messages",
        "/notifications",
        "/i/",
        "/drafts",
        "/compose/",
        "/verify-email",
        "/ai",
      ],
    },
    sitemap: "https://www.vayrox.online/sitemap.xml",
  };
}
