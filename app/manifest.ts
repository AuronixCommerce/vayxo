import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VAYROX.online",
    short_name: "VAYROX",
    description: "Post, message, explore and connect on VAYROX.online.",
    start_url: "/home",
    display: "standalone",
    background_color: "#050505",
    theme_color: "#050505",
    orientation: "portrait-primary",
    categories: ["social", "entertainment", "productivity"],
    icons: [
      {
        src: "/vayxo-logo.png",
        sizes: "1024x1024",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
