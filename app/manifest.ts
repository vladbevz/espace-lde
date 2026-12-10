import type { MetadataRoute } from "next";

// "Add to home screen": opens full screen with the Lymar icon, like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Espace Pro — Lymar Dermo Esthetic",
    short_name: "Lymar",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
