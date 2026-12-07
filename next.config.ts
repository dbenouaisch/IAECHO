import type { NextConfig } from "next";

import { BASE } from "./lib/chemin";

const config: NextConfig = {
  // Vide sur Vercel ; « /echo » sur le VPS partagé (NEXT_PUBLIC_BASE_PATH à la construction).
  basePath: BASE || undefined,
  // Image Docker minimale (VPS) ; sans effet sur Vercel.
  output: "standalone",
  serverExternalPackages: ["pg", "nodemailer"],
  // La restauration d'une sauvegarde envoie un fichier JSON qui peut dépasser la limite par défaut (1 Mo).
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
};

export default config;
