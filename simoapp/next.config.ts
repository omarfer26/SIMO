import type { NextConfig } from "next";
import { API_DESTINO, USAR_REENVIO } from "./lib/apiUrl";

const nextConfig: NextConfig = {
  // (Camilo, 2026-11-29) — Reenvía /api a la API remota (ver lib/apiUrl.ts).
  async rewrites() {
    if (!USAR_REENVIO) return [];
    return [{ source: "/api/:path*", destination: `${API_DESTINO}/:path*` }];
  },
};

export default nextConfig;
