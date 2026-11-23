import Link from "next/link";
import { historique, tenantBySlug } from "@/lib/config";
import { noterArticle, supprimerArticle, viderHistorique } from "../../actions";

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
  searchParams: Promise<{ tri?: string; ordre?: string; impact?: string; vide?: string; erreur?: string }>;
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
  const ici = url({});
  const nbPertinents = tous.filter((r) => r.avis === "utile").length;
  const nbNon = tous.filter((r) => r.avis === "hors_sujet").length;

  return (
    <>
      <h1>Historique des envois</h1>
      <p className="muted" style={{ margin: 0 }}>{tous.length} articles envoyés en édition réelle sur 30 jours. Echo s&apos;en sert pour ne pas renvoyer un même sujet. Notez chaque sujet <strong>Pertinent</strong> ou <strong>Pas pertinent</strong> : Echo en tient compte dès l&apos;édition suivante ({nbPertinents} pertinent{nbPertinents > 1 ? "s" : ""}, {nbNon} pas pertinent{nbNon > 1 ? "s" : ""}). <span className="desktop-only">Cliquez sur un en-tête de colonne pour trier.</span></p>
      {sp.vide && <section className="banner ok">Historique effacé. Attention : Echo pourra de nouveau envoyer des sujets déjà traités.</section>}
      {sp.erreur === "confirmation" && <section className="banner ko">Effacement annulé : tapez exactement « {slug} » pour confirmer.</section>}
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
        <thead><tr>{head("date", "Date")}{head("theme", "Thème")}<th>Article</th>{head("note", "Note")}{head("impact", "Impact")}<th>Pertinence</th><th></th></tr></thead>
        <tbody>{rows.map((r, i) => {
          const im = IMPACT[String(r.impact_type)];
          return (
            <tr key={i}>
              <td data-label="Date" style={{ whiteSpace: "nowrap" }}>{fmt(String(r.date_envoi))}</td>
              <td data-label="Thème" data-wide="" className="muted">{r.theme}</td>
              <td data-label="Article" data-titre="">{r.url ? <a href={String(r.url)} target="_blank" rel="noreferrer">{r.titre}</a> : r.titre}<div className="muted">{r.source}</div></td>
              <td data-label="Note">{r.score ?? "—"}</td>
              <td data-label="Impact" data-wide="" style={{ whiteSpace: "nowrap" }}>{im ? <span className={`tag ${im[0]}`}>{im[1]}{r.impact_niveau ? ` · ${r.impact_niveau}` : ""}</span> : "—"}</td>
              <td data-label="Pertinence" data-wide="">
                <div className="row vote" role="group" aria-label={`Pertinence de « ${r.titre} »`}>
                  {([["utile", "👍 Pertinent", "on-ok"], ["hors_sujet", "👎 Pas pertinent", "on-ko"]] as const).map(([v, label, cls]) => (
                    <form key={v} action={noterArticle}>
                      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={String(r.id)} />
                      <input type="hidden" name="valeur" value={v} /><input type="hidden" name="retour" value={ici} />
                      <button className={`btn s vote-btn ${r.avis === v ? cls : ""}`} type="submit" aria-pressed={r.avis === v} title={r.avis === v ? "Cliquer pour retirer la note" : undefined}>{label}</button>
                    </form>
                  ))}
                </div>
              </td>
              <td data-label="" data-actions="">
                <form action={supprimerArticle}>
                  <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={String(r.id)} /><input type="hidden" name="retour" value={ici} />
                  <button className="btn s d" type="submit" aria-label={`Supprimer « ${r.titre} » de l'historique`} title="Supprimer de l'historique">Supprimer</button>
                </form>
              </td>
            </tr>
          );
        })}{!rows.length && <tr><td data-vide="" colSpan={7} className="muted">Aucun article pour ce filtre.</td></tr>}</tbody>
      </table></div></section>
      {tous.length > 0 && (
        <details className="card danger">
          <summary><strong>Effacer tout l&apos;historique</strong> <span className="muted">({tous.length} articles)</span></summary>
          <p className="muted">Echo ne saura plus quels sujets il a déjà envoyés et pourra les renvoyer. Les notes de pertinence sont conservées. Action irréversible.</p>
          <form action={viderHistorique} className="row" style={{ alignItems: "flex-end" }}>
            <input type="hidden" name="slug" value={slug} />
            <div style={{ flex: "1 1 220px" }}><label htmlFor="confirme">Pour confirmer, tapez « {slug} »</label><input id="confirme" name="confirme" type="text" autoComplete="off" required /></div>
            <button className="btn d" type="submit">Tout effacer</button>
          </form>
        </details>
      )}
    </>
  );
}
