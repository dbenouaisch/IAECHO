"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  ["", "Tableau de bord"],
  ["/reglages", "Réglages"],
  ["/identite", "Identité du mail"],
  ["/entreprise", "Dossier d'entreprise"],
  ["/themes", "Thèmes et sources"],
  ["/destinataires", "Destinataires"],
  ["/consignes", "Consignes à Claude"],
  ["/tendances", "Tendances émergentes"],
  ["/apprentissage", "Apprentissage"],
  ["/dossiers", "Dossiers suivis"],
  ["/retours", "Retours des lecteurs"],
  ["/editions", "Éditions"],
  ["/appareils", "Appareils connectés"],
] as const;

export default function Nav({ slug }: { slug: string }) {
  const path = usePathname();
  const base = `/admin/${slug}`;
  return (
    <nav aria-label="Console" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {ITEMS.map(([href, label]) => {
        const full = base + href;
        const on = href === "" ? path === base : path.startsWith(full);
        return (
          <Link key={href} href={full} className={on ? "on" : ""}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
