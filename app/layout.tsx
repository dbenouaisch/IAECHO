export const metadata = { title: "Echo · serveur", description: "Serveur MCP de l'agent de veille Echo" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: "Arial, sans-serif", background: "#F6F7FA", color: "#212121" }}>{children}</body>
    </html>
  );
}
