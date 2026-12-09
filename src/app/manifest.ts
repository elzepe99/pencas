import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Penca · pronósticos de fútbol",
    short_name: "Penca",
    description: "Pronosticá Libertadores, Sudamericana y Uruguayo con tus grupos.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5f9",
    theme_color: "#1d2433",
    lang: "es-UY",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
