import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Volver a una pantalla vista hace menos de 30 s es instantáneo. Cualquier acción que guarda algo (revalidatePath) borra esta copia.
  experimental: { staleTimes: { dynamic: 30 } },
  // El service worker se revalida siempre (si no, los cambios tardan en llegar a los teléfonos).
  async headers() {
    return [{
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "media.api-sports.io" }],
  },
};

export default nextConfig;
