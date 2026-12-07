// Menu de la console, regroupé par intention : ce qui se passe (Pilotage), ce qu'Echo surveille (Veille),
// le cadre posé une fois (Configuration, repliée par défaut). Partagé par le menu ordinateur et le menu mobile.

export type Lien = { href: string; label: string; aussi?: string[] };
export type Groupe = { titre: string; liens: Lien[] };

export const PILOTAGE: Groupe = {
  titre: "Pilotage",
  liens: [
    { href: "", label: "Tableau de bord", aussi: ["/tendances", "/apprentissage"] },
    { href: "/editions", label: "Éditions et retours", aussi: ["/retours"] },
    { href: "/dossiers", label: "Dossiers suivis" },
  ],
};

export const VEILLE: Groupe = {
  titre: "Veille",
  liens: [
    { href: "/themes", label: "Thèmes et recherches" },
    { href: "/sources", label: "Sources et organismes" },
  ],
};

export const CONFIGURATION: Groupe[] = [
  {
    titre: "L'agent",
    liens: [
      { href: "/entreprise", label: "Dossier d'entreprise" },
      { href: "/consignes", label: "Consignes à Claude" },
      { href: "/reglages", label: "Planning et réglages" },
      { href: "/appareils", label: "Appareils connectés" },
    ],
  },
  {
    titre: "Le mail",
    liens: [
      { href: "/destinataires", label: "Destinataires" },
      { href: "/identite", label: "Identité du mail" },
      { href: "/envoi", label: "Envoi des mails" },
    ],
  },
];

export const GUIDE: Lien = { href: "/guide", label: "Comment utiliser Echo" };

/** Le lien correspond-il à la page affichée ? (le tableau de bord seulement sur sa propre adresse) */
export function estActif(path: string, base: string, l: Lien): boolean {
  const ok = (h: string) => (h === "" ? path === base : path === base + h || path.startsWith(base + h + "/"));
  return ok(l.href) || (l.aussi ?? []).some(ok);
}

export const configActive = (path: string, base: string) => CONFIGURATION.some((g) => g.liens.some((l) => estActif(path, base, l)));
