import type { NextConfig } from "next";

const config: NextConfig = {
  // La restauration d'une sauvegarde envoie un fichier JSON qui peut dépasser la limite par défaut (1 Mo).
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
};

export default config;
