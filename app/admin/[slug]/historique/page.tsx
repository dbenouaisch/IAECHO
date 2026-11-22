import Link from "next/link";
import { historique, tenantBySlug } from "@/lib/config";

export const dynamic = "force-dynamic";

type Row = Record<string, string | number | null>;
type Tri = "date" | "theme" | "note" | "impact";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const IMPACT: Record<string, [string, string]> = { opportunite: ["ok", "Opportunité"], info: ["warn", "Info"], risque: ["ko", "Risque"] };
const NIVEAU: Record<string, number> = { fort: 3, moyen: 2, faible: 1 };
const TYPE: Record<string, number> = { risque: 3, opportunite: 2, info: 1 };
const TRIS: Tri[] = ["date", "theme", "note", "impact"];

/** Impact : d'abord le niveau (fort > moyen > faible), puis le type (risque > opportunité > info). */
const impactRank = (r: Row) => (NIVEAU[String(r.impact_niveau)] ?? 0) * 10 + (TYPE[String(r.impact_type)] ?? 0);

function trier(rows: Row[], tri: Tri, ordre: "asc" | "desc") {
  const s = ordre === "asc" ? 1 : -1;
  const val = (r: Row): number | string => {
    if (tri === "note") return Number(r.score ?? 0);
    if (tri === "impact") return impactRank(r);
    if (tri === "theme") return String(r.theme ?? "").toLocaleLowerCase("fr");
    return new Date(String(r.date_envoi)).getTime();
  };
  return [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === "string" ? x.localeCompare(String(y), "fr") : x - Number(y);
    // à égalité, le plus récent d'abord
    return c !== 0 ? c * s : new Date(String(b.date_envoi)).getTime() - new Date(String(a.date_envoi)).getTime();
  });
}

export default async function Historique({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tri?: string; ordre?: string; impact?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const tri: Tri = TRIS.includes(sp.tri as Tri) ? (sp.tri as Tri) : "date";
  const ordre: "asc" | "desc" = sp.ordre === "asc" ? "asc" : "desc";
  const filtre = sp.impact && IMPACT[sp.impact] ? sp.impact : "";
  const t = (await tenantBySlug(slug))!;
  const tous = await historique(t.id, 30);
  const rows = trier(filtre ? tous.filter((r) => r.impact_type === filtre) : tous, tri, ordre);
  const base = `/admin/${slug}/historique`;

  const url = (p: { tri?: string; ordre?: string; impact?: string }) => {
    const q = new URLSearchParams();
    const v = { tri, ordre, impact: filtre, ...p };
    if (v.tri && v.tri !== "date") q.set("tri", v.tri);
    if (v.ordre && v.ordre !== "desc") q.set("ordre", v.ordre);
    if (v.impact) q.set("impact", v.impact);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  const head = (col: Tri, label: string) => {
    const actif = tri === col;
    const prochain = actif && ordre === "desc" ? "asc" : "desc";
    const fleche = actif ? (ordre === "desc" ? " ↓" : " ↑") : "";
    return (
      <th aria-sort={actif ? (ordre === "desc" ? "descending" : "ascending") : "none"}>
        <Link href={url({ tri: col, ordre: prochain })} style={{ color: actif ? "#30395C" : "inherit", textDecoration: "none" }} title={`Trier par ${label.toLowerCase()}`}>
          {label}{fleche}
        </Link>
      </th>
    );
  };
  const compte = (k: string) => tous.filter((r) => r.impact_type === k).length;

  return (
    <>
      <h1>Historique des envois</h1>
      <p className="muted" style={{ margin: 0 }}>{tous.length} articles envoyés en édition réelle sur 30 jours. Echo s&apos;en sert pour ne pas renvoyer un même sujet. <span className="desktop-only">Cliquez sur un en-tête de colonne pour trier.</span></p>
      <div className="filters">
      <div className="row seg">
        <span className="muted">Impact :</span>
        <Link className={`btn s ${filtre === "" ? "p" : ""}`} href={url({ impact: "" })}>Tous ({tous.length})</Link>
        {Object.entries(IMPACT).map(([k, [, l]]) => (
          <Link key={k} className={`btn s ${filtre === k ? "p" : ""}`} href={url({ impact: k })}>{l} ({compte(k)})</Link>
        ))}
      </div>
      <div className="row mobile-only seg" role="group" aria-label="Trier">
        <span className="muted">Trier :</span>
        {([["date", "Date"], ["note", "Note"], ["impact", "Impact"], ["theme", "Thème"]] as [Tri, string][]).map(([col, label]) => {
          const on = tri === col;
          return (
            <Link key={col} className={`btn s ${on ? "p" : ""}`} href={url({ tri: col, ordre: on && ordre === "desc" ? "asc" : "desc" })} aria-pressed={on}>
              {label}{on ? (ordre === "desc" ? " ↓" : " ↑") : ""}
            </Link>
          );
        })}
      </div>
      </div>
      <section className="card"><div className="scroll"><table className="cards">
        <thead><tr>{head("date", "Date")}{head("theme", "Thème")}<th>Article</th>{head("note", "Note")}{head("impact", "Impact")}</tr></thead>
        <tbody>{rows.map((r, i) => {
          const im = IMPACT[String(r.impact_type)];
          return (
            <tr key={i}>
              <td data-label="Date" style={{ whiteSpace: "nowrap" }}>{fmt(String(r.date_envoi))}</td>
              <td data-label="Thème" data-wide="" className="muted">{r.theme}</td>
              <td data-label="Article" data-titre="">{r.url ? <a href={String(r.url)} target="_blank" rel="noreferrer">{r.titre}</a> : r.titre}<div className="muted">{r.source}</div></td>
              <td data-label="Note">{r.score ?? "—"}</td>
              <td data-label="Impact" data-wide="" style={{ whiteSpace: "nowrap" }}>{im ? <span className={`tag ${im[0]}`}>{im[1]}{r.impact_niveau ? ` · ${r.impact_niveau}` : ""}</span> : "—"}</td>
            </tr>
          );
        })}{!rows.length && <tr><td data-vide="" colSpan={5} className="muted">Aucun article pour ce filtre.</td></tr>}</tbody>
      </table></div></section>
    </>
  );
}
