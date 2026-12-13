import "./globals.css";
import { PageHorsLigne } from "./PageHorsLigne";
import { BASE } from "@/lib/chemin";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#30395C" };

export const metadata = {
  title: "Veille Echo · Idéal Audition",
  description: "Console de l'agent de veille Echo",
  // Ouverte depuis l'écran d'accueil de l'iPhone : plein écran, nom court sous l'icône.
  appleWebApp: { capable: true, title: "Echo", statusBarStyle: "default" as const },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&family=Raleway:wght@700;800&display=swap" />
      </head>
      <body>
        {children}
        <PageHorsLigne base={BASE} />
      </body>
    </html>
  );
}
