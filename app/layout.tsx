import "./globals.css";

export const metadata = { title: "Echo · console", description: "Console de l'agent de veille Echo" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&family=Raleway:wght@700;800&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
