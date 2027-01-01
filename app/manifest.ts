import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VAYROX.online",
    short_name: "VAYROX",
    description: "Post, message, explore and connect on VAYROX.online.",
    start_url: "/home",
    display: "standalone",
    background_color: "#090923",
    theme_color: "#090923",
    orientation: "portrait-primary",
    categories: ["social", "entertainment", "productivity"],
    icons: [
      {
        src: "/vayrox.png",
        sizes: "1254x1254",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
